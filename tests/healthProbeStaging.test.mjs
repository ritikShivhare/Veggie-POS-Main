import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { build } from "esbuild";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Exercise the production server and its real Supabase HTTP client on loopback.
// The fixture counts the actual telemetry requests and controls the schema response.
function databaseFixture() {
  const db = { schema: 9, probes: 0, reads: 0, writes: 0, entries: [] };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    let result = null;
    switch (url.pathname) {
      case "/rest/v1/rpc/deployment_schema_version":
        db.probes++;
        result = db.schema;
        break;
      case "/rest/v1/tenant_objects":
        result = [];
        if (url.searchParams.get("key") === "eq.system_telemetry_logs") {
          db.reads++;
          result = [{ value: db.entries }];
        }
        break;
      case "/rest/v1/rpc/get_tenant_revision":
        result = 1;
        break;
      case "/rest/v1/rpc/commit_tenant_transaction": {
        const body = [];
        for await (const chunk of req) body.push(chunk);
        const objects = JSON.parse(Buffer.concat(body).toString()).p_objects;
        const telemetry = objects.find(object => object.key === "system_telemetry_logs");
        if (telemetry) {
          db.writes++;
          db.entries = telemetry.value;
        }
        break;
      }
      default:
        res.writeHead(404).end();
        return;
    }
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(result));
  });
  return { db, server };
}

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}

describe("isolated production health staging", () => {
  let directory, bundle;
  beforeAll(async () => {
    directory = await mkdtemp(join(process.cwd(), ".health-staging-"));
    // The production HTTP server loads its HTML shell at startup, before CI builds the frontend.
    const client = join(directory, "dist", "client");
    await mkdir(client, { recursive: true });
    await copyFile("index.html", join(client, "index.html"));
    bundle = join(directory, "server.cjs");
    await build({ entryPoints: ["server.ts"], outfile: bundle, bundle: true,
      platform: "node", format: "cjs", packages: "external" });
  });
  afterAll(async () => {
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  it.each([true, false])("serves probes without telemetry traffic with schema checks paused=%s", async paused => {
    const { db, server } = databaseFixture();
    const databasePort = await listen(server);
    const reservation = createServer();
    const port = await listen(reservation);
    await new Promise(resolve => reservation.close(resolve));
    const child = spawn(process.execPath, [bundle], {
      cwd: directory,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        PATH: process.env.PATH, NODE_ENV: "production", PORT: String(port),
        APP_URL: "https://staging.invalid", SUPABASE_URL: `http://127.0.0.1:${databasePort}`,
        SUPABASE_SERVICE_ROLE_KEY: "local-fixture", RESEND_API_KEY: "unused-local-fixture",
        EMAIL_FROM: "test@staging.invalid", PAUSE_BANDWIDTH_CHECKS: String(paused)
      }
    });
    const exited = once(child, "exit");
    const stdout = [], stderr = [];
    createInterface({ input: child.stdout }).on("line", line => stdout.push(line));
    createInterface({ input: child.stderr }).on("line", line => stderr.push(line));
    const probe = () => fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(5000) });
    try {
      await vi.waitFor(() => {
        expect(child.exitCode, stderr.join("\n")).toBeNull();
        expect(stdout.some(line => line.includes("Server running on port")), stderr.join("\n")).toBe(true);
      }, { timeout: 10000 });
      const baseline = { ...db };
      for (let i = 0; i < 30; i++) {
        const response = await probe();
        expect(response.status).toBe(200);
        const body = await response.json();
        expect(paused ? body.schemaCheck : body.schemaVersion).toBe(paused ? "paused" : 9);
      }
      expect(db.probes - baseline.probes).toBe(paused ? 0 : 30);
      expect([db.reads, db.writes]).toEqual([baseline.reads, baseline.writes]);

      if (!paused) {
        db.schema = 8;
        const outage = await probe();
        expect(outage.status).toBe(503);
        expect((await outage.json()).status).toBe("not_ready");
        await vi.waitFor(() => {
          expect(stderr.some(line => line.includes("GET /api/health - HTTP 503"))).toBe(true);
          expect(db.entries[0]?.context.status).toBe(503);
        });
        const afterFailure = [db.reads, db.writes];
        db.schema = 9;
        for (let i = 0; i < 2; i++) {
          const recovered = await probe();
          expect((await recovered.json()).status).toBe("ok");
        }
        await vi.waitFor(() => expect(stdout.filter(line => line.includes("(health check recovered)"))).toHaveLength(1));
        expect([db.reads, db.writes]).toEqual(afterFailure);
      }

      const beforeOrdinary = [db.reads, db.writes];
      const ordinary = await fetch(`http://127.0.0.1:${port}/api/health/details`, { signal: AbortSignal.timeout(5000) });
      expect(ordinary.status).toBeGreaterThanOrEqual(400);
      await ordinary.text();
      await vi.waitFor(() => expect(db.entries[0]?.message).toContain("/api/health/details"));
      expect([db.reads, db.writes]).toEqual(beforeOrdinary.map(count => count + 1));
      console.info(`Staging passed: schema paused=${paused}, 30 successful probes, zero telemetry reads or writes, ordinary request persisted.`);
      if (!paused) console.info("Staging passed: HTTP 503 recorded, single recovery recorded, zero recovery telemetry reads or writes.");
    } finally {
      if (child.exitCode === null) child.kill("SIGTERM");
      await exited;
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  }, 20000);
});
