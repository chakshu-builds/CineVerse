import { InstancedMesh, Material, Mesh, type Object3D } from "three";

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
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;

    const first = meshes[0];
    const batch = new InstancedMesh(first.geometry, first.material, meshes.length);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.layers.mask = first.layers.mask;
    batch.renderOrder = first.renderOrder;
    meshes.forEach((mesh, index) => {
      batch.setMatrixAt(index, mesh.matrixWorld);
      mesh.visible = false;
    });
    batch.instanceMatrix.needsUpdate = true;
    batch.computeBoundingSphere();
    batches.push(batch);
  }

  return batches;
}
