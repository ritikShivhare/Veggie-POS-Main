export const POS_ORIGIN = 'https://app.aatmyampos.in';
export const LEGACY_HOST = 'aatmyam-marketing-preview.onrender.com';

// IndexedDB and HttpOnly cookies cannot be moved across origins. Never infer
// an empty outbox from an error, offline state or a single store's queue.
export async function posDestination(url: URL, online: boolean, hasPending: () => Promise<boolean>) {
  if (!online || url.hostname !== LEGACY_HOST) return;
  if (!['/', '/login', '/terminal', '/signup'].includes(url.pathname)) return;
  if (url.hash || [...url.searchParams.keys()].some(k => !['tenant','tenantId','outlet','business'].includes(k))) return;
  try {
    if (await hasPending()) return;
    const target = new URL(url.pathname === '/' ? '/login' : url.pathname, POS_ORIGIN);
    target.search = url.search;
    return target.href;
  } catch {
    return;
  }
}
