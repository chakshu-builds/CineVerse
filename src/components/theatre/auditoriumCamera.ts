import { MathUtils, type Camera, type Vector3 } from "three";

// World-space meters from CineVerse_Web.glb. Positive Z faces the screen.
// The shell's inner faces are x ±13.025, z -28.8/+0.8, and y 12.025.
export const ORBIT_LIMITS = {
  minDistance: 1.25,
  maxDistance: 17,
  minAzimuthAngle: -1.02,
  maxAzimuthAngle: 1.02,
  minPolarAngle: 0.49,
  maxPolarAngle: 1.68,
};

export function constrainEye(eye: Vector3, floorClearance = 0.38) {
  // Keep room for the near plane at wide aspect ratios and clear the wall trims.
  eye.x = MathUtils.clamp(eye.x, -11.05, 11.05);
  eye.z = MathUtils.clamp(eye.z, -27.95, -1.05);

  // Conservative upper envelope of the curved carpet risers, then the balcony
  // lip and tier tops. Lead each edge so fast movement cannot cross a riser.
  const depth = -eye.z;
  const mainFloor = Math.min(3.48, Math.max(0.58, 0.52 + (depth - 4.35) * 0.18));
  const roomFloor = MathUtils.lerp(mainFloor, 7.04, MathUtils.smoothstep(depth, 23.8, 24.17));
  eye.y = MathUtils.clamp(eye.y, roomFloor + floorClearance, 10.8);
}

export function constrainOrbit(camera: Camera, target: Vector3) {
  target.x = MathUtils.clamp(target.x, -7.8, 7.8);
  target.y = MathUtils.clamp(target.y, 1.1, 7.6);
  target.z = MathUtils.clamp(target.z, -26.7, -6);
  // Free navigation stays above the seatbacks. The exported POVs use seated eye height.
  constrainEye(camera.position, 1.8);
  camera.lookAt(target);
}
