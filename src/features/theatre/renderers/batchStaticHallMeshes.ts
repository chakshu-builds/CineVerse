import { InstancedMesh, Material, Mesh, Vector3, type Object3D } from "three";

/** Batch repeated opaque architectural meshes that share their exact GLB resources. */
export function batchStaticHallMeshes(root: Object3D, excluded: ReadonlySet<Mesh>) {
  const groups = new Map<string, Mesh[]>();
  root.traverseVisible(object => {
    if (!(object instanceof Mesh) || object.constructor !== Mesh ||
      object.children.length || excluded.has(object) || !object.frustumCulled ||
      Object.keys(object.geometry.morphAttributes).length || object.matrixWorld.determinant() <= 0) return;

    const material = object.material;
    if (!(material instanceof Material) || material.transparent || ("transmission" in material && Number(material.transmission) > 0) ||
      material.onBeforeCompile !== Material.prototype.onBeforeCompile ||
      object.customDepthMaterial || object.customDistanceMaterial) return;

    const key = [object.geometry.id, material.id, object.castShadow, object.receiveShadow,
      object.layers.mask, object.renderOrder].join(":");
    const group = groups.get(key);
    if (group) group.push(object);
    else groups.set(key, [object]);
  });

  const batches: InstancedMesh[] = [];
  const position = new Vector3();
  function spatialGroups(meshes: Mesh[]) {
    if (meshes.length < 64) return [meshes];
    const cells = new Map<string, Mesh[]>();
    for (const mesh of meshes) {
      position.setFromMatrixPosition(mesh.matrixWorld);
      const key = Math.floor(position.x / 8) + ":" + Math.floor(position.z / 8);
      const list = cells.get(key);
      if (list) list.push(mesh);
      else cells.set(key, [mesh]);
    }
    return cells.values();
  }

  for (const group of groups.values()) for (const meshes of spatialGroups(group)) {
    if (meshes.length < 2) continue;

    const first = meshes[0];
    const batch = new InstancedMesh(first.geometry, first.material, meshes.length);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.layers.mask = first.layers.mask;
    batch.renderOrder = first.renderOrder;
    meshes.forEach((mesh, index) => {
      batch.setMatrixAt(index, mesh.matrixWorld);
      mesh.removeFromParent();
    });
    batch.instanceMatrix.needsUpdate = true;
    batch.computeBoundingSphere();
    batches.push(batch);
  }

  return batches;
}
