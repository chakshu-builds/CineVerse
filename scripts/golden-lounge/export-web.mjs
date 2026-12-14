import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { MeshoptDecoder } from "meshoptimizer";
import sharp from "sharp";

const [input, output, report] = process.argv.slice(2);
if (!input || !output || !report) {
  throw new Error("Usage: node export-web.mjs input.glb output.glb report.json");
}
const palette = JSON.parse(await readFile(new URL("./materials.json", import.meta.url)));
const source = await readFile(input);
assert.equal(source.toString("ascii", 0, 4), "glTF");
const binaryStart = 20 + source.readUInt32LE(12);
const asset = JSON.parse(source.toString("utf8", 20, binaryStart));
const binary = source.subarray(binaryStart + 8);
const chunks = [binary];
let binaryLength = binary.length;
const seats = asset.nodes.filter((node) => /^SEAT_/.test(node.name ?? ""));
const golden = seats.filter((node) => /^SEAT_ROYAL_R2_(00[2-9]|01[0-3])$/.test(node.name));
const nodesBefore = structuredClone(asset.nodes);
const meshesBefore = structuredClone(asset.meshes);
const accessorsBefore = structuredClone(asset.accessors);
assert.equal(seats.length, 250);
assert.equal(golden.length, 12);
await MeshoptDecoder.ready;

function addView(bytes, target) {
  const index = asset.bufferViews.length;
  asset.bufferViews.push({ buffer: 0, byteOffset: binaryLength, byteLength: bytes.length, ...(target && { target }) });
  const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4);
  bytes.copy(padded);
  chunks.push(padded);
  binaryLength += padded.length;
  return index;
}

function vectors(accessorIndex) {
  const accessor = asset.accessors[accessorIndex];
  const view = asset.bufferViews[accessor.bufferView];
  const packed = view.extensions?.EXT_meshopt_compression;
  assert.equal(accessor.componentType, 5126);
  assert.equal(accessor.type, "VEC3");
  if (!packed) {
    const offset = view.byteOffset + (accessor.byteOffset ?? 0);
    const bytes = binary.subarray(offset, offset + accessor.count * 12);
    return new Float32Array(Uint8Array.from(bytes).buffer);
  }
  assert.equal(packed.byteStride, 12);
  const decoded = new Float32Array(accessor.count * 3);
  MeshoptDecoder.decodeGltfBuffer(new Uint8Array(decoded.buffer), packed.count, packed.byteStride,
    binary.subarray(packed.byteOffset, packed.byteOffset + packed.byteLength), packed.mode, packed.filter);
  return decoded;
}

const size = 96;
const grain = new Float32Array(size * size);
let seed = 1171;
for (let i = 0; i < grain.length; i++) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  grain[i] = seed / 4294967296;
}
const height = (x, y) => grain[((y + size) % size) * size + ((x + size) % size)];
const pixels = Buffer.alloc(size * size * 3);
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 3;
    pixels[i] = Math.round(128 + (height(x + 1, y) - height(x - 1, y)) * 35);
    pixels[i + 1] = Math.round(128 + (height(x, y + 1) - height(x, y - 1)) * 35);
    pixels[i + 2] = 250;
  }
}
const normal = await sharp(pixels, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer();
asset.images ??= [];
asset.samplers ??= [];
asset.textures ??= [];
const image = asset.images.push({
  name: "Leather micrograin", bufferView: addView(normal), mimeType: "image/png",
}) - 1;
const sampler = asset.samplers.push({ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }) - 1;
const texture = asset.textures.push({ source: image, sampler }) - 1;

// Bake narrow topstitch marks into a second UV channel on the horizontal cushion panels.
const stitchSize = 256;
const stitchPixels = Buffer.alloc(stitchSize * stitchSize * 3, 255);
for (let y = 4; y < stitchSize - 4; y++) {
  if (y % 8 >= 4) continue;
  for (const x of [32, 33, 222, 223]) {
    const index = (y * stitchSize + x) * 3;
    stitchPixels[index] = 177;
    stitchPixels[index + 1] = 156;
    stitchPixels[index + 2] = 132;
  }
}
const stitchMap = await sharp(stitchPixels, {
  raw: { width: stitchSize, height: stitchSize, channels: 3 },
}).png({ palette: true }).toBuffer();
const stitchImage = asset.images.push({
  name: palette.stitch.name, bufferView: addView(stitchMap), mimeType: "image/png",
}) - 1;
const stitchSampler = asset.samplers.push({
  magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071,
}) - 1;
const stitchTexture = asset.textures.push({ source: stitchImage, sampler: stitchSampler }) - 1;

function linear(hex) {
  return [1, 3, 5].map((offset) => {
    const c = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
}

const variants = new Map();
asset.materials.forEach((material, index) => {
  const spec = palette[material.name];
  if (!spec) return;
  const item = {
    name: spec.name,
    pbrMetallicRoughness: {
      baseColorFactor: [...linear(spec.color), 1],
      ...(material.name === "Velvet | Royal Sofa" && {
        baseColorTexture: { index: stitchTexture, texCoord: 1 },
      }),
      metallicFactor: 0,
      roughnessFactor: spec.roughness,
    },
    normalTexture: { index: texture, scale: spec.grain },
  };
  variants.set(index, asset.materials.push(item) - 1);
});

const sofaMeshes = new Map();
for (const seat of golden) {
  const original = seat.mesh;
  if (!sofaMeshes.has(original)) {
    const mesh = structuredClone(asset.meshes[original]);
    mesh.name = "Golden lounge | " + mesh.name;
    for (const primitive of mesh.primitives) {
      if (!variants.has(primitive.material)) continue;
      primitive.material = variants.get(primitive.material);
      const upholstery = asset.materials[primitive.material].pbrMetallicRoughness.baseColorTexture;
      const positions = vectors(primitive.attributes.POSITION);
      const normals = vectors(primitive.attributes.NORMAL);
      const uvs = Buffer.alloc(positions.length / 3 * 8);
      const seamUvs = upholstery ? Buffer.alloc(uvs.length) : null;
      for (let p = 0, uv = 0; p < positions.length; p += 3, uv += 8) {
        const [x, y, z] = positions.subarray(p, p + 3);
        const [nx, ny, nz] = normals.subarray(p, p + 3).map(Math.abs);
        uvs.writeFloatLE((nx > Math.max(ny, nz) ? z : x) * 4, uv);
        uvs.writeFloatLE((ny > Math.max(nx, nz) ? z : y) * 4, uv + 4);
        if (seamUvs) {
          const top = normals[p + 1] > 0.6 && (Math.abs(y - 0.48) < 0.01 || Math.abs(y - 0.43) < 0.008);
          seamUvs.writeFloatLE(0.5 + x / 1.10, uv);
          seamUvs.writeFloatLE(top ? Math.min(0.98, Math.max(0.04, (z + 0.29) / 1.10)) : 0, uv + 4);
        }
      }
      primitive.attributes.TEXCOORD_0 = asset.accessors.push({
        bufferView: addView(uvs, 34962), componentType: 5126,
        count: positions.length / 3, type: "VEC2",
      }) - 1;
      if (seamUvs) {
        primitive.attributes.TEXCOORD_1 = asset.accessors.push({
          bufferView: addView(seamUvs, 34962), componentType: 5126,
          count: positions.length / 3, type: "VEC2",
        }) - 1;
      }
    }
    sofaMeshes.set(original, asset.meshes.push(mesh) - 1);
  }
  seat.mesh = sofaMeshes.get(original);
}

const taggedSeats = new Set(golden.map((seat) => seat.name));
for (const [index, { mesh, ...node }] of asset.nodes.entries()) {
  const { mesh: oldMesh, ...oldNode } = nodesBefore[index];
  assert.deepEqual(node, oldNode);
  if (taggedSeats.has(node.name)) {
    asset.meshes[mesh].primitives.forEach((primitive, i) => {
      const old = meshesBefore[oldMesh].primitives[i];
      assert.equal(primitive.attributes.POSITION, old.attributes.POSITION);
      assert.equal(primitive.indices, old.indices);
    });
  } else {
    assert.equal(mesh, oldMesh);
  }
}
assert.deepEqual(asset.meshes.slice(0, meshesBefore.length), meshesBefore);
assert.deepEqual(asset.accessors.slice(0, accessorsBefore.length), accessorsBefore);

asset.buffers[0].byteLength = binaryLength;
const json = Buffer.from(JSON.stringify(asset));
const jsonChunk = Buffer.alloc(Math.ceil(json.length / 4) * 4, 32);
json.copy(jsonChunk);
const top = Buffer.alloc(20);
source.copy(top, 0, 0, 20);
top.writeUInt32LE(20 + jsonChunk.length + 8 + binaryLength, 8);
top.writeUInt32LE(jsonChunk.length, 12);
const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(binaryLength);
binHeader.write("BIN\0", 4, "ascii");
const glb = Buffer.concat([top, jsonChunk, binHeader, ...chunks]);
await writeFile(output, glb);
await writeFile(report, JSON.stringify({
  seats: seats.length, goldenSeats: [...taggedSeats], unchangedNodesAndSeatTransforms: true,
  unchangedSeatPositionsAndIndices: true, originalBytes: source.length, glbBytes: glb.length,
}, null, 2));
