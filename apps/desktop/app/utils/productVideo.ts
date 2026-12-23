// Product videos from the HioBuy detail response (`videos.main`, `videos.detail`).
// Only https MP4 files on Alibaba's video/CDN hosts are kept; anything else is ignored.
const VIDEO_HOSTS = ['taobao.com', 'alicdn.com', 'tbcdn.cn'];

export function safeProductVideo(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null;
  let url: URL;
  try { url = new URL(value.startsWith('//') ? `https:${value}` : value); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  if (!VIDEO_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`))) return null;
  if (!/\.mp4$/i.test(url.pathname)) return null;
  return url.toString();
}

export function productVideoUrls(videos: unknown): string[] {
  if (!videos || typeof videos !== 'object') return [];
  const record = videos as Record<string, unknown>;
  const candidates = [record.main, record.detail, ...Object.values(record)];
  return [...new Set(candidates.map(safeProductVideo).filter((url): url is string => Boolean(url)))].slice(0, 2);
}
