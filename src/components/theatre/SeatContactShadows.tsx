import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { EnrichedSeat } from "@/data/bookingConfig";

export function SeatContactShadows({ seatsById }: { seatsById: Map<string, EnrichedSeat> }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const texture = useMemo(() => {
    const size = 32;
    const values = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const radius = Math.hypot(2 * (x + 0.5) / size - 1, 2 * (y + 0.5) / size - 1);
        values[(y * size + x) * 4 + 3] = Math.round(90 * Math.max(0, 1 - radius ** 2) ** 2);
      }
    }
    const map = new THREE.DataTexture(values, size, size);
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    return map;
  }, []);

  useLayoutEffect(() => {
    const current = mesh.current;
    if (!current) return;
    const shadow = new THREE.Object3D();
    shadow.rotation.x = -Math.PI / 2;
    [...seatsById.values()].forEach(({ position, row }, index) => {
      shadow.position.set(position[0], position[1] + 0.012, position[2]);
      shadow.scale.set(row === "R2" ? 1.25 : 1.04, row === "B2" ? 1.53 : 1.15, 1);
      shadow.updateMatrix();
      current.setMatrixAt(index, shadow.matrix);
    });
    current.instanceMatrix.needsUpdate = true;
    current.computeBoundingSphere();
  }, [seatsById]);

  useLayoutEffect(() => () => texture.dispose(), [texture]);

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, seatsById.size]} renderOrder={2}>
      <planeGeometry />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </instancedMesh>
  );
}
