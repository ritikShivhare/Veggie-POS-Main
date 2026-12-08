import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../server";
import { monitoringService } from "../server/context";
import { Database } from "../server/features/shared/database";

describe("health probe logging", () => {
  const db = Database.getInstance();
  const server = createServer(app);
  let base: string;

  beforeAll(async () => {
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  beforeEach(() => {
    vi.stubEnv("PAUSE_BANDWIDTH_CHECKS", "true");
    vi.spyOn(db, "getObject").mockResolvedValue([]);
    vi.spyOn(db, "saveObject").mockResolvedValue(undefined);
    vi.spyOn(monitoringService, "sendAlerts").mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("logs successful GET and HEAD probes to stdout without reading or writing telemetry", async () => {
    const stdout = vi.spyOn(console, "log").mockImplementation(() => {});
    for (const method of ["GET", "HEAD"]) {
      const response = await fetch(base + "/api/health/?source=probe", { method });
      expect(response.status).toBe(200);
      expect(stdout).toHaveBeenCalledWith(expect.stringContaining(`${method} /api/health/ - HTTP 200`));
    }
    expect(db.getObject).not.toHaveBeenCalled();
    expect(db.saveObject).not.toHaveBeenCalled();
  });

  it("logs a 503 even when telemetry storage is down and marks only the first successful recovery", async () => {
    const stderr = vi.spyOn(console, "error").mockImplementation(() => {});
    const stdout = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(db, "isDatabaseStopped").mockReturnValueOnce(true);
    vi.mocked(db.getObject).mockRejectedValueOnce(new Error("staging storage unavailable"));
    const failed = await fetch(base + "/api/health");
    expect(failed.status).toBe(503);
    expect(stderr).toHaveBeenCalledWith(expect.stringContaining("GET /api/health - HTTP 503"));
    expect(monitoringService.sendAlerts).toHaveBeenCalledTimes(1);
    expect(db.getObject).toHaveBeenCalledWith("global", "system_telemetry_logs");
    vi.mocked(db.getObject).mockClear();

    expect((await fetch(base + "/api/health")).status).toBe(200);
    expect((await fetch(base + "/api/health")).status).toBe(200);
    expect(stdout.mock.calls.filter(([line]) => String(line).includes("(health check recovered)"))).toHaveLength(1);
    expect(db.getObject).not.toHaveBeenCalled();
    expect(db.saveObject).not.toHaveBeenCalled();
  });

  it("still persists ordinary requests, including similarly named paths", async () => {
    const response = await fetch(base + "/api/health/details");
    expect(response.status).toBeGreaterThanOrEqual(400);
    await vi.waitFor(() => expect(db.saveObject).toHaveBeenCalledWith(
      "global", "system_telemetry_logs", [expect.objectContaining({ service: "API_GATEWAY" })]
    ));
  });

  it("excludes both failed and historical successful probes from the application error rate", async () => {
    const request = (path: string, status: number) => ({
      service: "API_GATEWAY", level: status >= 500 ? "ERROR" : "INFO", context: { method: "GET", path, status }
    });
    vi.mocked(db.getObject).mockResolvedValue([
      ...Array.from({ length: 100 }, () => request("/api/health", 200)),
      request("/api/health", 503), request("/api/orders", 500), request("/api/menu", 200)
    ]);
    expect((await monitoringService.getMetrics()).errorRatePercentage).toBe(50);
  });
});
