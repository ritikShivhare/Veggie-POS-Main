import {afterEach, describe, expect, it, vi} from 'vitest';
import worker from '../cloudflare/pages/_worker.js';
import routes from '../cloudflare/pages/_routes.json';

const origin = 'https://www.aatmyampos.in';
const render = 'https://aatmyam-marketing-preview.onrender.com';
const assets = {ASSETS: {fetch: vi.fn(async () => new Response('static'))}};
afterEach(() => vi.unstubAllGlobals());

describe('Pages marketing routing', () => {
  it.each(['/login', '/terminal/', '/signup'])('preserves the account query on %s', async path => {
    const result = await worker.fetch(new Request(origin + path + '?tenant=example'), assets);
    expect(result.headers.get('location')).toBe(render + path.replace(/\/$/, '') + '?tenant=example');
  });

  it.each(['/demo', '/demo/'])('routes %s to the canonical contact page with attribution', async path => {
    expect(routes.include).toContain(path);
    const result = await worker.fetch(new Request(origin + path + '?utm_source=calculator'), assets);
    expect(result.status).toBe(308);
    expect(result.headers.get('location')).toBe(origin + '/contact/?utm_source=calculator');
  });

  it.each(['/api/leads/walkthrough', '/api/copilot-chat'])('forwards public JSON only on %s', async path => {
    const upstream = vi.fn(async () => Response.json({success:true}));
    vi.stubGlobal('fetch', upstream);
    const request = new Request(origin + path, {
      method:'POST', headers:{origin,'content-type':'application/json',cookie:'private=1','x-session-id':'private'}, body:'{}',
    });
    const response = await worker.fetch(request, assets);
    expect(await response.json()).toEqual({success:true});
    expect(upstream).toHaveBeenCalledWith(render + path, {
      method:'POST', redirect:'error', headers:{'Content-Type':'application/json'}, body:request.body,
    });
  });

  it.each(['/', '/pricing', '/api/webhooks/cashfree'])('keeps %s out of the Render proxy', async path => {
    const upstream = vi.fn();
    vi.stubGlobal('fetch', upstream);
    await worker.fetch(new Request(origin + path), assets);
    expect(upstream).not.toHaveBeenCalled();
  });
});
