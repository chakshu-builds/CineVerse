import { BufferAttribute, BufferGeometry, Vector3, MeshPhysicalMaterial, MeshStandardMaterial, type Material, type InstancedMesh } from "three";

type Level = 0 | 1 | 2;

export function createSeatLodBatches(simplifyFarMaterial = false) {
  const position = new Vector3();
  const lastCameraPosition = new Vector3(Infinity, Infinity, Infinity);
  const variants = new Map<BufferGeometry, [BufferGeometry, BufferGeometry, BufferGeometry]>();
  const farMaterials = new Map<MeshPhysicalMaterial, MeshStandardMaterial>();
  const batches: Array<{
    mesh: InstancedMesh;
    geometry: [BufferGeometry, BufferGeometry, BufferGeometry];
    level: Level;
    original: BufferGeometry;
    nearMaterial: Material | Material[];
    farMaterial: Material | Material[];
    center: Vector3;
    radius: number;
  }> = [];

  function register(mesh: InstancedMesh, indices: Array<Uint32Array | undefined>) {
    const original = mesh.geometry;
    let geometry = variants.get(original);
    if (!geometry) {
      const createLevel = (level: Level) => {
        const index = indices[level];
        if (!index) return original;

        const simplified = new BufferGeometry();
        for (const [name, attribute] of Object.entries(original.attributes)) {
          simplified.setAttribute(name, attribute);
        }
        const indexBuffer = original.index?.array instanceof Uint16Array ? Uint16Array.from(index) : index;
        simplified.setIndex(new BufferAttribute(indexBuffer, 1));
        simplified.boundingBox = original.boundingBox;
        simplified.boundingSphere = original.boundingSphere;
        return simplified;
      };
      geometry = [createLevel(0), createLevel(1), createLevel(2)];
      variants.set(original, geometry);
    }

    mesh.computeBoundingSphere();
    const bounds = mesh.boundingSphere!;
    mesh.geometry = geometry[0];
    const nearMaterial = mesh.material;
    let farMaterial = nearMaterial;
    if (simplifyFarMaterial && nearMaterial instanceof MeshPhysicalMaterial &&
      nearMaterial.transmission === 0 && nearMaterial.clearcoat === 0 && nearMaterial.iridescence === 0) {
      let standard = farMaterials.get(nearMaterial);
      if (!standard) {
        standard = new MeshStandardMaterial().copy(nearMaterial);
        standard.defines = { STANDARD: "" };
        farMaterials.set(nearMaterial, standard);
      }
      farMaterial = standard;
    }
    batches.push({ mesh, geometry, level: 0, original, nearMaterial, farMaterial, center: bounds.center, radius: bounds.radius });
  }

  function update(cameraPosition: Vector3) {
    if (lastCameraPosition.distanceToSquared(cameraPosition) < 0.36) return;
    lastCameraPosition.copy(cameraPosition);
    for (const batch of batches) {
      position.copy(batch.center).applyMatrix4(batch.mesh.matrixWorld);
      const distance = Math.max(0, position.distanceTo(cameraPosition) - batch.radius);
      const near = batch.level === 0 ? 8 : 7;
      const medium = batch.level === 2 ? 15 : 17;
      const next: Level = distance < near ? 0 : distance < medium ? 1 : 2;
      if (next !== batch.level) {
        batch.mesh.geometry = batch.geometry[next];
        batch.mesh.material = next === 2 ? batch.farMaterial : batch.nearMaterial;
        batch.level = next;
      }
    }
  }

  function dispose() {
    const owned = new Set<BufferGeometry>();
    for (const [original, levels] of variants) {
      for (const geometry of levels) if (geometry !== original) owned.add(geometry);
    }
    // Restore originals so the hall owns their disposal and shared vertex buffers.
    for (const batch of batches) {
      batch.mesh.geometry = batch.original;
      batch.mesh.material = batch.nearMaterial;
    }
    for (const material of farMaterials.values()) material.dispose();
    for (const geometry of owned) {
      for (const name of Object.keys(geometry.attributes)) geometry.deleteAttribute(name);
      geometry.dispose();
    }
  }

  return { register, update, dispose };
}
