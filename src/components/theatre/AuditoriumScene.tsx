"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { attachVideoStream, type VideoStream } from "@/lib/client/videoStream";
import { SeatContactShadows } from "./SeatContactShadows";
import { GoldenLoungeLighting } from "./GoldenLoungeLighting";
import { createSeatInstances, intersectedSeat } from "./seatInstances";
import gsap from "gsap";
import { constrainEye, constrainOrbit, ORBIT_LIMITS } from "./auditoriumCamera";
import type { EnrichedSeat } from "@/data/bookingConfig";

export type CameraPreset = "overview" | "mainFloor" | "balcony" | "royalLounge";
export type LightingMode = "booking" | "preview";

export interface CameraSample {
  frame: number;
  progress: number;
  position: [number, number, number];
  quaternion_xyzw: [number, number, number, number];
  vertical_fov_degrees: number;
}

interface AuditoriumSceneProps {
  movieId: string;
  visible: boolean;
  hlsStreamSrc: string;
  seatsById: Map<string, EnrichedSeat>;
  selectedSeatIds: string[];
  bookedSeatIds: Set<string>;
  heldSeatIds: Set<string>;
  hoveredSeatId: string | null;
  cameraPreset: CameraPreset;
  presetTrigger: number;
  previewSeat: EnrichedSeat | null;
  previewTrigger: number;
  lightingMode: LightingMode;
  isMuted: boolean;
  skipEntrance: boolean;
  reducedMotion: boolean;
  onMuteStateChange?: (muted: boolean) => void;
  onHoverSeat: (seatId: string | null, clientPos?: { x: number; y: number }) => void;
  onSelectSeat: (seatId: string) => void;
  onEntranceComplete: () => void;
  onSceneReady: () => void;
  onWebGLError: () => void;
  cameraSamples: CameraSample[];
}

const PRESET_VIEWS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number]; fov: number }
> = {
  overview: { pos: [0, 9.0, -2.0], target: [0, 3.2, -16.5], fov: 56 },
  mainFloor: { pos: [0, 5.0, -2.6], target: [0, 1.4, -11.5], fov: 48 },
  balcony: { pos: [0, 8.7, -18.0], target: [0, 6.25, -26.2], fov: 43 },
  royalLounge: { pos: [0, 5.9, -14.2], target: [0, 3.25, -22.8], fov: 46 },
};

type AuditoriumContentProps = Omit<AuditoriumSceneProps, "onWebGLError">;

function AuditoriumContent({
  visible,
  hlsStreamSrc,
  seatsById,
  selectedSeatIds,
  bookedSeatIds,
  heldSeatIds,
  hoveredSeatId,
  cameraPreset,
  presetTrigger,
  previewSeat,
  previewTrigger,
  lightingMode,
  isMuted,
  skipEntrance,
  reducedMotion,
  onMuteStateChange,
  onHoverSeat,
  onSelectSeat,
  onEntranceComplete,
  onSceneReady,
  cameraSamples,
}: AuditoriumContentProps) {
  const { scene: cachedScene } = useGLTF("/theatre/CineVerse_Web.glb");
  // Per-visit objects and materials; cached immutable geometry/textures remain reusable.
  const scene = useMemo(() => {
    const cloned = cachedScene.clone(true);
    const materials = new Map<THREE.Material, THREE.Material>();
    const cloneMat = (m: THREE.Material) => {
      if (!materials.has(m)) materials.set(m, m.clone());
      return materials.get(m)!;
    };
    cloned.traverse(obj => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.material = Array.isArray(obj.material) ? obj.material.map(cloneMat) : cloneMat(obj.material);
      obj.raycast = () => {}; // Only the seat instance batches participate in picking.
    });
    cloned.userData.ownedMaterials = [...materials.values()];
    return cloned;
  }, [cachedScene]);
  const instancesRef = useRef<ReturnType<typeof createSeatInstances> | null>(null);
  const { camera, gl, scene: threeScene, setDpr, invalidate } = useThree();
  const isLowPowerGpu = useMemo(() => {
    try {
      const ctx = gl.getContext();
      const dbg = ctx.getExtension("WEBGL_debug_renderer_info");
      if (!dbg) return false;
      const renderer = String(ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "");
      return /intel|uhd|hd graphics|iris|swiftshader|llvmpipe|software/i.test(renderer);
    } catch {
      return false;
    }
  }, [gl]);
  useEffect(() => {
    if (isLowPowerGpu) {
      setDpr(0.75);
    }
  }, [isLowPowerGpu, setDpr]);
  const cameraRef = useRef(camera);
  const threeSceneRef = useRef(threeScene);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [controlsEnabled, setControlsEnabled] = React.useState(false);
  const isAnimatingCameraRef = useRef(false);
  const entranceDoneRef = useRef(false);
  const entranceStartRef = useRef<number | null>(null);
  const readyNotifiedRef = useRef(false);
  const lightingModeRef = useRef(lightingMode);
  useEffect(() => {
    lightingModeRef.current = lightingMode;
  }, [lightingMode]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const projectionStreamRef = useRef<{ stream: VideoStream; play: () => void } | null>(null);
  const projectionVisibleRef = useRef(visible);
  const isMutedRef = useRef(isMuted);
  const onMuteStateChangeRef = useRef(onMuteStateChange);
  useEffect(() => {
    onMuteStateChangeRef.current = onMuteStateChange;
  }, [onMuteStateChange]);
  useEffect(() => {
    isMutedRef.current = isMuted;
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
      if (!isMuted && projectionVisibleRef.current && !document.hidden) {
        videoRef.current.volume = 0.8;
        videoRef.current.play().catch(() => {});
      }
    }
  }, [isMuted]);

  // Performance telemetry refs
  const perfRef = useRef({ frames: 0, lastTime: 0 });
  const qualityRef = useRef({ low: 0, high: 0, samples: 0 });
  const lookVelRef = useRef({ yaw: 0, pitch: 0 });
  const lookUntilRef = useRef(0);

  useEffect(() => {
    cameraRef.current = camera;
    threeSceneRef.current = threeScene;
  }, [camera, threeScene]);

  // PMREM indirect environment lighting so velvet sheen, satin walnut & champagne brass render photorealistically
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    const targetScene = threeSceneRef.current;
    targetScene.environment = envRT.texture;

    return () => {
      if (targetScene.environment === envRT.texture) {
        targetScene.environment = null;
      }
      envRT.dispose();
      roomEnv.dispose();
      pmrem.dispose();
    };
  }, [gl]);

  // Store original materials per seat mesh without mutating shared GLB materials
  const seatMeshMapRef = useRef<
    Map<
      string,
      Array<{ mesh: THREE.Mesh; origMaterial: THREE.Material | THREE.Material[] }>
    >
  >(new Map());

  // Cached velvet-preserving highlight clones per original material
  const selectedCloneCacheRef = useRef<Map<THREE.Material, THREE.Material>>(new Map());
  const hoveredCloneCacheRef = useRef<Map<THREE.Material, THREE.Material>>(new Map());
  const unavailableGoldCacheRef = useRef(new Map<THREE.Material, Partial<Record<"booked" | "held", THREE.Material>>>());

  // Distinct muted materials for booked / held seats (#241419 charcoal-burgundy, #6E4B56 dusty mauve)
  const statusMaterials = useMemo(() => {
    return {
      booked: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#241419"),
        emissive: new THREE.Color("#0B090A"),
        emissiveIntensity: 0.04,
        roughness: 0.92,
        metalness: 0.02,
      }),
      held: new THREE.MeshStandardMaterial({
        color: new THREE.Color("#6E4B56"),
        emissive: new THREE.Color("#C9B9BE"),
        emissiveIntensity: 0.08,
        roughness: 0.82,
        metalness: 0.03,
      }),
    };
  }, []);

  useEffect(() => {
    const selectedCache = selectedCloneCacheRef.current;
    const hoveredCache = hoveredCloneCacheRef.current;
    const unavailableGoldCache = unavailableGoldCacheRef.current;
    return () => {
      Object.values(statusMaterials).forEach((m) => m.dispose());
      selectedCache.forEach((m) => m.dispose());
      hoveredCache.forEach((m) => m.dispose());
      selectedCache.clear();
      hoveredCache.clear();
      unavailableGoldCache.forEach((variants) => Object.values(variants).forEach((m) => m.dispose()));
      unavailableGoldCache.clear();
    };
  }, [statusMaterials]);

  // Index all 250 SEAT_* nodes, tune PBR envMapIntensity & tag child meshes for raycasting
  useEffect(() => {
    const map = new Map<
      string,
      Array<{ mesh: THREE.Mesh; origMaterial: THREE.Material | THREE.Material[] }>
    >();

    const tuneMat = (m: THREE.Material) => {
      if (m instanceof THREE.MeshPhysicalMaterial) {
        if (m.metalness > 0.4) {
          // Champagne brass cupholders & railings
          m.roughness = Math.max(0.32, m.roughness);
          m.envMapIntensity = 0.75;
        } else if (m.sheen > 0) {
          if (isLowPowerGpu) {
            // Preserve exact velvet tone without costly per-pixel Charlie sheen BRDF on integrated GPUs
            m.sheen = 0;
            m.roughness = Math.max(0.68, m.roughness * 0.94);
            m.envMapIntensity = 0.85;
          } else {
            // Luxury burgundy velvet upholstery with visible stitching & soft grazing sheen
            m.sheen = Math.min(0.56, m.sheen);
            m.sheenRoughness = 0.72;
            m.envMapIntensity = 0.75;
          }
        } else {
          m.envMapIntensity = 0.62;
        }
        m.needsUpdate = true;
      } else if (m instanceof THREE.MeshStandardMaterial) {
        if (m.metalness > 0.4) {
          m.roughness = Math.max(0.32, m.roughness);
          m.envMapIntensity = 0.75;
        } else {
          m.envMapIntensity = 0.65;
        }
        m.needsUpdate = true;
      }
    };

    scene.traverse((obj) => {
      if (obj.name && seatsById.has(obj.name)) {
        const seatId = obj.name;
        const entries: Array<{
          mesh: THREE.Mesh;
          origMaterial: THREE.Material | THREE.Material[];
        }> = [];
        obj.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.userData.seatId = seatId;
            mesh.frustumCulled = true;
            if (Array.isArray(mesh.material)) {
              mesh.material.forEach(tuneMat);
            } else if (mesh.material) {
              tuneMat(mesh.material);
            }
            entries.push({ mesh, origMaterial: mesh.material });
          }
        });
        if (entries.length > 0) {
          map.set(seatId, entries);
        }
      } else if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.frustumCulled = true;
        if (mesh.name !== "CINEMA_SCREEN") {
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach(tuneMat);
          } else if (mesh.material) {
            tuneMat(mesh.material);
          }
        }
      }
    });

    seatMeshMapRef.current = map;
    const instances = createSeatInstances(scene, map);
    instancesRef.current = instances;
    return () => { instances.dispose(); instancesRef.current = null; };
  }, [scene, seatsById, isLowPowerGpu]);

  // Apply seat availability & velvet-preserving selection/hover states
  useEffect(() => {
    const getVariantMaterial = (
      orig: THREE.Material | THREE.Material[],
      mode: "selected" | "hovered"
    ): THREE.Material | THREE.Material[] => {
      const cache =
        mode === "selected" ? selectedCloneCacheRef.current : hoveredCloneCacheRef.current;

      const cloneOne = (mat: THREE.Material): THREE.Material => {
        const existing = cache.get(mat);
        if (existing) return existing;
        const cloned = mat.clone();
        if (
          cloned instanceof THREE.MeshStandardMaterial ||
          cloned instanceof THREE.MeshPhysicalMaterial
        ) {
          const leather = mat.name.startsWith("Golden lounge");
          cloned.emissive.set(leather
            ? (mode === "selected" ? "#C69547" : "#EBD0A3")
            : (mode === "selected" ? "#8E1F42" : "#C9B9BE"));
          cloned.emissiveIntensity = mode === "selected" ? 0.22 : 0.08;
          if (cloned instanceof THREE.MeshPhysicalMaterial && cloned.sheen > 0) {
            if (isLowPowerGpu) {
              cloned.sheen = 0;
            } else {
              cloned.sheenColor = new THREE.Color(mode === "selected" ? "#F5F1EB" : "#E295AD");
              cloned.sheen = Math.min(1, cloned.sheen + 0.25);
            }
          }
        }
        cache.set(mat, cloned);
        return cloned;
      };

      return Array.isArray(orig) ? orig.map(cloneOne) : cloneOne(orig);
    };

    const unavailable = (original: THREE.Material | THREE.Material[], status: "held" | "booked") => {
      const adapt = (material: THREE.Material) => {
        if (!(material instanceof THREE.MeshStandardMaterial) || !material.name.startsWith("Golden lounge")) {
          return statusMaterials[status];
        }
        const cache = unavailableGoldCacheRef.current;
        const variants = cache.get(material) ?? {};
        if (!variants[status]) {
          const clone = material.clone();
          clone.color.multiplyScalar(status === "booked" ? 0.34 : 0.60);
          clone.roughness = Math.max(0.72, clone.roughness);
          variants[status] = clone;
          cache.set(material, variants);
        }
        return variants[status];
      };
      return Array.isArray(original) ? original.map(adapt) : adapt(original);
    };

    const selectedSet = new Set(selectedSeatIds);
    seatMeshMapRef.current.forEach((entries, seatId) => {
      for (const { mesh, origMaterial } of entries) {
        if (selectedSet.has(seatId)) {
          mesh.material = getVariantMaterial(origMaterial, "selected");
        } else if (bookedSeatIds.has(seatId)) {
          mesh.material = unavailable(origMaterial, "booked");
        } else if (heldSeatIds.has(seatId)) {
          mesh.material = unavailable(origMaterial, "held");
        } else if (hoveredSeatId === seatId) {
          mesh.material = getVariantMaterial(origMaterial, "hovered");
        } else {
          mesh.material = origMaterial;
        }
      }
    });
    instancesRef.current?.update();
  }, [selectedSeatIds, bookedSeatIds, heldSeatIds, hoveredSeatId, statusMaterials, scene, seatsById, isLowPowerGpu]);

  // Map live HLS trailer onto CINEMA_SCREEN using THREE.VideoTexture
  useEffect(() => {
    const screenObj = scene.getObjectByName("CINEMA_SCREEN") as THREE.Mesh | undefined;
    if (!screenObj) {
      if (!readyNotifiedRef.current) {
        readyNotifiedRef.current = true;
        onSceneReady();
      }
      return;
    }

    const origScreenMat = screenObj.material;
    const video = document.createElement("video");
    video.muted = isMutedRef.current;
    video.volume = 0.8;
    video.loop = true;
    video.playsInline = true;
    video.crossOrigin = "anonymous";
    video.preload = "auto";
    videoRef.current = video;

    const videoTexture = new THREE.VideoTexture(video);
    videoTexture.colorSpace = THREE.SRGBColorSpace;
    videoTexture.flipY = false;
    videoTexture.minFilter = THREE.LinearFilter;
    videoTexture.magFilter = THREE.LinearFilter;
    videoTexture.generateMipmaps = false;

    // Cover 100% of CINEMA_SCREEN (18m x 7m) edge-to-edge without black bars or distortion
    const applyCoverAspect = () => {
      if (!video.videoWidth || !video.videoHeight) return;
      const videoAspect = video.videoWidth / video.videoHeight;
      const box = new THREE.Box3().setFromObject(screenObj);
      const size = new THREE.Vector3();
      box.getSize(size);
      const screenAspect = size.x > 0 && size.y > 0 ? size.x / size.y : 18 / 7;

      if (screenAspect > videoAspect) {
        const repeatY = videoAspect / screenAspect;
        videoTexture.repeat.set(1, repeatY);
        videoTexture.offset.set(0, (1 - repeatY) / 2);
      } else {
        const repeatX = screenAspect / videoAspect;
        videoTexture.repeat.set(repeatX, 1);
        videoTexture.offset.set((1 - repeatX) / 2, 0);
      }
      // Offset and repeat update the UV transform. VideoTexture owns video uploads.
    };
    video.addEventListener("loadedmetadata", applyCoverAspect);

    // Three.js registers its frame callback when VideoTexture is constructed. This
    // observer schedules a scene render without uploading the same video frame again.
    let frameHandle = 0;
    let fallbackHandle = 0;
    let lastFrame = -1;
    const shouldRender = () => projectionVisibleRef.current && !document.hidden
      && lightingModeRef.current === "preview";
    if (typeof video.requestVideoFrameCallback === "function") {
      const frame = () => {
        if (shouldRender()) invalidate();
        frameHandle = video.requestVideoFrameCallback(frame);
      };
      frameHandle = video.requestVideoFrameCallback(frame);
    } else {
      const tick = () => {
        if (shouldRender() && !video.paused && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          const time = video.currentTime;
          if (time !== lastFrame) {
            lastFrame = time;
            invalidate();
          }
        }
        fallbackHandle = requestAnimationFrame(tick);
      };
      fallbackHandle = requestAnimationFrame(tick);
    }
    const renderSeek = () => invalidate();
    video.addEventListener("seeked", renderSeek);

    const screenMat = new THREE.MeshBasicMaterial({
      map: videoTexture,
      toneMapped: false,
    });
    screenObj.material = screenMat;

    let disposed = false;

    const notifyReady = () => {
      if (disposed || readyNotifiedRef.current) return;
      readyNotifiedRef.current = true;
      onSceneReady();
    };

    let unlockListenerAttached = false;
    const unlockAudioOnGesture = () => {
      if (disposed || isMutedRef.current || !projectionVisibleRef.current || document.hidden) return;
      video.muted = false;
      video.volume = 0.8;
      video.play().catch(() => {});
      onMuteStateChangeRef.current?.(false);
    };

    const startPlayback = async () => {
      if (disposed || !projectionVisibleRef.current || document.hidden) return;
      applyCoverAspect();
      try {
        video.muted = isMutedRef.current;
        video.volume = 0.8;
        await video.play();
      } catch {
        if (disposed || !projectionVisibleRef.current || document.hidden) return;
        // Browser blocked unmuted autoplay: play muted and unlock on first user pointer gesture
        video.muted = true;
        onMuteStateChangeRef.current?.(true);
        await video.play().catch(() => {});
        if (!unlockListenerAttached) {
          unlockListenerAttached = true;
          window.addEventListener("pointerdown", unlockAudioOnGesture, { once: true });
        }
      }
      notifyReady();
    };

    // Safety timeout so scene always reveals even if stream buffers slowly
    const safetyTimer = window.setTimeout(notifyReady, 3500);

    const stream = attachVideoStream(video, hlsStreamSrc, startPlayback, notifyReady, {
      maxHeight: isLowPowerGpu ? 480 : 720,
      initiallySuspended: !projectionVisibleRef.current || document.hidden,
    });
    projectionStreamRef.current = { stream, play: () => { void startPlayback(); } };
    const onVisibility = () => {
      if (document.hidden || !projectionVisibleRef.current) stream.suspend();
      else { stream.resume(); void startPlayback(); }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      window.clearTimeout(safetyTimer);
      window.removeEventListener("pointerdown", unlockAudioOnGesture);
      video.removeEventListener("loadedmetadata", applyCoverAspect);
      video.removeEventListener("seeked", renderSeek);
      if (frameHandle) video.cancelVideoFrameCallback(frameHandle);
      if (fallbackHandle) cancelAnimationFrame(fallbackHandle);
      projectionStreamRef.current = null;
      videoRef.current = null;
      document.removeEventListener("visibilitychange", onVisibility);
      stream.dispose();
      videoTexture.dispose();
      screenMat.dispose();
      screenObj.material = origScreenMat;
    };
  }, [scene, hlsStreamSrc, onSceneReady, isLowPowerGpu, invalidate]);

  useEffect(() => {
    projectionVisibleRef.current = visible;
    const projection = projectionStreamRef.current;
    if (!projection) return;
    if (!visible || document.hidden) projection.stream.suspend();
    else {
      projection.stream.resume();
      projection.play();
    }
  }, [visible]);

  // Handle skipEntrance or reducedMotion immediately
  useEffect(() => {
    const cam = cameraRef.current;
    if ((skipEntrance || reducedMotion) && !entranceDoneRef.current) {
      entranceDoneRef.current = true;
      const ov = PRESET_VIEWS.overview;
      cam.position.set(...ov.pos);
      if (cam instanceof THREE.PerspectiveCamera) {
        cam.fov = ov.fov;
        cam.updateProjectionMatrix();
      }
      if (controlsRef.current) {
        controlsRef.current.target.set(...ov.target);
        controlsRef.current.update();
      }
      setControlsEnabled(true);
      onEntranceComplete();
    }
  }, [skipEntrance, reducedMotion, onEntranceComplete]);

  // Smooth GSAP camera transition helper
  const animateCameraTo = (
    pos: [number, number, number],
    target: [number, number, number],
    fov: number,
    durationSec = 1.15
  ) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    isAnimatingCameraRef.current = true;
    ctrl.enabled = false;
    const persp = cam as THREE.PerspectiveCamera;

    gsap.killTweensOf(cam.position);
    gsap.killTweensOf(ctrl.target);
    gsap.killTweensOf(persp);

    if (reducedMotion) {
      cam.position.set(...pos);
      ctrl.target.set(...target);
      persp.fov = fov;
      persp.updateProjectionMatrix();
      constrainEye(cam.position);
      cam.lookAt(ctrl.target);
      if (lightingModeRef.current !== "preview") ctrl.update();
      ctrl.enabled = lightingModeRef.current !== "preview";
      isAnimatingCameraRef.current = false;
      invalidate();
      return;
    }

    gsap.to(cam.position, {
      x: pos[0],
      y: pos[1],
      z: pos[2],
      duration: durationSec,
      ease: "power3.inOut",
      onUpdate: () => {
        cam.lookAt(ctrl.target);
        invalidate();
      },
    });

    gsap.to(ctrl.target, {
      x: target[0],
      y: target[1],
      z: target[2],
      duration: durationSec,
      ease: "power3.inOut",
      onUpdate: () => {
        cam.lookAt(ctrl.target);
        invalidate();
      },
      onComplete: () => {
        cam.lookAt(ctrl.target);
        invalidate();
        if (lightingModeRef.current !== "preview") ctrl.update();
        ctrl.enabled = lightingModeRef.current !== "preview";
        isAnimatingCameraRef.current = false;
      },
    });

    gsap.to(persp, {
      fov,
      duration: durationSec,
      ease: "power3.inOut",
      onUpdate: () => { persp.updateProjectionMatrix(); invalidate(); },
    });
  };

  // Allow immediate mouse/trackpad takeover at any time (cancels entrance tour or camera tween)
  useEffect(() => {
    const dom = gl.domElement;
    const handleUserTakeover = () => {
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (!entranceDoneRef.current) {
        entranceDoneRef.current = true;
        if (ctrl) {
          const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
          ctrl.target.copy(cam.position).addScaledVector(forward, 10);
          ctrl.update();
        }
        setControlsEnabled(true);
        onEntranceComplete();
      }
      if (isAnimatingCameraRef.current) {
        gsap.killTweensOf(cam.position);
        if (ctrl) {
          gsap.killTweensOf(ctrl.target);
          ctrl.enabled = lightingModeRef.current !== "preview";
          if (ctrl.enabled) ctrl.update();
        }
        gsap.killTweensOf(cam);
        isAnimatingCameraRef.current = false;
      }
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      handleUserTakeover();
    };
    dom.addEventListener("pointerdown", handleUserTakeover, { capture: true, passive: true });
    dom.addEventListener("wheel", onWheel, { capture: true, passive: false });
    return () => {
      dom.removeEventListener("pointerdown", handleUserTakeover, true);
      dom.removeEventListener("wheel", onWheel, true);
    };
  }, [gl, onEntranceComplete]);

  // Smooth damped 360° circular Neck Look (Yaw + Pitch) & FOV zoom in Seat Preview Mode
  useEffect(() => {
    if (lightingMode !== "preview") return;
    const dom = gl.domElement;
    let dragging = false;
    const touchPoints = new Map<number, [number, number]>();
    const touchDistance = () => {
      const [first, second] = touchPoints.values();
      return first && second ? Math.hypot(first[0] - second[0], first[1] - second[1]) : 0;
    };
    let lastX = 0;
    let lastY = 0;
    const requestLook = () => {
      lookUntilRef.current = performance.now() + 400;
      invalidate();
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 2) return;
      if (e.pointerType === "touch") touchPoints.set(e.pointerId, [e.clientX, e.clientY]);
      dom.focus({ preventScroll: true });
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture unavailable
      }
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (isAnimatingCameraRef.current) {
        gsap.killTweensOf(cam.position);
        if (ctrl) gsap.killTweensOf(ctrl.target);
        gsap.killTweensOf(cam);
        isAnimatingCameraRef.current = false;
      }
      document.body.style.cursor = "grabbing";
    };

    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      if (e.pointerType === "touch") {
        if (!touchPoints.has(e.pointerId)) return;
        const previousDistance = touchDistance();
        touchPoints.set(e.pointerId, [e.clientX, e.clientY]);
        if (touchPoints.size > 1) {
          const cam = cameraRef.current;
          const distance = touchDistance();
          if (cam instanceof THREE.PerspectiveCamera && previousDistance > 0 && distance > 0) {
            cam.fov = THREE.MathUtils.clamp(cam.fov * previousDistance / distance, 32, 68);
            cam.updateProjectionMatrix();
            requestLook();
          }
          lookVelRef.current = { yaw: 0, pitch: 0 };
          return;
        }
      }
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (isAnimatingCameraRef.current) {
        gsap.killTweensOf(cam.position);
        if (ctrl) gsap.killTweensOf(ctrl.target);
        gsap.killTweensOf(cam);
        isAnimatingCameraRef.current = false;
      }

      // Apply immediate circular rotation + store velocity for silky inertia glide
      const dYaw = dx * 0.0052;
      const dPitch = dy * 0.0044;
      lookVelRef.current.yaw = dYaw * 0.45;
      lookVelRef.current.pitch = dPitch * 0.45;

      const euler = new THREE.Euler().setFromQuaternion(cam.quaternion, "YXZ");
      euler.y += dYaw;
      euler.x = THREE.MathUtils.clamp(euler.x + dPitch, -1.05, 1.2);
      euler.z = 0;
      cam.quaternion.setFromEuler(euler);
      requestLook();
    };

    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      touchPoints.delete(e.pointerId);
      const remaining = touchPoints.values().next().value;
      if (remaining) {
        [lastX, lastY] = remaining;
        return;
      }
      dragging = false;
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      onHoverSeat(null);
    document.body.style.cursor = "grab";
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (isAnimatingCameraRef.current) {
        gsap.killTweensOf(cam.position);
        if (ctrl) gsap.killTweensOf(ctrl.target);
        gsap.killTweensOf(cam);
        isAnimatingCameraRef.current = false;
      }

      if (e.ctrlKey && cam instanceof THREE.PerspectiveCamera) {
        cam.fov = THREE.MathUtils.clamp(cam.fov + e.deltaY * 0.03, 32, 68);
        cam.updateProjectionMatrix();
        requestLook();
        return;
      }

      const euler = new THREE.Euler().setFromQuaternion(cam.quaternion, "YXZ");
      if (Math.abs(e.deltaX) > 0.5) {
        euler.y -= e.deltaX * 0.0028;
      }
      if (Math.abs(e.deltaY) > 0.5) {
        euler.x = THREE.MathUtils.clamp(euler.x - e.deltaY * 0.0022, -1.05, 1.2);
      }
      euler.z = 0;
      cam.quaternion.setFromEuler(euler);
      requestLook();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const cam = cameraRef.current;
      const euler = new THREE.Euler().setFromQuaternion(cam.quaternion, "YXZ");
      const step = 0.06;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        euler.y += step;
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        euler.y -= step;
      } else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        euler.x = THREE.MathUtils.clamp(euler.x + step, -1.05, 1.2);
      } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
        euler.x = THREE.MathUtils.clamp(euler.x - step, -1.05, 1.2);
      } else {
        return;
      }
      e.preventDefault();
      euler.z = 0;
      cam.quaternion.setFromEuler(euler);
      requestLook();
    };

    document.body.style.cursor = "grab";
    dom.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    dom.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("pointercancel", onUp);
    dom.addEventListener("keydown", onKeyDown);
    return () => {
      lookVelRef.current = { yaw: 0, pitch: 0 };
      document.body.style.cursor = "auto";
      dom.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      dom.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointercancel", onUp);
      dom.removeEventListener("keydown", onKeyDown);
    };
  }, [gl, lightingMode, invalidate, onHoverSeat]);

  // Trigger camera preset changes
  useEffect(() => {
    if (presetTrigger === 0) return;
    entranceDoneRef.current = true;
    const view = PRESET_VIEWS[cameraPreset];
    animateCameraTo(view.pos, view.target, view.fov, 1.1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetTrigger, cameraPreset]);

  // Trigger individual seat viewpoint preview (30-35mm natural focal length + railing/seatback clearance)
  useEffect(() => {
    if (previewTrigger === 0 || !previewSeat) return;
    entranceDoneRef.current = true;
    const rawPos = previewSeat.seat_view.position;
    const pos: [number, number, number] = [
      rawPos[0],
      rawPos[1] + (previewSeat.deck === "balcony" ? 0.16 : 0.12),
      rawPos[2] + 0.18,
    ];
    const screenTarget: [number, number, number] = [0, 5.05, -0.2];
    const dir = new THREE.Vector3(
      screenTarget[0] - pos[0],
      screenTarget[1] - pos[1],
      screenTarget[2] - pos[2]
    ).normalize();
    const shortTarget: [number, number, number] = [
      pos[0] + dir.x * 1.1,
      pos[1] + dir.y * 1.1,
      pos[2] + dir.z * 1.1,
    ];
    const naturalFov = Math.min(40, Math.max(36, previewSeat.seat_view.vertical_fov_degrees * 0.78));
    animateCameraTo(pos, shortTarget, naturalFov, 1.25);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewTrigger, previewSeat]);

  // Camera entrance tour from camera_path.json + safe anti-clipping bounds + perf telemetry
  useFrame((state) => {
    const cam = cameraRef.current;
    if (!entranceDoneRef.current && cameraSamples.length > 1) {
      if (entranceStartRef.current === null) {
        entranceStartRef.current = state.clock.elapsedTime;
      }
      const elapsed = Math.max(0, state.clock.elapsedTime - entranceStartRef.current);
      const tourDuration = 5.2; // Crisp 5.2s entrance along exported Blender path
      const t = THREE.MathUtils.clamp(elapsed / tourDuration, 0, 1);
      const exactIdx = t * (cameraSamples.length - 1);
      const i0 = THREE.MathUtils.clamp(Math.floor(exactIdx), 0, cameraSamples.length - 1);
      const i1 = Math.min(cameraSamples.length - 1, i0 + 1);
      const alpha = Math.max(0, exactIdx - i0);

      const s0 = cameraSamples[i0];
      const s1 = cameraSamples[i1];
      if (!s0 || !s1) return;

      cam.position.set(
        THREE.MathUtils.lerp(s0.position[0], s1.position[0], alpha),
        THREE.MathUtils.lerp(s0.position[1], s1.position[1], alpha),
        THREE.MathUtils.lerp(s0.position[2], s1.position[2], alpha)
      );

      const q0 = new THREE.Quaternion(...s0.quaternion_xyzw);
      const q1 = new THREE.Quaternion(...s1.quaternion_xyzw);
      cam.quaternion.copy(q0).slerp(q1, alpha);

      if (cam instanceof THREE.PerspectiveCamera) {
        cam.fov = THREE.MathUtils.lerp(
          s0.vertical_fov_degrees,
          s1.vertical_fov_degrees,
          alpha
        );
        cam.updateProjectionMatrix();
      }

      if (t >= 1) {
        entranceDoneRef.current = true;
        if (controlsRef.current) {
          controlsRef.current.target.set(...PRESET_VIEWS.overview.target);
          controlsRef.current.update();
        }
        setControlsEnabled(true);
        onEntranceComplete();
      }
      constrainEye(cam.position);
      return;
    }

    // Smooth inertia glide for 360° circular Neck Look in Seat Preview Mode
    if (lightingModeRef.current === "preview" && !isAnimatingCameraRef.current) {
      constrainEye(cam.position);
      const { yaw, pitch } = lookVelRef.current;
      if (Math.abs(yaw) > 0.0001 || Math.abs(pitch) > 0.0001) {
        const euler = new THREE.Euler().setFromQuaternion(cam.quaternion, "YXZ");
        euler.y += yaw;
        euler.x = THREE.MathUtils.clamp(euler.x + pitch, -1.05, 1.2);
        euler.z = 0;
        cam.quaternion.setFromEuler(euler);
        lookVelRef.current.yaw *= 0.86;
        lookVelRef.current.pitch *= 0.86;
        invalidate();
      }
      return;
    }

    const controls = controlsRef.current;
    if (controls?.enabled && !isAnimatingCameraRef.current) {
      constrainOrbit(cam, controls.target);
    } else {
      constrainEye(cam.position);
    }
  });

  useFrame(() => {
    const now = performance.now();
    if (perfRef.current.lastTime === 0) {
      perfRef.current.lastTime = now;
    }
    const preview = lightingModeRef.current === "preview";
    // A stationary 24 fps projection is healthy. Only adapt resolution based
    // on render throughput when the camera actually asks for continuous frames.
    const responsive = !preview || now < lookUntilRef.current;
    perfRef.current.frames += 1;
    if (now - perfRef.current.lastTime >= 1000) {
      const fps = Math.round((perfRef.current.frames * 1000) / (now - perfRef.current.lastTime));
      const quality = qualityRef.current;
      quality.samples++;
      quality.low = responsive && fps < (preview ? 55 : 28) ? quality.low + 1 : 0;
      quality.high = responsive && fps > 55 ? quality.high + 1 : 0;
      // Ignore shader compilation/tour startup. Adjust pixel density only, never
      // seat geometry, PBR materials, camera positions or the calibrated lights.
      if (quality.samples > 4 && !document.hidden) {
        const current = gl.getPixelRatio();
        const minDpr = isLowPowerGpu ? (preview ? 0.60 : 0.65) : 0.85;
        if (quality.low >= 2 && current > minDpr) {
          setDpr(Math.max(minDpr, Number((current - 0.15).toFixed(2)))); quality.low = 0;
        } else if (quality.high >= 12 && current < Math.min(devicePixelRatio, 1.75)) {
          setDpr(Math.min(devicePixelRatio, 1.75, current + 0.25)); quality.high = 0;
        }
      }
      (window as unknown as Record<string, unknown>).__CINEVERSE_PERF__ = {
        fps,
        cameraPosition: cameraRef.current.position.toArray(),
        cameraFov: (cameraRef.current as THREE.PerspectiveCamera).fov,
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
        programs: gl.info.programs?.length,
        dpr: gl.getPixelRatio(),
      };
      perfRef.current.frames = 0;
      perfRef.current.lastTime = now;
    }
  });

  useEffect(() => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    const sceneTarget = threeSceneRef.current;
    const owned = scene.userData.ownedMaterials as THREE.Material[];
    return () => {
      gsap.killTweensOf([cam, cam.position, sceneTarget]);
      if (ctrl) gsap.killTweensOf(ctrl.target);
      owned.forEach(m => m.dispose());
      document.body.style.cursor = "auto";
    };
  }, [scene]);

  // Selected seat 3D marker positions (subtle floating ivory ring above selected seats)
  const selectedSeatMarkers = useMemo(() => {
    const markers: Array<{ id: string; pos: [number, number, number] }> = [];
    for (const id of selectedSeatIds) {
      const seat = seatsById.get(id);
      if (!seat) continue;
      const [x, y, z] = seat.position;
      markers.push({
        id,
        pos: [x, y + (seat.sofaPairLabel ? 0.85 : 0.95), z],
      });
    }
    return markers;
  }, [selectedSeatIds, seatsById]);

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    const seatId = intersectedSeat(e);
    if (seatId) {
      e.stopPropagation();
      document.body.style.cursor = bookedSeatIds.has(seatId) ? "not-allowed" : "pointer";
      onHoverSeat(seatId, { x: e.clientX, y: e.clientY });
    }
  };

  const handlePointerOut = () => {
    document.body.style.cursor = "auto";
    if (hoveredSeatId !== null) {
      onHoverSeat(null);
    }
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 5) return; // Ignore orbit drags
    const seatId = intersectedSeat(e);
    if (seatId) {
      e.stopPropagation();
      onSelectSeat(seatId);
    }
  };

  return (
    <>
      <color attach="background" args={["#0B090A"]} />
      <fogExp2 attach="fog" args={["#0B090A", 0.0085]} />
      <GoldenLoungeLighting
        mode={lightingMode}
        reducedMotion={reducedMotion}
        videoRef={videoRef}
        cameraMotionUntil={lookUntilRef}
      />
      <SeatContactShadows key={seatsById.size} seatsById={seatsById} />

      <primitive
        object={scene}
        onPointerMove={lightingMode === "booking" ? handlePointerMove : undefined}
        onPointerOut={lightingMode === "booking" ? handlePointerOut : undefined}
        onClick={handleClick}
      />

      {/* Refined thin Porcelain White ivory outline + Warm Brass halo above selected seats (preserves velvet texture) */}
      {selectedSeatMarkers.map((m) => (
        <group key={m.id} position={m.pos}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.18, 0.215, 32]} />
            <meshBasicMaterial color="#F5F1EB" side={THREE.DoubleSide} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.1, 0.125, 24]} />
            <meshBasicMaterial color="#C6A36B" side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}

      <OrbitControls
        ref={controlsRef}
        enabled={(controlsEnabled || skipEntrance) && lightingMode !== "preview"}
        makeDefault
        enableRotate
        enablePan
        enableZoom
        screenSpacePanning
        rotateSpeed={0.75}
        panSpeed={0.95}
        zoomSpeed={0.95}
        enableDamping
        dampingFactor={0.12}
        touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
        {...ORBIT_LIMITS}
      />
    </>
  );
}

export const AuditoriumScene = React.memo(function AuditoriumScene(props: AuditoriumSceneProps) {
  return (
    <div
      className="relative h-full w-full touch-none overscroll-none bg-[#0D090B]"
      onContextMenu={(e) => e.preventDefault()}
    >
      <Canvas
        dpr={[1, 1.75]}
        frameloop={!props.visible ? "never" : props.lightingMode === "preview" ? "demand" : "always"}
        camera={{ position: [0, 5.7, -22], fov: 49.4, near: 0.15, far: 90 }}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onCreated={({ gl }) => {
          gl.domElement.tabIndex = 0;
          gl.domElement.setAttribute("aria-label", "Auditorium view. Use the 2D seat map for keyboard seat selection.");
          gl.domElement.addEventListener(
            "webglcontextlost",
            (e) => {
              e.preventDefault();
              props.onWebGLError();
            },
            false
          );
        }}
      >
        <AuditoriumContent {...props} />
      </Canvas>
    </div>
  );
});

useGLTF.preload("/theatre/CineVerse_Web.glb");
