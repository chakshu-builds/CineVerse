
"use client";

import React, { useEffect, useCallback, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useRouteIntent } from "@/hooks/useRouteIntent";
import { takeTheatreTrailer } from "@/lib/media/theatreTrailerWarmup";
import { resolveYouTubeId } from "@/lib/media/resolveYouTubeId";
import { getTrailerPath } from "@/lib/media/trailers";
import * as T from "three";
import { loadSeatLod } from "@/features/theatre/loaders/loadSeatLod";
import { createSeatLodBatches } from "@/features/theatre/renderers/seatLodBatches";
import { batchStaticHallMeshes } from "@/features/theatre/renderers/batchStaticHallMeshes";
import {
  HeadMovement,
  LOOK_EPSILON,
  OVERVIEW_LOOK,
  SEATED_LOOK,
  shortestYaw,
} from "@/features/theatre/controls/headMovement";
import { loadHallModel } from "@/features/theatre/loaders/loadHallModel";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

import {
  AuditoriumNavbar,
  BookingDock,
  SeatSelectionCard,
} from "@/features/theatre/components/AuditoriumOverlay";
import { getMovieBySlugOrId } from "@/features/movies/catalogue";
import { attachVideoStream, type VideoStream } from "@/lib/media/videoStream";
import {
  createCheckoutSession,
  getCheckoutSession,
} from "@/services/checkoutService";
import type { CheckoutLineItem } from "@/services/types";
import { getAuditoriumInfo } from "@/services/auditoriumsService";
import { getScreeningSeatInventory, holdSeats, releaseSeats, HOLD_DURATION_MS } from "@/services/seatInventoryService";

import { ScreenXSeatCard } from "@/features/theatre/renderers/screenx/ScreenXSeatCard";
import { bindScreenCover, measureScreen } from "@/features/theatre/shaders/screenCover";
import { screenXProjection, finishScreenX } from "@/features/theatre/renderers/screenx/screenXProjection";

function disposeModel(root: T.Object3D) {
  const geometries = new Set<T.BufferGeometry>();
  const materials = new Set<T.Material>();
  const textures = new Set<T.Texture>();
  root.traverse(obj => {
    if (obj instanceof T.InstancedMesh) obj.dispose();
    if (!(obj instanceof T.Mesh)) return;
    geometries.add(obj.geometry);
    for (const mat of [obj.material].flat()) materials.add(mat);
  });
  materials.forEach(mat => {
    for (const value of Object.values(mat)) if (value instanceof T.Texture) textures.add(value);
    mat.dispose();
  });
  textures.forEach(tex => {
    tex.dispose();
    if (typeof ImageBitmap !== "undefined" && tex.image instanceof ImageBitmap) tex.image.close();
  });
  geometries.forEach(geo => geo.dispose());
}

interface HallSeat {
  id: string;
  row: string;
  col: number;
  x: number;
  y: number;
  z: number;
  category: string;
  price: number;
  booked: boolean;
}

export function HallAuditorium({ defaultHall }: { defaultHall: string }) {
  const params = useSearchParams();
  const hall = getAuditoriumInfo(params.get("auditorium") || defaultHall);
  return <HallScene key={hall.id + params.toString()} hall={hall} />;
}

function HallScene({ hall }: { hall: ReturnType<typeof getAuditoriumInfo> }) {
  const panoramic = hall.slug === "screenx";
  const SeatCard = panoramic ? ScreenXSeatCard : SeatSelectionCard;
  const imax = hall.slug === "imax";
  const optimizeHall = panoramic || imax;
  const router = useRouter();
  const prefetch = useRouteIntent();
  const navigationStarted = useRef(false);
  const [openingCheckout, setOpeningCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const searchParams = useSearchParams();
  const mountRef = useRef<HTMLDivElement | null>(null);

  const movieParam = searchParams.get("movie") ?? "avengers-doomsday";
  const dateParam = searchParams.get("date") ?? "";
  const langParam = searchParams.get("lang") ?? "";
  const formatParam = searchParams.get("format") || hall.formats[0];
  const displayedFormat = formatParam.replace(/\s*[•·–—-]?\s*demo screening\s*/gi, "").trim();
  const screeningDate = dateParam || new Date().toISOString().slice(0, 10);
  const showtime = searchParams.get("time") || searchParams.get("showtime") || "19:30";
  const screeningId = searchParams.get("screening") || [hall.id, movieParam, screeningDate, showtime].join("_");
  const basePrice = Number(searchParams.get("price")) / 100 || (panoramic ? 399 : imax ? 290 : 299);

  const movie = getMovieBySlugOrId(movieParam);
  const trailerSrc = getTrailerPath(movie?.localId ?? movieParam, movie?.localTrailerSrc);
  const youtubeId = trailerSrc ? null : resolveYouTubeId(movie);

  const [seats, setSeats] = useState<HallSeat[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const { session, expired } = getCheckoutSession();
    return !expired && session?.screeningId === screeningId && session.auditoriumId === hall.id
      ? session.seatIds : [];
  });
  const toggleSeat = useCallback((id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }, []);
  const [activeSeat, setActiveSeat] = useState<HallSeat | null>(null);
  const [hoveredSeat, setHoveredSeat] = useState<HallSeat | null>(null);
  const tooltip = useRef<HTMLDivElement | null>(null);
  const hoverPosition = useRef({ x: 0, y: 0 });
  const positionTooltip = useCallback(() => {
    const node = tooltip.current;
    if (!node) return;
    const { x, y } = hoverPosition.current;
    node.style.left = Math.max(8, Math.min(window.innerWidth - 180, x + 14)) + "px";
    node.style.top = Math.max(68, y - 46) + "px";
  }, []);
  const connectTooltip = useCallback((node: HTMLDivElement | null) => {
    tooltip.current = node;
    positionTooltip();
  }, [positionTooltip]);
  const [holdSeconds, setHoldSeconds] = useState(HOLD_DURATION_MS / 1000);
  const [inPov, setInPov] = useState(false);
  const [lightingMode] = useState<"preshow" | "movie">("preshow");
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [youtubeUnavailable, setYoutubeUnavailable] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  const selectedIdsRef = useRef<string[]>([]);
  const apiRef = useRef<{
    enterPov: (seat: HallSeat) => void;
    exitPov: () => void;
    syncMaterials: (ids: string[]) => void;
    pauseTrailer: () => void;
  } | null>(null);

  useEffect(() => {
    const removed = selectedIdsRef.current.filter(id => !selectedIds.includes(id));
    if (removed.length) releaseSeats(screeningId, removed);
    selectedIdsRef.current = selectedIds;
    apiRef.current?.syncMaterials(selectedIds);
  }, [selectedIds, screeningId]);

  useEffect(() => {
    if (!selectedIds.length) return;
    const { expiresAt } = holdSeats(screeningId, selectedIds);
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((Date.parse(expiresAt) - Date.now()) / 1000));
      setHoldSeconds(remaining);
      if (!remaining) {
        setSelectedIds([]);
        setActiveSeat(null);
      }
    };
    const firstFrame = window.requestAnimationFrame(tick);
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.clearInterval(timer);
    };
  }, [screeningId, selectedIds]);

  const lightingModeRef = useRef(lightingMode);
  useEffect(() => {
    lightingModeRef.current = lightingMode;
  }, [lightingMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      const frame = requestAnimationFrame(() => {
        setLoading(false);
        setWebglError("WebGL could not be initialized on this device.");
      });
      return () => cancelAnimationFrame(frame);
    }

    const isMobile = window.innerWidth < 768;
    const touchDevice = window.matchMedia("(pointer: coarse)").matches;
    const dprLimit = imax ? 1 : panoramic
      ? (isMobile ? 1 : 1.25)
      : (isMobile ? 1.5 : touchDevice ? 1.65 : 2);
    const maxDpr = Math.min(window.devicePixelRatio || 1, dprLimit);
    renderer.setPixelRatio(maxDpr);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new T.Scene();
    scene.background = new T.Color("#06070a");
    scene.fog = new T.FogExp2("#06070a", 0.008);

    const camera = new T.PerspectiveCamera(
      56,
      container.clientWidth / Math.max(1, container.clientHeight),
      panoramic ? 0.035 : 0.15,
      120
    );
    const defaultPos = panoramic ? new T.Vector3(0, 6.4, 3.95) : imax ? new T.Vector3(0, 7.6, 5.2) : new T.Vector3(0, 6.2, 3.2);
    const focus = panoramic ? new T.Vector3(0, 2.3, -8) : imax ? new T.Vector3(0, 3.4, 21) : new T.Vector3(0, 3.2, 16.5);
    const savedExplorePos = defaultPos.clone();
    let entryProgress = 0;
    camera.position.copy(
      panoramic
        ? new T.Vector3(0, 4.4, 6.8)
        : imax
          ? new T.Vector3(0, 4.2, 2.8)
          : new T.Vector3(0, 3.8, 1.5)
    );
    camera.lookAt(focus);

    const pmrem = new T.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envRT = pmrem.fromScene(room, 0.04);
    room.dispose();
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.28;

    // Post-processing: Clean RenderPass + OutputPass (zero artificial bloom/halos)
    const composer = optimizeHall ? null : new EffectComposer(renderer);
    // Renderer antialiasing only covers the default framebuffer. RenderPass
    // writes to the composer's read buffer before OutputPass displays it.
    if (composer) composer.readBuffer.samples = Math.min(4, renderer.capabilities.maxSamples);
    composer?.addPass(new RenderPass(scene, camera));
    composer?.addPass(new OutputPass());

    // 3-Layer Lighting: Soft Hemisphere/Ambient + Controlled 3200K Downlights (no blue RectAreaLight wash)
    const ambient = new T.AmbientLight("#c8d6f0", 0.14);
    const hemi = new T.HemisphereLight("#dce6ff", "#221924", 0.28);
    scene.add(ambient, hemi);

    const rearWash = new T.PointLight("#ffd7a3", 28, 30, 1.6);
    rearWash.position.set(0, 8.2, -10.5);
    scene.add(rearWash);

    // Video projection setup
    // Reuse the ScreenX player across development effect replays. The stream
    // disposer releases its source and listeners on each teardown.
    const video = takeTheatreTrailer(trailerSrc) ?? (panoramic ? videoElRef.current : null) ?? document.createElement("video");
    let allowAudio = false;
    try {
      allowAudio = window.sessionStorage.getItem("cineverse:allowHallAudio") === "1";
    } catch {
      // Ignore storage errors
    }
    video.muted = !allowAudio;
    video.volume = 0.75;
    video.loop = true;
    video.playsInline = true;
    video.crossOrigin = "anonymous";
    videoElRef.current = video;

    let imaxPlayPending = false;
    let imaxPlaybackEnded = false;
    let imaxStartAttempted = false;
    const requestImaxPlay = (allowMutedRetry: boolean) => {
      if (imaxPlayPending || imaxPlaybackEnded || !video.paused) return;
      imaxStartAttempted = true;
      imaxPlayPending = true;
      void video.play().catch((error: unknown) => {
        if (!allowMutedRetry || imaxPlaybackEnded || video.muted ||
          !(error instanceof DOMException) || error.name !== "NotAllowedError") return;
        video.muted = true;
        return video.play().catch(() => {});
      }).finally(() => { imaxPlayPending = false; });
    };

    const unlockAudio = () => {
      try {
        window.sessionStorage.setItem("cineverse:allowHallAudio", "1");
      } catch {
        // Ignore storage errors
      }
      video.volume = 0.75;
      video.muted = false;
      if (imax) requestImaxPlay(false);
      else if (video.paused) void video.play().catch(() => {});
    };
    window.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
    window.addEventListener("keydown", unlockAudio, { once: true, passive: true });
    // Three.js marks this shared texture dirty from decoded-frame callbacks.
    const videoTex = new T.VideoTexture(video);
    videoTex.colorSpace = T.SRGBColorSpace;
    videoTex.flipY = false;
    videoTex.minFilter = T.LinearFilter;
    videoTex.magFilter = T.LinearFilter;

    const projection = panoramic ? screenXProjection(videoTex) : null;
    let finishes: ReturnType<typeof finishScreenX> | undefined;
    const eyes = new Map<string, T.Vector3>();
    const videoMat = projection?.material ?? new T.MeshBasicMaterial({
      map: videoTex,
      // IMAX previously received ACES in OutputPass. Direct rendering applies it here.
      toneMapped: imax,
      side: T.DoubleSide,
    });

    let disposed = false;
    const origScreenMats = new Map<T.Mesh, T.Material | T.Material[]>();
    let releaseCover: (() => void) | undefined;
    let projectionCenter: T.Vector3 | undefined;
    let frontScreen: T.Mesh | undefined;
    let youtubeScreen: NonNullable<ReturnType<typeof import("./youtubeScreen").createYouTubeScreen>> | undefined;
    const youtubeFront = youtubeId
      ? new T.MeshBasicMaterial({ color: "#080808", toneMapped: false, side: T.DoubleSide })
      : null;
    const youtubeSide = youtubeId && panoramic
      ? new T.MeshStandardMaterial({ color: "#242426", roughness: 1, metalness: 0, side: T.DoubleSide })
      : null;
    const youtubeModule = youtubeId
      ? import("./youtubeScreen").catch(() => null)
      : null;

    const syncScreenMats = () => {
      if (youtubeId) return;
      const hasFrame =
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && !video.paused;
      // Keep the last decoded IMAX frame during a native buffering stall.
      if (imax && !hasFrame) return;
      origScreenMats.forEach((origMat, mesh) => {
        mesh.material = hasFrame ? videoMat : origMat;
      });
    };
    const restoreIdleScreens = () => {
      if (youtubeId && !disposed) return;
      origScreenMats.forEach((origMat, mesh) => {
        mesh.material = origMat;
      });
    };
    video.addEventListener("playing", syncScreenMats);
    video.addEventListener("loadeddata", syncScreenMats);
    if (!imax) {
      video.addEventListener("pause", restoreIdleScreens);
      video.addEventListener("ended", restoreIdleScreens);
    }
    video.addEventListener("error", restoreIdleScreens);


    let stream: VideoStream | null = null;
    if (trailerSrc) {
      const nativeImax = imax && /\.mp4(?:\?|$)/i.test(trailerSrc);
      stream = attachVideoStream(
        video,
        trailerSrc,
        () => {
          if (imax) {
            if (!imaxStartAttempted) requestImaxPlay(true);
          } else {
            video.play().catch(() => {
              video.muted = true;
              void video.play().catch(() => {});
            });
          }
          syncScreenMats();
        },
        () => {},
        { maxHeight: imax ? undefined : isMobile ? 480 : 1080, preferHighQuality: imax || !isMobile }
      );
      if (nativeImax && video.hasAttribute("src")) requestImaxPlay(true);
    }

    // Load cinema_full_hall.glb
    const modelLoad = new AbortController();
    const seatLods = optimizeHall ? createSeatLodBatches(imax) : null;
    const parsedSeats: HallSeat[] = [];
    const seatsById = new Map<string, HallSeat>();
    const seatMeshesById = new Map<string, T.Mesh[]>();
    const seatBoxesById = new Map<string, T.Box3>();
    const importedLights: Array<{ light: T.Light; baseIntensity: number }> = [];
    const screenBox = new T.Box3();
    let hasScreenBox = false;
    let hitboxMesh: T.InstancedMesh | null = null;
    
    const seatHoverLight = new T.PointLight("#ffd68a", 0, 2.6, 1.6);
    scene.add(seatHoverLight);
    const fabric = new WeakMap<T.Mesh, {batch: T.InstancedMesh; index: number}>();
    const colors = {
      default: new T.Color(1,1,1), hover: new T.Color(2,1.7,1.2),
      selected: new T.Color(3,1.4,0.6), booked: new T.Color(0.25,0.25,0.25),
    };

    let hoveredSeatId: string | null = null;
    let lastImaxDrag = -Infinity;

    const isFabricMesh = (mesh: T.Mesh): boolean => {
      const m = mesh.material as T.MeshStandardMaterial | undefined;
      const mn = (m?.name ?? "").toLowerCase();
      const on = mesh.name.toLowerCase();
      return (
        mn.includes("fabric") ||
        mn.includes("seat") ||
        mn.includes("cushion") ||
        mn.includes("velvet") ||
        mn.includes("upholstery") ||
        mn.includes("blue") ||
        mn.includes("navy") ||
        on.includes("cushion") ||
        on.includes("fabric") ||
        (!mn.includes("plastic") &&
          !mn.includes("metal") &&
          !mn.includes("steel") &&
          !mn.includes("frame") &&
          !mn.includes("arm") &&
          !mn.includes("leg") &&
          !mn.includes("cup"))
      );
    };

    type SeatVisual = keyof typeof colors;
    const seatVisuals = new Map<string, SeatVisual>();
    const applySeatMaterial = (seatId: string, state: SeatVisual) => {
      if (optimizeHall) {
        if (seatVisuals.get(seatId) === state) return;
        seatVisuals.set(seatId, state);
      }
      const meshes = seatMeshesById.get(seatId);
      if (!meshes) return;
      for (const m of meshes) {
        const part = fabric.get(m);
        if (!part) continue;
        part.batch.setColorAt(part.index, colors[state]);
        part.batch.instanceColor!.needsUpdate = true;

      }
    };

    const refreshSeatVisuals = (selIds: string[]) => {
      const selSet = new Set(selIds);
      for (const seat of parsedSeats) {
        if (seat.booked) {
          applySeatMaterial(seat.id, "booked");
        } else if (selSet.has(seat.id)) {
          applySeatMaterial(seat.id, "selected");
        } else if (hoveredSeatId === seat.id) {
          applySeatMaterial(seat.id, "hover");
        } else {
          applySeatMaterial(seat.id, "default");
        }

      }
    };

    // GLTFLoader strips dots from object names. Match the raw node name in userData first.
    const isChairNodeName = (name: string) =>
      /^(?:seat_[A-P]\d{2}|(?:seat|recliner)(?:\.\d+)?)$/i.test(name.trim());

    const hallKey = panoramic ? "screenx" : imax ? "imax" : "grand";
    const modelPromise = loadHallModel(hallKey, modelLoad.signal);
    const lodPromise = hallKey === "grand"
      ? Promise.resolve(null)
      : loadSeatLod(hallKey, modelLoad.signal).catch(() => null);

    void Promise.all([modelPromise, lodPromise]).then(([gltf, lodTable]) => {
        if (disposed) return disposeModel(gltf.scene);
        entryProgress = 0;
        const root = gltf.scene;
        root.updateMatrixWorld(true);

        const rawChairs: Array<{
          node: T.Object3D;
          isRecliner: boolean;
          meshes: T.Mesh[];
          box: T.Box3;
          center: T.Vector3;
          size: T.Vector3;
        }> = [];
        const visitedChairs = new Set<T.Object3D>();

        root.traverse((obj) => {
          if (obj instanceof T.Light) {
            // Normalize 9240-11957 KHR_lights_punctual intensities to 0.028x for balanced Pre-show
            const base = obj.intensity * (panoramic ? 0.028 : imax ? 0.013 : 0.022);
            obj.intensity = base;
            importedLights.push({ light: obj, baseIntensity: base });
            return;
          }

          if (isChairNodeName(obj.userData.name ?? obj.name) && !visitedChairs.has(obj)) {
            visitedChairs.add(obj);
            const meshes: T.Mesh[] = [];
            obj.traverse((child) => {
              if (child instanceof T.Mesh) {
                meshes.push(child);
              }
            });
            if (meshes.length > 0) {
              const box = new T.Box3().setFromObject(obj);
              const center = new T.Vector3();
              const size = new T.Vector3();
              box.getCenter(center);
              box.getSize(size);
              rawChairs.push({
                node: obj,
                isRecliner: /^recliner/i.test(obj.name.trim()),
                meshes,
                box,
                center,
                size,
              });
            }
          }

          if (!(obj instanceof T.Mesh)) return;
          const nameLower = obj.name.toLowerCase();
          const mat = obj.material as T.MeshStandardMaterial;
          const matName = (mat?.name ?? "").toLowerCase();

          // Keep vertical blue LED strips razor-sharp with saturated blue & controlled emissive
          if (panoramic && (nameLower.startsWith("blue") || matName.includes("blue_led"))) {
            if (mat && "emissive" in mat) {
              mat.emissive.set("#0a4bff");
              mat.emissiveIntensity = youtubeId ? 0.32 : 0.85;
            }
          }

          const front = nameLower === (panoramic ? "screen_front" : imax ? "imax_screen" : "infinityvision_screen");
          if (front || (panoramic && nameLower.startsWith("screen_side"))) {
            origScreenMats.set(obj, obj.material);
            const youtubeMaterial = front ? youtubeFront : youtubeSide;
            if (youtubeMaterial) obj.material = youtubeMaterial;
            if (front) {
              frontScreen = obj;
              screenBox.setFromObject(obj);
              if (!panoramic) {
                const surface = measureScreen(obj);
                projectionCenter = surface.center;
                if (trailerSrc) releaseCover = bindScreenCover(videoTex, surface.aspect, imax
                  ? () => !disposed && !dragging && !povTransition.active && performance.now() - lastImaxDrag > 200
                  : undefined);
              }
              hasScreenBox = true;
            }
          }

        });

        // Sort standard seats into real physical rows (by Z) and columns (by X)
        const standardChairs = rawChairs.filter((c) => !c.isRecliner);
        const reclinerChairs = rawChairs
          .filter((c) => c.isRecliner)
          .sort((a, b) => a.center.x - b.center.x);

        // Determine row direction: front of auditorium has larger Z or smaller Z relative to screen
        const screenZ = hasScreenBox ? screenBox.getCenter(new T.Vector3()).z : 12;
        standardChairs.sort((a, b) => {
          const distA = Math.abs(a.center.z - screenZ);
          const distB = Math.abs(b.center.z - screenZ);
          return distA - distB;
        });

        const rows: Array<typeof standardChairs> = [];
        for (const chair of standardChairs) {
          const lastRow = rows[rows.length - 1];
          if (
            !lastRow ||
            Math.abs(chair.center.z - lastRow[0].center.z) > 0.65
          ) {
            rows.push([chair]);
          } else {
            lastRow.push(chair);
          }
        }

        const inventory = getScreeningSeatInventory(screeningId, hall.id);
        const unavailable = new Set(inventory.bookedSeatIds.map(id => id.replace(/^SEAT_\w+_([A-Z])_0(\d\d)$/, "$1$2")));
        if (reclinerChairs.length) rows.push(reclinerChairs);
        rows.forEach((chairs, r) => {
          chairs.sort((a,b) => a.center.x - b.center.x);
          chairs.forEach((chair, i) => {
            const vip = chair.isRecliner;
            const row = vip ? "VIP" : String.fromCharCode(65 + r);
            const id = panoramic ? row + "-" + String(i + 1).padStart(2, "0") : chair.node.userData.name.slice(5);
            const champagne = chair.meshes.some(m => (m.material as T.Material).name === "Fabric_Champagne");
            const [category, extra]: [string, number] = panoramic
              ? vip ? ["Luxury",100] : r < 5 ? ["Classic",0] : ["Prime",50]
              : imax ? r < 5 ? ["Classic",0] : r < 12 ? ["Prime",150] : ["Executive",330]
              : champagne ? ["Premium",500] : r < 4 ? ["Classic",0] : ["Prime",150];
            parsedSeats.push({
              id, row, col: i + 1, category, price: basePrice + extra,
              x: chair.center.x, y: chair.box.min.y + 1.16, z: chair.center.z,
              booked: unavailable.has(id),
            });
            if (panoramic) {
              // Blender chair origins are on the local risers. Offset the
              // eyes forward of the headrest in the chair's own frame.
              const origin = chair.node.getWorldPosition(new T.Vector3());
              const forward = new T.Vector3(0, 0, -1).transformDirection(chair.node.matrixWorld);
              eyes.set(id, origin.addScaledVector(forward, .06).setY(origin.y + 1.19));
            }
            seatMeshesById.set(id, chair.meshes);
            seatBoxesById.set(id, chair.box);
          });
        });

        // Batch matching GLB primitives without replacing their PBR materials.
        const groups = new Map<string, T.Mesh[]>();
        const batchedSeatMeshes = new Set<T.Mesh>();
        const batchLods = new Map<string, Array<Uint32Array | undefined>>();
        const meshPosition = new T.Vector3();
        for (const chair of rawChairs) for (const mesh of chair.meshes) {
          if (optimizeHall && batchedSeatMeshes.has(mesh)) continue;
          if (optimizeHall) batchedSeatMeshes.add(mesh);
          let key = mesh.geometry.uuid + (mesh.material as T.Material).uuid;
          if (lodTable) {
            const reference = gltf.parser.associations.get(mesh);
            const levels = lodTable.get(reference?.meshes + ":" + (reference?.primitives ?? 0));
            if (levels) {
              meshPosition.setFromMatrixPosition(mesh.matrixWorld);
              const cellX = Math.floor(meshPosition.x / 4);
              const cellZ = Math.floor(meshPosition.z / 4);
              key += ":" + cellX + ":" + cellZ;
              batchLods.set(key, levels);
            }
          }
          const list = groups.get(key) ?? [];
          list.push(mesh);
          groups.set(key, list);
        }
        for (const [key, meshes] of groups) {
          const first = meshes[0];
          const batch = new T.InstancedMesh(first.geometry, first.material, meshes.length);
          meshes.forEach((mesh, index) => {
            batch.setMatrixAt(index, mesh.matrixWorld);
            mesh.visible = false;
            if (isFabricMesh(mesh)) {
              fabric.set(mesh, { batch, index });
              if (optimizeHall) batch.setColorAt(index, colors.default);
            }
          });
          if (optimizeHall) {
            batch.instanceMatrix.needsUpdate = true;
            batch.computeBoundingSphere();
            if (batch.instanceColor) batch.instanceColor.setUsage(T.DynamicDrawUsage);
          }
          const levels = batchLods.get(key);
          if (levels) seatLods?.register(batch, levels);
          scene.add(batch);
        }

        const hitGeo = new T.BoxGeometry(1, 1, 1);
        const hitMat = new T.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
          colorWrite: false,
          side: T.DoubleSide,
        });
        for (const seat of parsedSeats) seatsById.set(seat.id, seat);
        hitboxMesh = new T.InstancedMesh(hitGeo, hitMat, parsedSeats.length);
        hitboxMesh.name = hall.slug + "_seat_hitboxes";
        hitboxMesh.visible = false;
        hitboxMesh.frustumCulled = false;
        const dummy = new T.Object3D();
        parsedSeats.forEach((seat, i) => {
          const box = seatBoxesById.get(seat.id);
          if (!box) return;
          const size = new T.Vector3();
          const center = new T.Vector3();
          box.getSize(size);
          box.getCenter(center);
          dummy.position.copy(center);
          dummy.scale.set(
            Math.max(0.45, size.x),
            Math.max(0.75, size.y),
            Math.max(0.45, size.z)
          );
          dummy.updateMatrix();
          hitboxMesh!.setMatrixAt(i, dummy.matrix);

        });
        hitboxMesh.instanceMatrix.needsUpdate = true;
        hitboxMesh.computeBoundingBox();
        hitboxMesh.computeBoundingSphere();
        hitboxMesh.updateMatrixWorld(true);
        scene.add(hitboxMesh);

        // Soft warm hover light instead of golden wireframe bounding box

        if (projection) {
          if (!youtubeId) projection.fit(screenBox, origScreenMats.keys());
          finishes = finishScreenX(root, rawChairs.map(chair => chair.node), videoTex);
        }
        syncScreenMats();
        if (optimizeHall) {
          for (const mesh of origScreenMats.keys()) batchedSeatMeshes.add(mesh);
          for (const batch of batchStaticHallMeshes(root, batchedSeatMeshes)) scene.add(batch);
          for (const mesh of batchedSeatMeshes) {
            if (!origScreenMats.has(mesh) && mesh.children.length === 0) mesh.removeFromParent();
          }
        }
        scene.add(root);
        if (optimizeHall) {
          // Geometry and light transforms are static after the model is attached.
          scene.updateMatrixWorld(true);
          scene.matrixWorldAutoUpdate = false;
          renderer.shadowMap.autoUpdate = false;
          renderer.shadowMap.needsUpdate = true;
        }
        // Position camera on the stage right in front of the screen facing ALL seating rows front-to-back
        if (parsedSeats.length > 0 && hasScreenBox) {
          const sCenter = screenBox.getCenter(new T.Vector3());
          let minZDist = Infinity;
          let frontZ = parsedSeats[0].z;
          let maxZDist = -Infinity;
          let rearZ = parsedSeats[0].z;
          let minY = Infinity;
          let maxY = -Infinity;
          for (const s of parsedSeats) {
            const d = Math.abs(s.z - sCenter.z);
            if (d < minZDist) {
              minZDist = d;
              frontZ = s.z;
            }
            if (d > maxZDist) {
              maxZDist = d;
              rearZ = s.z;
            }
            if (s.y < minY) minY = s.y;
            if (s.y > maxY) maxY = s.y;
          }
          const dirToSeats = rearZ >= sCenter.z ? 1 : -1;
          const distToFrontRow = Math.abs(frontZ - sCenter.z);
          const stageZ =
            sCenter.z + dirToSeats * Math.min(2.6, Math.max(1.2, distToFrontRow * 0.45));
          defaultPos.set(sCenter.x, minY + 3.2, stageZ);
          focus.set(sCenter.x, (minY + maxY) * 0.5, (frontZ + rearZ) * 0.5);
          savedExplorePos.copy(defaultPos);
          camera.position.set(sCenter.x, minY + 2.0, sCenter.z + dirToSeats * 1.1);
          camera.lookAt(focus);
          entryProgress = 0;
        }
        if (youtubeId && youtubeModule) {
          const screen = frontScreen;
          const unavailable = () => {
            if (!disposed && !navigationStarted.current) setYoutubeUnavailable(true);
          };
          void youtubeModule.then(module => {
            if (disposed || navigationStarted.current) return;
            if (!module || !screen) {
              unavailable();
              return;
            }
            youtubeScreen = module.createYouTubeScreen(
              container, screen, focus, youtubeId, movie?.title ?? hall.name, allowAudio, unavailable
            ) ?? undefined;
            if (!youtubeScreen) unavailable();
          }).catch(unavailable);
        }
        refreshSeatVisuals(selectedIdsRef.current);
        setSeats(parsedSeats);
        setSelectedIds(ids => ids.filter(id => parsedSeats.some(s => s.id === id && !s.booked)));
        setLoading(false);
      }).catch(() => {
        if (!disposed) {
          setLoading(false);
          setWebglError("Unable to load 3D hall.");
        }
      });

    // Camera input is local to this renderer and sampled by its render loop.
    let dragging = false;
    let pointerDown = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    let inPovRef = false;
    const savedExploreQuat = new T.Quaternion();
    const overviewLook = new HeadMovement(OVERVIEW_LOOK);
    const seatedLook = new HeadMovement(SEATED_LOOK);
    const euler = new T.Euler(0, 0, 0, "YXZ");
    const lookMatrix = new T.Matrix4();
    const seatEye = new T.Vector3();
    const screenTarget = new T.Vector3();
    const screenFacing = new T.Quaternion();
    let lastMoveTime = 0;
    let releaseYaw = 0;
    let releasePitch = 0;
    const activeLook = () => inPovRef ? seatedLook : overviewLook;
    const captureOverview = () => {
      if (entryProgress < 1) overviewLook.reset(camera.quaternion);
      entryProgress = 1;
    };
    const raycaster = new T.Raycaster();
    const pointer = new T.Vector2();
    const hits: T.Intersection[] = [];
    const hoverCenter = new T.Vector3();
    let hoverFrame = 0;
    let hoverPending = false;
    let hoverX = 0;
    let hoverY = 0;
    const povTransition = {
      targetPos: new T.Vector3(),
      targetPitch: 0,
      targetYaw: 0,
      active: false,
    };

    const startCameraTransition = (position: T.Vector3, rotation: T.Quaternion) => {
      euler.setFromQuaternion(rotation);
      povTransition.targetPos.copy(position);
      povTransition.targetPitch = euler.x;
      povTransition.targetYaw = euler.y;
      povTransition.active = true;
    };

    const pickSeatAt = (clientX: number, clientY: number): HallSeat | null => {
      if (!hitboxMesh) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      camera.updateMatrixWorld();
      raycaster.setFromCamera(pointer, camera);
      hits.length = 0;
      raycaster.intersectObject(hitboxMesh, false, hits);
      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        return parsedSeats[hits[0].instanceId] ?? null;
      }
      return null;
    };

    const clearHover = () => {
      cancelAnimationFrame(hoverFrame);
      hoverFrame = 0;
      hoverPending = false;
      if (optimizeHall && !hoveredSeatId) return;
      if (hoveredSeatId) {
        const prevId = hoveredSeatId;
        hoveredSeatId = null;
        const isSel = selectedIdsRef.current.includes(prevId);
        const seatObj = seatsById.get(prevId);
        if (seatObj?.booked) applySeatMaterial(prevId, "booked");
        else if (isSel) applySeatMaterial(prevId, "selected");
        else applySeatMaterial(prevId, "default");
      }
      seatHoverLight.intensity = 0;
      renderer.domElement.style.cursor = dragging ? "grabbing" : "grab";
      setHoveredSeat(null);
    };

    const onDown = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || povTransition.active) return;
      renderer.domElement.setPointerCapture(e.pointerId);
      pointerDown = true;
      dragging = false;
      downX = lastX = e.clientX;
      downY = lastY = e.clientY;
      lastMoveTime = e.timeStamp;
      releaseYaw = releasePitch = 0;
      activeLook().stopAtCurrent();
    };

    const onMove = (e: PointerEvent) => {
      if (!e.isPrimary || povTransition.active) return;
      if (pointerDown) {
        const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
        if (!dragging && moved > 4) {
          dragging = true;
          clearHover();
        }
        if (dragging) {
          if (imax) lastImaxDrag = performance.now();
          const isTouch = e.pointerType === "touch";
          const degreesPerPixel = inPovRef
            ? (isTouch ? 0.16 : 0.12)
            : (isTouch ? 0.10 : 0.08);
          const sensitivity = T.MathUtils.degToRad(degreesPerPixel);
          const yaw = (e.clientX - lastX) * sensitivity;
          const pitch = (e.clientY - lastY) * sensitivity;
          const elapsed = Math.max(8, e.timeStamp - lastMoveTime);
          lastX = e.clientX;
          lastY = e.clientY;
          lastMoveTime = e.timeStamp;
          if (inPovRef) {
            const coast = T.MathUtils.degToRad(2);
            releaseYaw = T.MathUtils.clamp(yaw * 28 / elapsed, -coast, coast);
            releasePitch = T.MathUtils.clamp(pitch * 28 / elapsed, -coast, coast);
            seatedLook.add(yaw, pitch);
          } else if (entryProgress === 1) {
            overviewLook.add(yaw, pitch);
          }
          renderer.domElement.style.cursor = "grabbing";
          return;
        }
      }

      // Hover detection only when not dragging and not in Seat POV
      if (inPovRef) {
        renderer.domElement.style.cursor = "grab";
        return;
      }
      if (e.pointerType === "touch") return;
      if (optimizeHall) {
        hoverX = e.clientX;
        hoverY = e.clientY;
        hoverPending = true;
        return;
      }
      cancelAnimationFrame(hoverFrame);
      hoverFrame = requestAnimationFrame(() => {
        hoverFrame = 0;
        if (!disposed && !dragging && !inPovRef && !povTransition.active) {
          updateHover(e.clientX, e.clientY);
        }
      });
    };

    const updateHover = (clientX: number, clientY: number) => {
      const seat = pickSeatAt(clientX, clientY);
      if (!seat) {
        clearHover();
        return;
      }
      if (hoveredSeatId !== seat.id) {
        setHoveredSeat(seat);
        if (hoveredSeatId) {
          const prevId = hoveredSeatId;
          const prevSeat = seatsById.get(prevId);
          if (prevSeat?.booked) applySeatMaterial(prevId, "booked");
          else if (selectedIdsRef.current.includes(prevId)) applySeatMaterial(prevId, "selected");
          else applySeatMaterial(prevId, "default");
        }
        hoveredSeatId = seat.id;
        if (!seat.booked && !selectedIdsRef.current.includes(seat.id)) {
          applySeatMaterial(seat.id, "hover");
        }
        const box = seatBoxesById.get(seat.id);
        if (box && !seat.booked) {
          box.getCenter(hoverCenter);
          seatHoverLight.position.set(hoverCenter.x, box.max.y + 0.55, hoverCenter.z);
          if (optimizeHall) seatHoverLight.updateMatrixWorld();
          seatHoverLight.intensity = 3.2;
        } else {
          seatHoverLight.intensity = 0;
        }
      }
      renderer.domElement.style.cursor = seat.booked ? "not-allowed" : "pointer";
      hoverPosition.current.x = clientX;
      hoverPosition.current.y = clientY;
      positionTooltip();
    };

    const onUp = (e: PointerEvent) => {
      if (!pointerDown || !e.isPrimary) return;
      pointerDown = false;
      const wasClick = !dragging && Math.hypot(e.clientX - downX, e.clientY - downY) <= 6;
      if (inPovRef && dragging && e.timeStamp - lastMoveTime < 65) {
        seatedLook.add(releaseYaw, releasePitch);
      }
      dragging = false;
      renderer.domElement.style.cursor = "grab";
      if (wasClick && !inPovRef) {
        const found = pickSeatAt(e.clientX, e.clientY);
        if (found) {
          setActiveSeat(found);
          apiRef.current?.enterPov(found);
        }
      }
    };

    const overviewFov = camera.fov;
    const seatedFov = 68;

    renderer.domElement.style.cursor = "grab";
    const cancel = () => { pointerDown = dragging = false; clearHover(); };
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.addEventListener("pointercancel", cancel);
    renderer.domElement.addEventListener("lostpointercapture", cancel);
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerleave", clearHover);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerup", onUp);

    apiRef.current = {
      pauseTrailer: () => {
        youtubeScreen?.pause();
        if (!imax) {
          stream?.suspend();
          video.pause();
          return;
        }
        imaxPlaybackEnded = true;
        if (stream) stream.suspend();
        else video.pause();
      },
      syncMaterials: (ids) => {
        refreshSeatVisuals(ids);
      },
      enterPov: (seat) => {
        if (inPovRef || povTransition.active) return;
        captureOverview();
        cancel();
        overviewLook.stopAtCurrent();
        savedExplorePos.copy(camera.position);
        savedExploreQuat.copy(camera.quaternion);
        const eye = eyes.get(seat.id);
        if (eye) seatEye.copy(eye);
        else seatEye.set(seat.x, seat.y + 0.16, seat.z);

        if (projectionCenter) screenTarget.copy(projectionCenter);
        else if (hasScreenBox) screenBox.getCenter(screenTarget);
        else screenTarget.set(0, 4.2, 12);
        if (projectionCenter) {
          // An even row straddles the centreline. For its central pair,
          // look straight down the hall rather than adding opposing yaw.
          const row = parsedSeats.filter(other => other.row === seat.row);
          const index = row.findIndex(other => other.id === seat.id);
          if (index === Math.floor((row.length - 1) / 2) || index === Math.floor(row.length / 2)) {
            screenTarget.x = seatEye.x;
          }
        }
        lookMatrix.lookAt(seatEye, screenTarget, camera.up);
        screenFacing.setFromRotationMatrix(lookMatrix);
        seatedLook.reset(screenFacing);
        startCameraTransition(seatEye, screenFacing);
        inPovRef = true;
        setInPov(true);
      },
      exitPov: () => {
        if (!inPovRef) return;
        cancel();
        inPovRef = false;
        startCameraTransition(savedExplorePos, savedExploreQuat);
        setInPov(false);
      },
    };

    let viewportWidth = container.clientWidth;
    let viewportHeight = container.clientHeight;
    const onResize = () => {
      if (!container || container.hidden) return;
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height || (width === viewportWidth && height === viewportHeight)) return;
      viewportWidth = width;
      viewportHeight = height;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      composer?.setSize(width, height);
      youtubeScreen?.resize(width, height);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let raf = 0;
    let lastFrame = 0;
    let sampleStart = lastFrame;
    let frames = 0;
    let recoveryWindows = 0;
    const animate = (now: number) => {
      raf = 0;
      if (disposed || document.hidden) return;
      raf = requestAnimationFrame(animate);
      if (!parsedSeats.length || document.hidden || container.hidden) return;

      if (!sampleStart) sampleStart = now;
      const dt = Math.min(0.12, lastFrame ? (now - lastFrame) / 1000 : 1 / 60);
      lastFrame = now;
      frames++;
      if (now - sampleStart > 1800 && (!optimizeHall || (!dragging && !povTransition.active))) {
        const fps = 1000 * frames / (now - sampleStart);
        const current = renderer.getPixelRatio();
        recoveryWindows = fps > 55 ? recoveryWindows + 1 : 0;
        const step = optimizeHall ? 0.125 : 0.25;
        const pressureFps = optimizeHall ? 45 : 32;
        const adjustment = fps < pressureFps ? -step : recoveryWindows >= 3 ? step : 0;
        const next = T.MathUtils.clamp(current + adjustment, optimizeHall ? Math.min(0.75, maxDpr) : 0.75, maxDpr);
        if (current !== next) {
          recoveryWindows = 0;
          renderer.setPixelRatio(next);
          composer?.setPixelRatio(next);
        }
        frames = 0;
        sampleStart = now;
      }

      // Smooth Pre-show <-> Movie lighting transition
      const isMovie = lightingModeRef.current === "movie";
      ambient.intensity = T.MathUtils.lerp(ambient.intensity, isMovie ? 0.05 : 0.14, 0.06);
      hemi.intensity = T.MathUtils.lerp(hemi.intensity, isMovie ? 0.10 : 0.28, 0.06);
      rearWash.intensity = T.MathUtils.lerp(rearWash.intensity, isMovie ? 6.0 : 28.0, 0.06);
      importedLights.forEach(({ light, baseIntensity }) => {
        light.intensity = T.MathUtils.lerp(
          light.intensity,
          isMovie ? baseIntensity * 0.22 : baseIntensity,
          0.06
        );
      });

      if (povTransition.active) {
        camera.position.lerp(povTransition.targetPos, 1 - Math.exp(-6 * dt));
        euler.setFromQuaternion(camera.quaternion);
        const targetYaw = shortestYaw(euler.y, povTransition.targetYaw);
        const yaw = T.MathUtils.damp(euler.y, targetYaw, 8, dt);
        const pitch = T.MathUtils.damp(euler.x, povTransition.targetPitch, 8, dt);
        const arrived = camera.position.distanceToSquared(povTransition.targetPos) < 0.0004 &&
          Math.abs(yaw - targetYaw) < LOOK_EPSILON &&
          Math.abs(pitch - povTransition.targetPitch) < LOOK_EPSILON;
        if (arrived) {
          camera.position.copy(povTransition.targetPos);
          camera.quaternion.setFromEuler(euler.set(povTransition.targetPitch, targetYaw, 0));
          povTransition.active = false;
        } else {
          camera.quaternion.setFromEuler(euler.set(pitch, yaw, 0));
        }
      } else if (entryProgress < 1) {
        entryProgress = Math.min(1, entryProgress + dt / 1.4);
        camera.position.lerp(defaultPos, entryProgress === 1 ? 1 : 1 - Math.exp(-4 * dt));
        camera.lookAt(focus);
        if (entryProgress === 1) overviewLook.reset(camera.quaternion);
      } else {
        if (inPovRef) camera.position.copy(seatEye);
        activeLook().update(dt, camera.quaternion);
      }

      const targetFov = inPovRef ? seatedFov : overviewFov;
      if (camera.fov !== targetFov) {
        const nextFov = T.MathUtils.damp(camera.fov, targetFov, 10, dt);
        camera.fov = Math.abs(nextFov - targetFov) < 0.01 ? targetFov : nextFov;
        camera.updateProjectionMatrix();
      }
      if (hoverPending) {
        hoverPending = false;
        if (!dragging && !inPovRef && !povTransition.active) updateHover(hoverX, hoverY);
      }
      if (finishes) finishes.spill.value = video.paused || video.readyState < 2 ? 0 : 1;
      seatLods?.update(camera.position);
      if (composer) composer.render();
      else renderer.render(scene, camera);
      youtubeScreen?.render(camera);
    };
    const syncFrameLoop = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
        lastFrame = 0;
        sampleStart = 0;
        frames = 0;
        recoveryWindows = 0;
      } else if (!raf && !disposed) {
        raf = requestAnimationFrame(animate);
      }
    };
    document.addEventListener("visibilitychange", syncFrameLoop);
    syncFrameLoop();

    return () => {
      disposed = true;
      modelLoad.abort();
      document.removeEventListener("visibilitychange", syncFrameLoop);
      cancelAnimationFrame(hoverFrame);
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointercancel", cancel);
      renderer.domElement.removeEventListener("lostpointercapture", cancel);
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerleave", clearHover);
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerup", onUp);

      apiRef.current = null;
      youtubeScreen?.dispose();
      restoreIdleScreens();
      releaseCover?.();
      video.removeEventListener("playing", syncScreenMats);
      video.removeEventListener("loadeddata", syncScreenMats);
      video.removeEventListener("pause", restoreIdleScreens);
      video.removeEventListener("ended", restoreIdleScreens);
      video.removeEventListener("error", restoreIdleScreens);
      if (imax) imaxPlaybackEnded = true;
      if (!imax || !stream) video.pause();
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      video.muted = true;
      if (!panoramic) videoElRef.current = null;
      stream?.dispose();
      renderer.domElement.remove();
      const disposeGraphics = () => {
        seatLods?.dispose();
        disposeModel(scene);
        composer?.passes.forEach(pass => pass.dispose());
        youtubeFront?.dispose();
        youtubeSide?.dispose();
        videoTex.dispose();
        projection?.dispose();
        finishes?.dispose();
        videoMat.dispose();
        envRT.dispose();
        pmrem.dispose();
        composer?.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
      };
      if (navigationStarted.current && typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(disposeGraphics, { timeout: 300 });
      } else {
        disposeGraphics();
      }
    };
  }, [hall, movie, trailerSrc, youtubeId, basePrice, screeningId, panoramic, imax, optimizeHall, toggleSeat, positionTooltip]);

  const selectedSeats = seats.filter((s) => selectedIds.includes(s.id));
  const totalRupees = selectedSeats.reduce((sum, s) => sum + s.price, 0);

  const handleProceed = () => {
    if (navigationStarted.current || selectedSeats.length === 0 || holdSeconds <= 0) return;
    const grouped = new Map<string, { unitPricePaise: number; seatCodes: string[] }>();
    for (const s of selectedSeats) {
      const entry = grouped.get(s.category) ?? { unitPricePaise: s.price * 100, seatCodes: [] };
      entry.seatCodes.push(s.id);
      grouped.set(s.category, entry);
    }
    const lineItems: CheckoutLineItem[] = Array.from(grouped.entries()).map(
      ([category, info]) => ({
        category,
        count: info.seatCodes.length,
        unitPricePaise: info.unitPricePaise,
        totalPaise: info.unitPricePaise * info.seatCodes.length,
        seatCodes: info.seatCodes,
      })
    );

    try {
      createCheckoutSession({
        auditoriumId: hall.id,
        auditoriumName: hall.name,
        city: searchParams.get("city") || hall.city,
  
        movieSlug: movie?.slug ?? movieParam,
        movieTitle: movie?.title,
        posterSrc: movie?.poster ?? undefined,
        language: langParam || movie?.originalLanguage || "English",
        format: formatParam,
        screeningId,
        screeningDate,
        showtime,
        seatIds: selectedIds,
        seatCodes: selectedIds,
        lineItems,
        returnUrl: `${window.location.pathname}${window.location.search}`,
      });
    } catch {
      setCheckoutError("Unable to save your seat selection. Check browser storage and try again.");
      return;
    }
    navigationStarted.current = true;
    setOpeningCheckout(true);
    apiRef.current?.pauseTrailer();
    router.push("/booking/details");
  };

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#06070a] text-[#F4EEE4]">
      <div ref={mountRef} className="h-full w-full touch-none" />

      {loading && (
        <div role="status" className="pointer-events-none absolute inset-0 z-10 grid place-content-center text-center">
          <p className="mt-4 font-sans text-xs tracking-[0.2em] text-[#C6A36B] uppercase">
            Loading {hall.name}…
          </p>
        </div>
      )}

      {webglError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#080808] p-6 text-center">
          <p className="text-sm text-[#A39C94]">{webglError}</p>
        </div>
      )}

      {/* Minimal Shared Glassmorphism Navbar */}
      <AuditoriumNavbar
        backHref={`/movies/${encodeURIComponent(movie?.slug ?? movieParam)}/showtimes`}
        movieTitle={movie?.title ?? hall.name}
        auditoriumLabel={[hall.name, displayedFormat].filter(Boolean).join(" · ")}
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => {
          if (!document.fullscreenElement) {
            void document.documentElement.requestFullscreen().catch(() => {});
            setIsFullscreen(true);
          } else {
            void document.exitFullscreen().catch(() => {});
            setIsFullscreen(false);
          }
        }}
      />

      {youtubeUnavailable && youtubeId && (
        <a
          href={"https://www.youtube.com/watch?v=" + youtubeId}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute left-4 top-20 z-30 rounded-lg border border-[#C6A36B]/45 bg-[#080808]/90 px-3 py-2 text-xs text-[#F4EEE4]"
        >
          Watch trailer on YouTube
        </a>
      )}

      {/* Compact Hover Tooltip */}
      {hoveredSeat && !inPov && (
        <div
          className="pointer-events-none fixed z-30 rounded-lg border border-[#C6A36B]/50 bg-[#0D090B]/92 px-3 py-1.5 sm:backdrop-blur-md shadow-lg"
          ref={connectTooltip}
        >
          <p className="font-sans text-[12px] font-semibold text-[#F4EEE4]">
            Seat {hoveredSeat.id}{" "}
            <span className="font-normal text-[#C6A36B]">
              · {hoveredSeat.category}
            </span>
          </p>
          <p className="font-sans text-[11px] text-[#A39C94]">
            {hoveredSeat.booked
              ? "Unavailable"
              : `${selectedIds.includes(hoveredSeat.id) ? "Selected" : "Available"} · ₹${hoveredSeat.price}`}
          </p>
        </div>
      )}

      {/* Seat Inspection Card */}
      {activeSeat && (
        <SeatCard
          seat={activeSeat}
          isSelected={selectedIds.includes(activeSeat.id)}
          inPov={inPov}
          onClose={() => {
            if (inPov) apiRef.current?.exitPov();
            setActiveSeat(null);
          }}
          onTogglePov={() => {
            if (inPov) apiRef.current?.exitPov();
            else apiRef.current?.enterPov(activeSeat);
          }}
          onToggleSelect={() => {
            const removingLast =
              selectedIds.includes(activeSeat.id) &&
              selectedIds.length === 1;
            toggleSeat(activeSeat.id);
            if (removingLast && inPov) {
              apiRef.current?.exitPov();
              setActiveSeat(null);
            }
          }}
        />
      )}

      {checkoutError && <p role="alert" className="absolute inset-x-4 top-20 z-30 text-center text-sm text-[#F4EEE4]">{checkoutError}</p>}

      {/* Floating Glassmorphism Bottom Booking Dock */}
      <BookingDock
        selectedSeats={selectedSeats}
        holdSeconds={holdSeconds}
        totalRupees={totalRupees}
        onRemoveSeat={toggleSeat}
        onProceedIntent={() => prefetch("/booking/details")}
        openingCheckout={openingCheckout}
        onProceed={handleProceed}
      />
    </div>
  );
}
