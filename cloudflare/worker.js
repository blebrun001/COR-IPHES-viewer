// Public, read-only relay for the viewer's CORA-RDR requests.
const ORIGIN = 'https://blebrun001.github.io';
const UPSTREAM = 'https://dataverse.csuc.cat';
const ALLOWED_PATH = /^\/api\/(?:datasets\/:persistentId\/?|access\/datafile\/\d+)$/;

function cors(headers = {}) {
  return { ...headers, 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS', 'Access-Control-Allow-Headers': 'Range', 'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges', 'Vary': 'Origin' };
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors() });
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405, headers: cors() });
    const incoming = new URL(request.url);
    if (!ALLOWED_PATH.test(incoming.pathname)) return new Response('Not found', { status: 404, headers: cors() });
    let target = new URL(incoming.pathname + incoming.search, UPSTREAM);
    const forwarded = new Headers();
    if (request.headers.has('Range')) forwarded.set('Range', request.headers.get('Range'));
    try {
      for (let redirects = 0; redirects <= 5; redirects++) {
        const response = await fetch(target, { method: request.method, headers: forwarded, redirect: 'manual' });
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get('Location');
          if (!location) return new Response('Invalid upstream redirect', { status: 502, headers: cors() });
          target = new URL(location, target);
          if (target.origin !== UPSTREAM) return new Response('Upstream redirect to an unapproved host', { status: 502, headers: cors() });
          continue;
        }
        const headers = new Headers();
        for (const name of ['Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges', 'Cache-Control', 'ETag', 'Last-Modified']) {
          if (response.headers.has(name)) headers.set(name, response.headers.get(name));
        }
        for (const [name, value] of Object.entries(cors())) headers.set(name, value);
        return new Response(response.body, { status: response.status, headers });
      }
      return new Response('Too many upstream redirects', { status: 502, headers: cors() });
    } catch {
      return new Response('CORA-RDR unavailable', { status: 502, headers: cors() });
    }
  },
};
