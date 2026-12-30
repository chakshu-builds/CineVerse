import { Matrix4, Scene, Vector3, type Camera, type Mesh } from "three";
import { CSS3DObject, CSS3DRenderer } from "three/addons/renderers/CSS3DRenderer.js";
import { loadYouTubeIframeApi, type YouTubePlayer } from "@/lib/media/youtubeIframeApi";

// Use the GLB's UV corners to measure the front screen in world space.
// For a curved surface the iframe sits at the chord and remains rectangular.
function measureFrontPlane(mesh: Mesh, viewingSide: Vector3) {
  const { position, uv } = mesh.geometry.attributes;
  if (!position || !uv) return null;
  const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => {
    let closest = 0;
    let distance = Infinity;
    for (let i = 0; i < uv.count; i++) {
      const next = (uv.getX(i) - u) ** 2 + (uv.getY(i) - v) ** 2;
      if (next < distance) {
        closest = i;
        distance = next;
      }
    }
    return new Vector3().fromBufferAttribute(position, closest).applyMatrix4(mesh.matrixWorld);
  });
  const [topLeft, topRight, bottomLeft, bottomRight] = corners;
  const right = topRight.clone().sub(topLeft);
  const up = topLeft.clone().sub(bottomLeft);
  if (right.lengthSq() === 0 || up.lengthSq() === 0) return null;
  const width = Math.min(right.length(), bottomRight.distanceTo(bottomLeft));
  const height = Math.min(up.length(), topRight.distanceTo(bottomRight));
  const center = topLeft.clone().add(topRight).add(bottomLeft).add(bottomRight).multiplyScalar(0.25);
  right.normalize();
  up.addScaledVector(right, -up.dot(right)).normalize();
  const normal = new Vector3().crossVectors(right, up).normalize();
  if (normal.dot(viewingSide.clone().sub(center)) < 0) {
    normal.negate();
    right.negate();
  }
  return { width, height, center, normal, basis: new Matrix4().makeBasis(right, up, normal) };
}

export function createYouTubeScreen(
  container: HTMLElement,
  screen: Mesh,
  viewingSide: Vector3,
  videoId: string,
  title: string,
  allowAudio: boolean,
  onFailure: () => void
) {
  const plane = measureFrontPlane(screen, viewingSide);
  if (!plane) return null;

  const layer = new CSS3DRenderer();
  layer.domElement.style.cssText = "position:absolute;inset:0;z-index:1;pointer-events:none;overflow:hidden";
  layer.setSize(container.clientWidth, container.clientHeight);
  container.appendChild(layer.domElement);
  const scene = new Scene();
  const element = document.createElement("div");
  // The iframe uses the measured screen aspect. YouTube fits each trailer
  // within that viewport without scaling its horizontal and vertical axes differently.
  const aspect = plane.width / plane.height;
  if (!Number.isFinite(aspect) || aspect <= 0) {
    layer.domElement.remove();
    return null;
  }
  const height = Math.max(540, Math.ceil(480 / aspect));
  const width = Math.round(height * aspect);
  const pixelScale = Math.min(plane.width / width, plane.height / height);
  element.style.cssText = "width:" + width + "px;height:" + height +
    "px;background:#080808;backface-visibility:hidden";
  const object = new CSS3DObject(element);
  element.style.pointerEvents = "none";
  object.position.copy(plane.center).addScaledVector(plane.normal, 0.015);
  object.quaternion.setFromRotationMatrix(plane.basis);
  object.scale.setScalar(pixelScale);
  // Keep the screen dark until the embed is ready.
  scene.add(object);

  const frame = document.createElement("iframe");
  frame.title = title + " trailer on YouTube";
  frame.allow = "autoplay; encrypted-media";
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.style.cssText = "display:block;width:100%;height:100%;border:0;visibility:hidden;pointer-events:auto";
  const params = new URLSearchParams({
    enablejsapi: "1",
    origin: window.location.origin,
    controls: "0",
    autoplay: "1",
    playsinline: "1",
    rel: "0",
    fs: "0",
    iv_load_policy: "3",
    loop: "1",
    playlist: videoId,
  });
  let player: YouTubePlayer | undefined;
  let disposed = false;
  let failed = false;
  let ready = false;
  let autoplayAttempted = false;
  let mutedRetry = !allowAudio;
  let stopped = false;
  let forward = false;
  const relative = new Vector3();
  const projected = new Vector3();
  const cameraDirection = new Vector3();
  let startupTimeout: number | undefined;
  let starting = false;

  function fail() {
    if (disposed || failed) return;
    failed = true;
    window.clearTimeout(startupTimeout);
    player?.destroy();
    player = undefined;
    frame.remove();
    element.style.pointerEvents = "none";
    onFailure();
  }

  function startPlayer() {
    starting = true;
    startupTimeout = window.setTimeout(fail, 18_000);
    void loadYouTubeIframeApi().then(api => {
      if (disposed || failed) return;
      frame.src = "https://www.youtube-nocookie.com/embed/" + videoId + "?" + params;
      element.appendChild(frame);
      player = new api.Player(frame, {
        events: {
          onReady({ target }) {
            if (disposed || failed) return;
            window.clearTimeout(startupTimeout);
            player = target;
            if (stopped) return;
            target.setVolume(75);
            if (allowAudio) target.unMute();
            else target.mute();
            ready = true;
            frame.style.visibility = "visible";
          },
          onStateChange({ data }) {
            if (data === 1) autoplayAttempted = true;
          },
          onError: fail,
          onAutoplayBlocked({ target }) {
            if (mutedRetry || disposed || failed || stopped) return;
            mutedRetry = true;
            target.mute();
            target.playVideo();
          },
        },
      });
    }).catch(fail);
  }

  const unlockAudio = () => {
    if (ready && !failed && !stopped && forward && autoplayAttempted) player?.unMute();
  };
  window.addEventListener("pointerdown", unlockAudio, { passive: true });
  window.addEventListener("keydown", unlockAudio);

  return {
    resize(viewWidth: number, viewHeight: number) {
      layer.setSize(viewWidth, viewHeight);
    },
    render(camera: Camera) {
      forward = relative.copy(camera.position).sub(plane.center).dot(plane.normal) > 0;
      object.visible = forward;
      layer.render(scene, camera);
      if (!forward || autoplayAttempted || failed || stopped || document.hidden) return;
      camera.getWorldDirection(cameraDirection);
      if (relative.copy(plane.center).sub(camera.position).dot(cameraDirection) <= 0) return;
      projected.copy(plane.center).project(camera);
      if (Math.abs(projected.x) > 0.65 || Math.abs(projected.y) > 0.65 ||
        projected.z < -1 || projected.z > 1) return;
      if (!starting) {
        startPlayer();
        return;
      }
      if (ready) {
        autoplayAttempted = true;
        player?.playVideo();
      }
    },
    pause() {
      stopped = true;
      player?.pauseVideo();
    },
    dispose() {
      disposed = true;
      window.clearTimeout(startupTimeout);
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      player?.destroy();
      layer.domElement.remove();
    },
  };
}
