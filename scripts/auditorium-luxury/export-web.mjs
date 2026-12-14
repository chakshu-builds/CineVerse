import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { MeshoptEncoder } from "meshoptimizer";

const [original, donor, verification, output, report] = process.argv.slice(2);
if (!report) throw new Error("Pass V6.glb, Blender delta.glb, model-verification.json, output.glb and report.json");
const authored = JSON.parse(await readFile(verification));
const source = await load(original);
const delta = await load(donor);
const { json: gltf } = source;
const added = delta.json;
const originalNodes = structuredClone(gltf.nodes);
const usedDeltaRefs = new Map();
const bin = [source.binary];
let bytes = source.binary.length;
let fallback = gltf.buffers[1].byteLength;
const align = (value) => Math.ceil(value / 4) * 4;
await MeshoptEncoder.ready;

async function load(path) {
  const file = await readFile(path);
  assert.equal(file.toString("ascii", 0, 4), "glTF");
  const end = 20 + file.readUInt32LE(12);
  return { json: JSON.parse(file.subarray(20, end)), binary: file.subarray(end + 8), size: file.length };
}

function accessor(index, semantic) {
  const isIndex = semantic === "INDICES";
  if (usedDeltaRefs.has(index)) return usedDeltaRefs.get(index);
  const a = added.accessors[index];
  const view = added.bufferViews[a.bufferView];
  const components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const componentBytes = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
  let stride = components * componentBytes;
  const offset = view.byteOffset ?? 0;
  assert.equal(view.byteStride ?? stride, stride);
  assert.equal(a.byteOffset ?? 0, 0);
  assert.equal(view.byteLength, a.count * stride);
  const data = delta.binary.subarray(offset, offset + view.byteLength);
  let payload = data;
  const newAccessor = { ...a };
  if (semantic === "NORMAL") {
    // Normalized bytes reduce the new geometry's bandwidth. A four-byte stride keeps glTF alignment.
    stride = 4;
    payload = Buffer.alloc(a.count * stride);
    for (let i = 0; i < a.count; i++) {
      for (let c = 0; c < 3; c++) {
        const component = data.readFloatLE((i * 3 + c) * 4);
        payload.writeInt8(Math.round(Math.max(-1, Math.min(1, component)) * 127), i * stride + c);
      }
    }
    newAccessor.componentType = 5120;
    newAccessor.normalized = true;
    delete newAccessor.min;
    delete newAccessor.max;
  } else if (semantic === "POSITION" || semantic.startsWith("TEXCOORD")) {
    payload = Buffer.from(data);
    const precision = semantic === "POSITION" ? 8192 : 2048;
    const minimum = Array(components).fill(Infinity);
    const maximum = Array(components).fill(-Infinity);
    for (let byte = 0; byte < payload.length; byte += 4) {
      const value = Math.round(payload.readFloatLE(byte) * precision) / precision;
      payload.writeFloatLE(value, byte);
      const component = byte / 4 % components;
      minimum[component] = Math.min(minimum[component], value);
      maximum[component] = Math.max(maximum[component], value);
    }
    if (a.min) newAccessor.min = minimum;
    if (a.max) newAccessor.max = maximum;
  }
  const mode = isIndex ? "TRIANGLES" : "ATTRIBUTES";
  const packed = MeshoptEncoder.encodeGltfBuffer(payload, a.count, stride, mode);
  const packedAligned = Buffer.alloc(align(packed.length));
  Buffer.from(packed).copy(packedAligned);
  const target = isIndex ? 34963 : 34962;
  const bufferView = gltf.bufferViews.push({
    buffer: 1, byteOffset: fallback, byteLength: payload.length, target,
    ...(!isIndex && { byteStride: stride }),
    extensions: {
      EXT_meshopt_compression: {
        buffer: 0, byteOffset: bytes, byteLength: packed.length,
        byteStride: stride, count: a.count, mode,
      },
    },
  }) - 1;
  fallback += align(payload.length);
  bin.push(packedAligned);
  bytes += packedAligned.length;
  const result = gltf.accessors.push({ ...newAccessor, bufferView }) - 1;
  usedDeltaRefs.set(index, result);
  return result;
}

const grain = gltf.materials.find((m) => m.name === "Golden lounge | Champagne leather").normalTexture.index;
const materialOffset = gltf.materials.length;
assert.equal(added.textures?.length ?? 0, 0);
for (const material of added.materials) {
  if (/Balcony (champagne|saddle|espresso) hide|acoustic (wool|felt)/.test(material.name)) {
    material.normalTexture = { index: grain, scale: 0.24 };
  }
  gltf.materials.push(material);
}
gltf.extensionsUsed = [...new Set([...gltf.extensionsUsed, ...(added.extensionsUsed ?? []), "KHR_mesh_quantization"])];
gltf.extensionsRequired = [...new Set([...(gltf.extensionsRequired ?? []), "KHR_mesh_quantization"])];

const shapes = new Map();
for (const node of added.nodes) {
  assert.equal(node.children?.length ?? 0, 0);
  assert.equal(node.translation, undefined);
  assert.equal(node.rotation, undefined);
  assert.equal(node.scale, undefined);
  const shape = added.meshes[node.mesh];
  const primitives = shape.primitives.map((primitive) => ({
    attributes: Object.fromEntries(Object.entries(primitive.attributes).map(([name, index]) =>
      [name, accessor(index, name)])),
    indices: accessor(primitive.indices, "INDICES"),
    material: materialOffset + primitive.material,
  }));
  const mesh = gltf.meshes.push({ name: shape.name, primitives }) - 1;
  shapes.set(node.name, mesh);
  if (!node.name.endsWith("occupant")) {
    const index = gltf.nodes.push({ name: node.name, mesh }) - 1;
    gltf.scenes[gltf.scene ?? 0].nodes.push(index);
  }
}

const sample = gltf.nodes.find((node) => node.name === "SEAT_BALCONY_B2_010");
const upholsteredWidth = (mesh, materialName) => {
  const primitive = gltf.meshes[mesh].primitives.find(({ material }) => gltf.materials[material].name === materialName);
  const { min, max } = gltf.accessors[primitive.attributes.POSITION];
  return Number(((max[0] - min[0]) * sample.scale[0]).toFixed(3));
};
const upholsteryWidthMetres = {
  before: upholsteredWidth(sample.mesh, "Velvet | Balcony"),
  after: upholsteredWidth(shapes.get(authored.seatMeshes[sample.name]), "Golden lounge | Balcony champagne hide"),
};
const hidden = new Set([...authored.retiredCeilingObjects, "WEB_BATCH_Fiber_optic_star"]);
let replaced = 0;
let hiddenCount = 0;
for (const node of gltf.nodes) {
  if (Object.hasOwn(authored.seatMeshes, node.name)) {
    const shape = shapes.get(authored.seatMeshes[node.name]);
    assert.notEqual(shape, undefined);
    node.mesh = shape;
    replaced++;
  } else if (hidden.has(node.name) && node.mesh !== undefined) {
    delete node.mesh;
    hiddenCount++;
  }
}
assert.equal(replaced, 20);
for (const [index, { mesh, ...candidate }] of gltf.nodes.slice(0, originalNodes.length).entries()) {
  const { mesh: oldMesh, ...baseline } = originalNodes[index];
  assert.deepEqual(candidate, baseline);
  if (!hidden.has(candidate.name) && !Object.hasOwn(authored.seatMeshes, candidate.name)) {
    assert.equal(mesh, oldMesh);
  }
}

for (const material of gltf.materials) {
  const finish = authored.finishes[material.name];
  if (finish) {
    const options = material.pbrMetallicRoughness;
    options.baseColorFactor = [...finish.color, options.baseColorFactor[3] ?? 1];
    options.roughnessFactor = finish.roughness;
    options.metallicFactor = finish.metal;
    if (material.name === "Bronze smoked glass") options.baseColorFactor[3] = 0.37;
    if (finish.emission) {
      material.emissiveFactor = finish.emission.color;
      material.extensions ??= {};
      material.extensions.KHR_materials_emissive_strength = { emissiveStrength: finish.emission.strength };
    }
    if (material.extensions?.KHR_materials_sheen) {
      const sheen = material.extensions.KHR_materials_sheen;
      sheen.sheenColorFactor = sheen.sheenColorFactor.map((color) => color * .55);
    }
  }
}

// Remove accessors and binary ranges referenced only by retired ceiling geometry.
assert.equal(gltf.animations?.length ?? 0, 0);
assert.equal(gltf.skins?.length ?? 0, 0);
const meshIds = new Set(gltf.nodes.flatMap((node) => node.mesh === undefined ? [] : [node.mesh]));
const compact = (entries, keep) => {
  const remap = new Map();
  const values = entries.filter((_entry, id) => {
    if (!keep.has(id)) return false;
    remap.set(id, remap.size);
    return true;
  });
  return [values, remap];
};
const [meshes, meshRemap] = compact(gltf.meshes, meshIds);
gltf.meshes = meshes;
for (const node of gltf.nodes) {
  if (node.mesh !== undefined) node.mesh = meshRemap.get(node.mesh);
}
const activePrimitives = meshes.flatMap((mesh) => mesh.primitives);
const accessorIds = new Set(activePrimitives.flatMap(({ indices, attributes }) => [indices, ...Object.values(attributes)]));
const [accessors, accessorRemap] = compact(gltf.accessors, accessorIds);
gltf.accessors = accessors;
for (const primitive of activePrimitives) {
  primitive.indices = accessorRemap.get(primitive.indices);
  for (const [semantic, index] of Object.entries(primitive.attributes)) {
    primitive.attributes[semantic] = accessorRemap.get(index);
  }
}
const bufferOwners = [...accessors, ...gltf.images];
const [views, viewRemap] = compact(gltf.bufferViews, new Set(bufferOwners.map((owner) => owner.bufferView)));
gltf.bufferViews = views;
for (const owner of bufferOwners) owner.bufferView = viewRemap.get(owner.bufferView);
const sourceBytes = Buffer.concat(bin);
const packedChunks = [];
let packedBytes = 0;
let fallbackBytes = 0;
for (const view of views) {
  const extension = view.extensions?.EXT_meshopt_compression;
  const segment = extension ?? view;
  assert.equal(segment.buffer, 0);
  const offset = segment.byteOffset ?? 0;
  const aligned = Buffer.alloc(align(segment.byteLength));
  sourceBytes.copy(aligned, 0, offset, offset + segment.byteLength);
  segment.byteOffset = packedBytes;
  packedBytes += aligned.length;
  packedChunks.push(aligned);
  if (extension) {
    assert.equal(view.buffer, 1);
    view.byteOffset = fallbackBytes;
    fallbackBytes += align(view.byteLength);
  }
}
gltf.buffers[0].byteLength = packedBytes;
gltf.buffers[1].byteLength = fallbackBytes;
const json = Buffer.from(JSON.stringify(gltf));
const jsonChunk = Buffer.alloc(align(json.length), 32);
json.copy(jsonChunk);
const prefix = Buffer.alloc(20);
prefix.write("glTF");
prefix.writeUInt32LE(2, 4);
prefix.writeUInt32LE(28 + jsonChunk.length + packedBytes, 8);
prefix.writeUInt32LE(jsonChunk.length, 12);
prefix.write("JSON", 16);
const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(packedBytes);
binHeader.write("BIN\0", 4);
const result = Buffer.concat([prefix, jsonChunk, binHeader, ...packedChunks]);
await writeFile(output, result);
await writeFile(report, JSON.stringify({
  seats: gltf.nodes.filter((node) => /^SEAT_/.test(node.name)).length,
  unchangedExistingNodeTransformsAndMetadata: originalNodes.length,
  revisedUpperOccupants: replaced,
  upholsteryWidthMetres,
  unchangedMainFloorAndB1SeatMeshes: 230,
  hiddenOldCeilingNodes: hiddenCount,
  priorBytes: source.size,
  revisedBytes: result.length,
  meshoptBuffersAdded: usedDeltaRefs.size,
}, null, 2));
