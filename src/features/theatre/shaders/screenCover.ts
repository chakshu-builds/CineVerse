import * as T from "three";

// The GLBs use top-down UVs. In IMAX, U follows the arc, not the X axis.
// Measure the actual top edge and interpolate the point at its midpoint.
export function measureScreen(mesh: T.Mesh) {
  const { position, uv } = mesh.geometry.attributes;
  const edge: { u: number; point: T.Vector3 }[] = [];
  let bottomLeft = new T.Vector3();
  mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < position.count; i++) {
    if (uv.getY(i) === 0) {
      const point = new T.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      edge.push({ u: uv.getX(i), point });
    } else if (uv.getY(i) === 1 && uv.getX(i) === 0) {
      bottomLeft = new T.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    }
  }
  const top = edge.sort((a, b) => a.u - b.u).map(vertex => vertex.point);
  const down = bottomLeft.sub(top[0]);
  const width = top.reduce((sum, point, i) => i ? sum + point.distanceTo(top[i - 1]) : 0, 0);
  let remaining = width / 2;
  const center = top[0].clone();
  for (const point of top.slice(1)) {
    const length = center.distanceTo(point);
    if (length > 0 && remaining <= length) {
      center.lerp(point, remaining / length);
      break;
    }
    remaining -= length;
    center.copy(point);
  }
  return { aspect: width / down.length(), center: center.addScaledVector(down, .5) };
}

// Sample at native resolution along the axis being measured, reducing the
// perpendicular axis only. This keeps the edge accurate to a source pixel.
const samples = 64;
function edgeInsets(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, vertical: boolean) {
  const length = vertical ? video.videoHeight : video.videoWidth;
  const width = vertical ? samples : length;
  const height = vertical ? length : samples;
  ctx.canvas.width = width;
  ctx.canvas.height = height;
  ctx.drawImage(video, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height).data;
  function hasPicture(line: number) {
    let bright = 0;
    for (let i = 0; i < samples; i++) {
      const p = 4 * (vertical ? line * samples + i : i * width + line);
      if (Math.max(pixels[p], pixels[p + 1], pixels[p + 2]) > 18 && ++bright >= 4) return true;
    }
    return false;
  }
  let start = 0, end = 0;
  while (start < length / 2 && !hasPicture(start)) start++;
  while (end < length / 2 && !hasPicture(length - 1 - end)) end++;
  // Reject fades and scene shadows. Encoded mattes have matching edges.
  if (start + end >= length || Math.abs(start - end) > 2) return null;
  return Math.min(start, end);
}

export function bindScreenCover(
  texture: T.VideoTexture,
  aspect: number,
  allowIdleSample?: () => boolean
) {
  const video = texture.image as HTMLVideoElement;
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  let x = 0, y = 0, count = 0, attempts = 0;
  let next = 0;

  function apply() {
    const w = video.videoWidth, h = video.videoHeight;
    if (!w || !h) return;
    // Keep the linear sampling footprint inside the first/last lit texels.
    const activeWidth = w - 2 * x - 1;
    const activeHeight = h - 2 * y - 1;
    const width = Math.min(activeWidth, activeHeight * aspect);
    texture.repeat.set(width / w, width / aspect / h);
    texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2);
    texture.updateMatrix();
  }

  function sample() {
    if (!ctx || video.readyState < 2 || video.currentTime < next || count >= 5 || attempts >= 36) return;
    next = video.currentTime + .35;
    attempts++;
    try {
      const horizontal = edgeInsets(ctx, video, false);
      const vertical = edgeInsets(ctx, video, true);
      if (horizontal === null || vertical === null) return;
      // The union of multiple lit frames excludes transient black scenery.
      x = count ? Math.min(x, horizontal) : horizontal;
      y = count ? Math.min(y, vertical) : vertical;
      count++;
      apply();
    } catch {
      // A non-readable cross-origin stream can still use the full frame.
      attempts = 36;
    }
  }

  let cancelSample: (() => void) | undefined;
  function scheduleSample() {
    if (!allowIdleSample) {
      sample();
      return;
    }
    if (cancelSample || !allowIdleSample() || !ctx || video.readyState < 2 ||
      video.currentTime < next || count >= 5 || attempts >= 36) return;
    const run = () => {
      cancelSample = undefined;
      if (allowIdleSample()) sample();
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(run);
      cancelSample = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(run, 0);
      cancelSample = () => window.clearTimeout(id);
    }
  }

  function reset() {
    x = y = count = attempts = next = 0;
    apply();
    scheduleSample();
  }
  reset();
  video.addEventListener("resize", reset);
  video.addEventListener("loadeddata", reset);
  video.addEventListener("timeupdate", scheduleSample);
  return () => {
    video.removeEventListener("resize", reset);
    video.removeEventListener("loadeddata", reset);
    video.removeEventListener("timeupdate", scheduleSample);
    cancelSample?.();
  };
}

