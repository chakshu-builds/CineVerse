const paths = {
  grand: "/theatres/InfinityVision_Full_Hall.glb",
  imax: "/theatres/IMAX_Full_Hall.glb",
  screenx: "/theatres/screenx/cinema_full_hall.glb",
} as const;

export type HallKey = keyof typeof paths;
interface ModelRequest {
  promise: Promise<ArrayBuffer>;
  controller: AbortController;
  consumers: number;
}

const pending = new Map<string, ModelRequest>();
const maxCachedBytes = 48 * 1024 * 1024;
let recent: { url: string; bytes: ArrayBuffer; expiresAt: number } | undefined;
let eviction: ReturnType<typeof setTimeout> | undefined;

function createRequest(url: string): ModelRequest {
  const controller = new AbortController();
  const promise = fetch(url, { signal: controller.signal }).then(response => {
    if (!response.ok) throw new Error("Auditorium model request failed");
    return response.arrayBuffer();
  }).then(bytes => {
    if (bytes.byteLength <= maxCachedBytes) {
      clearTimeout(eviction);
      recent = { url, bytes, expiresAt: Date.now() + 30_000 };
      eviction = setTimeout(() => { recent = undefined; }, 30_000);
    }
    return bytes;
  }).finally(() => {
    if (pending.get(url)?.controller === controller) pending.delete(url);
  });
  const request = { promise, controller, consumers: 0 };
  pending.set(url, request);
  return request;
}

async function fetchModel(url: string, signal: AbortSignal) {
  signal.throwIfAborted();
  if (recent?.url === url && recent.expiresAt > Date.now()) return recent.bytes;
  const request = pending.get(url) ?? createRequest(url);
  request.consumers++;

  let onAbort: () => void = () => {};
  const cancelled = new Promise<never>((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
  });

  try {
    return await Promise.race([request.promise, cancelled]);
  } finally {
    signal.removeEventListener("abort", onAbort);
    request.consumers--;
    if (request.consumers === 0 && pending.get(url) === request) {
      pending.delete(url);
      request.controller.abort();
    }
  }
}

export async function loadHallModel(key: HallKey, signal: AbortSignal) {
  const url = paths[key];
  const [bytes, { GLTFLoader }] = await Promise.all([
    fetchModel(url, signal),
    import("three/addons/loaders/GLTFLoader.js"),
  ]);
  signal.throwIfAborted();
  // Each renderer owns its parsed resources. Only the downloaded bytes are shared.
  return new GLTFLoader().parseAsync(bytes, url.slice(0, url.lastIndexOf("/") + 1));
}

let warmup: { key: HallKey; controller: AbortController } | undefined;

export function prefetchHallModel(key: HallKey) {
  if (warmup?.key === key) return;
  warmup?.controller.abort();

  const controller = new AbortController();
  const current = { key, controller };
  warmup = current;
  void fetchModel(paths[key], controller.signal).catch(() => {
    // Optional warmup. The theatre owns error reporting and retry.
  }).finally(() => {
    if (warmup === current) warmup = undefined;
  });
}
