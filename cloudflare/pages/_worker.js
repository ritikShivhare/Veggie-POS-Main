const renderOrigin = 'https://aatmyam-marketing-preview.onrender.com';
const publicApis = new Set(['/api/leads/walkthrough', '/api/copilot-chat']);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/demo' || url.pathname === '/demo/') {
      return Response.redirect(url.origin + '/contact/' + url.search, 308);
    }
    if (/^\/(login|signup|terminal)\/?$/.test(url.pathname)) {
      return Response.redirect(renderOrigin + url.pathname.replace(/\/$/, '') + url.search, 302);
    }
    if (!publicApis.has(url.pathname)) return env.ASSETS.fetch(request);
    if (request.method !== 'POST') return new Response(null, {status:405, headers:{Allow:'POST'}});
    if (request.headers.get('origin') !== url.origin) return new Response(null, {status:403});
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return new Response(null, {status:415});
    const upstream = await fetch(renderOrigin + url.pathname, {
      method:'POST', redirect:'error', headers:{'Content-Type':'application/json'}, body:request.body,
    });
    return new Response(upstream.body, {
      status:upstream.status, headers:{'Content-Type':'application/json', 'Cache-Control':'no-store'},
    });
  },
};
