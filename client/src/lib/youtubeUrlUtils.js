const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function extractYouTubeId(rawUrl = '') {
  const input = String(rawUrl || '').trim();
  if (!input) return null;
  try {
    const normalized = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_HOSTS.has(host)) return null;

    let candidate = null;
    if (host === 'youtu.be' || host === 'www.youtu.be') {
      candidate = parsed.pathname.split('/').filter(Boolean)[0] || null;
    } else if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v');
    } else {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (['shorts', 'embed', 'live', 'v'].includes(parts[0]) && parts[1]) {
        candidate = parts[1];
      }
    }
    return candidate && VIDEO_ID_RE.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}
