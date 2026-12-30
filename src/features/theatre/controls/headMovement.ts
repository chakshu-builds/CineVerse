import { Euler, MathUtils, type Quaternion } from "three";

export const SEATED_LOOK = { yaw: 85, down: -25, up: 35 };
export const OVERVIEW_LOOK = { yaw: 35, down: -18, up: 18 };
export const LOOK_EPSILON = MathUtils.degToRad(0.015);

export function shortestYaw(from: number, to: number) {
  return from + MathUtils.euclideanModulo(to - from + Math.PI, 2 * Math.PI) - Math.PI;
}

export class HeadMovement {
  private readonly orientation = new Euler(0, 0, 0, "YXZ");
  private readonly yawLimit: number;
  private readonly pitchDown: number;
  private readonly pitchUp: number;
  private baseYaw = 0;
  private basePitch = 0;
  private yaw = 0;
  private pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;

  constructor(limits: typeof SEATED_LOOK) {
    this.yawLimit = MathUtils.degToRad(limits.yaw);
    this.pitchDown = MathUtils.degToRad(limits.down);
    this.pitchUp = MathUtils.degToRad(limits.up);
  }

  reset(orientation: Quaternion) {
    this.orientation.setFromQuaternion(orientation);
    this.baseYaw = this.orientation.y;
    this.basePitch = this.orientation.x;
    this.yaw = this.pitch = this.targetYaw = this.targetPitch = 0;
  }

  add(yaw: number, pitch: number) {
    const maxPitch = MathUtils.degToRad(89);
    this.targetYaw = MathUtils.clamp(this.targetYaw + yaw, -this.yawLimit, this.yawLimit);
    this.targetPitch = MathUtils.clamp(
      this.targetPitch + pitch,
      Math.max(this.pitchDown, -maxPitch - this.basePitch),
      Math.min(this.pitchUp, maxPitch - this.basePitch)
    );
  }

  stopAtCurrent() {
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
  }

  update(dt: number, rotation: Quaternion) {
    if (this.yaw === this.targetYaw && this.pitch === this.targetPitch) return;

    this.yaw = this.approach(this.yaw, this.targetYaw, dt);
    this.pitch = this.approach(this.pitch, this.targetPitch, dt);
    rotation.setFromEuler(this.orientation.set(
      this.basePitch + this.pitch,
      this.baseYaw + this.yaw,
      0
    ));
  }

  private approach(current: number, target: number, dt: number) {
    const next = MathUtils.damp(current, target, 15, dt);
    return Math.abs(next - target) <= LOOK_EPSILON ? target : next;
  }
}
