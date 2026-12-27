// Kiadások követése: a GitHub nyilvános listájából olvassa ki, mi jelent meg. Magától semmit nem tölt le.
const REPO = 'VargaFerencINF/endorfy';
export const RELEASES_URL = `https://github.com/${REPO}/releases`;
export const VERSION = typeof APP_VERSION === 'string' ? APP_VERSION : '0.0.0';

const parts = (v) => v.replace(/^v/, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
export function newer(a, b) {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}
// A leírásból csak a változások kellenek, egyszerű szövegként
export const plainNotes = (body) => String(body ?? '').split('\n### ')[0].split('\n').map((l) => l.trim()).filter((l) => l.startsWith('- ')).map((l) => l.slice(2).replace(/\*\*|`/g, ''));
export function cleanReleases(list) {
  return (Array.isArray(list) ? list : []).filter((r) => typeof r?.tag_name === 'string' && /^v\d+\.\d+\.\d+$/.test(r.tag_name) && !r.draft && !r.prerelease)
    .map((r) => ({ version: r.tag_name.slice(1), date: String(r.published_at ?? '').slice(0, 10), notes: plainNotes(r.body), url: `${RELEASES_URL}/tag/${r.tag_name}`, ready: (r.assets ?? []).some((a) => /\.exe$/.test(a?.name)) }))
    .sort((a, b) => (newer(a.version, b.version) ? -1 : 1));
}
export async function fetchReleases() {
  const reply = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=20`, { headers: { Accept: 'application/vnd.github+json' }, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!reply.ok) throw new Error(reply.status === 403 || reply.status === 429 ? 'A GitHub most túl sok kérést kapott. Próbáld később.' : 'A kiadások listája most nem érhető el.');
  return cleanReleases(await reply.json());
}
