import * as THREE from "three";
import { acceleratedRaycast, MeshBVH } from "three-mesh-bvh";

type SeatPart = { mesh: THREE.Mesh; origMaterial: THREE.Material | THREE.Material[] };
const noRaycast = () => {};

function getSpatialZone(matrix: THREE.Matrix4): number {
  const z = matrix.elements[14];
  return Math.min(3, Math.max(0, Math.floor((z + 28) / 7)));
}

/** Batch identical seat primitives per spatial Z-zone so frustum culling stays effective while cutting draw calls. */
export function createSeatInstances(scene: THREE.Object3D, seats: Map<string, SeatPart[]>) {
  scene.updateMatrixWorld(true);
  const inverseRoot = scene.matrixWorld.clone().invert();
  const parts: Array<{ seatId: string; mesh: THREE.Mesh; matrix: THREE.Matrix4; zone: number }> = [];
  for (const [seatId, entries] of seats) {
    for (const { mesh } of entries) {
      const matrix = new THREE.Matrix4().multiplyMatrices(inverseRoot, mesh.matrixWorld);
      parts.push({ seatId, mesh, matrix, zone: getSpatialZone(matrix) });
      mesh.visible = false;
      mesh.raycast = noRaycast;
      // The GLTF cache owns the geometry and its reusable acceleration structure.
      if (!mesh.geometry.boundsTree) {
        mesh.geometry.boundsTree = new MeshBVH(
          mesh.geometry,
          { indirect: true } as ConstructorParameters<typeof MeshBVH>[1]
        );
      }
    }
  }

  const batches = new Map<string, THREE.InstancedMesh>();
  const capacities = new Map<string, number>();
  for (const part of parts) {
    const capKey = `${part.mesh.geometry.uuid}:${part.zone}`;
    capacities.set(capKey, (capacities.get(capKey) ?? 0) + 1);
  }

  const proxy = new THREE.Mesh();
  proxy.raycast = acceleratedRaycast;
  const localMatrix = new THREE.Matrix4();
  const hits: THREE.Intersection[] = [];
  const sphere = new THREE.Sphere();

  function update() {
    for (const batch of batches.values()) {
      batch.count = 0;
      batch.userData.seatIds = [];
    }
    for (const { seatId, mesh, matrix, zone } of parts) {
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const key = `${mesh.geometry.uuid}:${zone}:${materials.map((m) => m.uuid).join(":")}`;
      let batch = batches.get(key);
      if (!batch) {
        const capKey = `${mesh.geometry.uuid}:${zone}`;
        batch = new THREE.InstancedMesh(mesh.geometry, mesh.material, capacities.get(capKey)!);
        batch.count = 0;
        batch.name = `SeatBatch-${batches.size}`;
        batch.userData.seatIds = [];
        batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        batch.castShadow = mesh.castShadow;
        batch.receiveShadow = mesh.receiveShadow;
        batch.raycast = function (raycaster, intersections) {
          if (!this.count) return;
          if (!this.boundingSphere) this.computeBoundingSphere();
          sphere.copy(this.boundingSphere!).applyMatrix4(this.matrixWorld);
          if (!raycaster.ray.intersectsSphere(sphere)) return;
          proxy.geometry = this.geometry;
          proxy.material = this.material;
          for (let i = 0; i < this.count; i++) {
            this.getMatrixAt(i, localMatrix);
            proxy.matrixWorld.multiplyMatrices(this.matrixWorld, localMatrix);
            proxy.raycast(raycaster, hits);
            for (const hit of hits) intersections.push({ ...hit, object: this, instanceId: i });
            hits.length = 0;
          }
        };
        batches.set(key, batch);
        scene.add(batch);
      }
      batch.setMatrixAt(batch.count, matrix);
      batch.userData.seatIds.push(seatId);
      batch.count++;
    }
    for (const batch of batches.values()) {
      batch.visible = batch.count > 0;
      batch.instanceMatrix.needsUpdate = true;
      batch.computeBoundingSphere();
    }
  }

  return {
    update,
    dispose() {
      for (const batch of batches.values()) {
        scene.remove(batch);
        batch.dispose();
      }
      batches.clear();
    },
  };
}

export function intersectedSeat(event: { object: THREE.Object3D; instanceId?: number }): string | undefined {
  return event.instanceId === undefined
    ? event.object.userData.seatId
    : event.object.userData.seatIds?.[event.instanceId];
}
