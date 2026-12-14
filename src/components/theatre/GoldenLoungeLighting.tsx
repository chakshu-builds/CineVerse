"use client";

import { useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import fixtures from "./goldenLoungeLights.json";

const PRESETS = {
  booking: { ambient: 0.14, hemisphere: 0.32, environment: 0.52, screen: 20 },
  preview: { ambient: 0.05, hemisphere: 0.15, environment: 0.29, screen: 44 },
};
const SCREEN_WHITE = new THREE.Color("#f7e9db");
const SAMPLE_INTERVAL = 0.40;

export function GoldenLoungeLighting({
  mode, reducedMotion, videoRef, cameraMotionUntil,
}: {
  mode: keyof typeof PRESETS;
  reducedMotion: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  cameraMotionUntil: RefObject<number>;
}) {

  const ambient = useRef<THREE.AmbientLight>(null);
  const hemisphere = useRef<THREE.HemisphereLight>(null);
  const screen = useRef<THREE.PointLight>(null);
  const spots = useRef<Array<THREE.SpotLight | null>>([]);
  const targets = useMemo(() => fixtures.map(({ target }) => {
    const object = new THREE.Object3D();
    object.position.fromArray(target);
    return object;
  }), []);
  const transition = useRef({ mode, remaining: 0 });
  const sampler = useRef({
    source: null as HTMLVideoElement | null,
    context: null as CanvasRenderingContext2D | null,
    frame: -1,
    elapsed: 0,
    inaccessible: false,
    color: SCREEN_WHITE.clone(),
    brightness: 1,
  });

  useFrame(({ scene, invalidate }, delta) => {
    const pending = transition.current;
    if (pending.mode !== mode) {
      pending.mode = mode;
      pending.remaining = reducedMotion ? 0 : 1.1;
    }
    if (pending.remaining > 0) {
      pending.remaining -= delta;
      if (pending.remaining > 0) invalidate();
    }
    const preset = PRESETS[mode];
    const lightTransition = reducedMotion ? 1 : 1 - Math.exp(-Math.min(delta, 0.05) * 5);
    const ease = (from: number, to: number) => THREE.MathUtils.lerp(from, to, lightTransition);
    if (ambient.current) ambient.current.intensity = ease(ambient.current.intensity, preset.ambient);
    if (hemisphere.current) {
      hemisphere.current.intensity = ease(hemisphere.current.intensity, preset.hemisphere);
    }
    scene.environmentIntensity = ease(scene.environmentIntensity, preset.environment);
    fixtures.forEach((fixture, index) => {
      const light = spots.current[index];
      if (light) light.intensity = ease(light.intensity, fixture[mode]);
    });

    const sample = sampler.current;
    const video = videoRef.current;
    if (video !== sample.source) {
      sample.source = video;
      sample.context = null;
      sample.inaccessible = false;
      sample.frame = -1;
    }
    sample.elapsed += delta;
    if (!video || video.readyState < 2 || sample.inaccessible || mode === "booking") {
      sample.color.copy(SCREEN_WHITE);
      sample.brightness = 1;
    } else if (!video.paused && sample.elapsed >= SAMPLE_INTERVAL && video.currentTime !== sample.frame
      && performance.now() >= cameraMotionUntil.current) {
      // Preserve the last representative glow while orbiting. Video-to-canvas
      // readback can stall input and rendering even for this tiny sample.
      sample.elapsed = 0;
      sample.frame = video.currentTime;
      if (!sample.context) {
        const canvas = document.createElement("canvas");
        canvas.width = 12;
        canvas.height = 8;
        sample.context = canvas.getContext("2d", { willReadFrequently: true });
      }
      try {
        const context = sample.context;
        if (context) {
          context.drawImage(video, 0, 0, 12, 8);
          const { data } = context.getImageData(0, 0, 12, 8);
          let red = 0;
          let green = 0;
          let blue = 0;
          for (let index = 0; index < data.length; index += 4) {
            red += data[index];
            green += data[index + 1];
            blue += data[index + 2];
          }
          const scale = 1 / (12 * 8 * 255);
          const luminance = (red * 0.2126 + green * 0.7152 + blue * 0.0722) * scale;
          const peak = Math.max(red, green, blue, 1);
          sample.color.setRGB(red / peak, green / peak, blue / peak, THREE.SRGBColorSpace)
            .lerp(SCREEN_WHITE, 0.68);
          sample.brightness = THREE.MathUtils.clamp(0.58 + luminance, 0.65, 1.28);
        }
      } catch {
        sample.inaccessible = true;
        sample.context = null;
      }
    }
    if (screen.current) {
      screen.current.color.lerp(sample.color, 1 - Math.exp(-Math.min(delta, 0.05) * 2.8));
      screen.current.intensity = ease(screen.current.intensity, preset.screen * sample.brightness);
    }
  });

  return (
    <>
      <ambientLight ref={ambient} intensity={PRESETS.booking.ambient} color="#6c4c43" />
      <hemisphereLight
        ref={hemisphere}
        args={["#f5d7b0", "#392334", PRESETS.booking.hemisphere]}
      />
      {fixtures.map((fixture, index) => (
        <group key={fixture.name}>
          <primitive object={targets[index]} />
          <spotLight
            ref={(light) => { spots.current[index] = light; }}
            target={targets[index]}
            position={fixture.position as [number, number, number]}
            color={fixture.color}
            intensity={fixture.booking}
            angle={fixture.angle}
            distance={fixture.range}
            penumbra={0.8}
            decay={2}
          />
        </group>
      ))}
      <pointLight
        ref={screen}
        position={[0, 5.2, -3.5]}
        color={SCREEN_WHITE}
        intensity={PRESETS.booking.screen}
        distance={24}
        decay={2}
      />
    </>
  );
}
