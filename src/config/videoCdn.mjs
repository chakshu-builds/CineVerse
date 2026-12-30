export function parseVideoCdn(value) {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
    url.pathname = url.pathname.replace(/\/?$/, "/");
    return url;
  } catch {
    return null;
  }
}
