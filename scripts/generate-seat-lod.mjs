import { readFile, writeFile } from "node:fs/promises";
import { MeshoptSimplifier } from "meshoptimizer";

const halls = [
  { glb: "IMAX_Full_Hall.glb", output: "imax-seat-lod.bin", targets: [0, 4200, 1700] },
  { glb: "screenx/cinema_full_hall.glb", output: "screenx-seat-lod.bin", targets: [12000, 5200, 1850] },
];
const directory = new URL("../public/theatres/", import.meta.url);
const magic = 0x31444f4c; // LOD1

function readAccessor(document, binary, id, components, read, bytes) {
  const accessor = document.accessors[id];
  const view = document.bufferViews[accessor.bufferView];
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const stride = view.byteStride ?? bytes * components;
  const output = components === 1 ? new Uint32Array(accessor.count) : new Float32Array(accessor.count * components);
  for (let i = 0; i < accessor.count; i++) {
    for (let j = 0; j < components; j++) output[i * components + j] = read(start + i * stride + j * bytes);
  }
  return output;
}

await MeshoptSimplifier.ready;
for (const hall of halls) {
  const glb = await readFile(new URL(hall.glb, directory));
  const jsonLength = glb.readUInt32LE(12);
  const document = JSON.parse(glb.toString("utf8", 20, 20 + jsonLength));
  const binary = glb.subarray(28 + jsonLength);
  const seats = new Set(document.nodes
    .filter(node => /^(?:Seat_[A-P]\d{2}|(?:Seat|Recliner)(?:\.\d+)?)$/i.test(node.name) && node.mesh !== undefined)
    .map(node => node.mesh));

  const chunks = [];
  const header = Buffer.alloc(8);
  header.writeUInt32LE(magic);
  for (const mesh of seats) {
    const primitives = document.meshes[mesh].primitives;
    const total = primitives.reduce((sum, primitive) => sum + document.accessors[primitive.indices].count / 3, 0);
    const triangles = [0, 0, 0];
    primitives.forEach((primitive, primitiveIndex) => {
      const indexType = document.accessors[primitive.indices].componentType;
      const indexBytes = { 5121: 1, 5123: 2, 5125: 4 }[indexType];
      const indices = readAccessor(document, binary, primitive.indices, 1,
        offset => binary.readUIntLE(offset, indexBytes), indexBytes);
      const readFloat = offset => binary.readFloatLE(offset);
      const position = readAccessor(document, binary, primitive.attributes.POSITION, 3, readFloat, 4);
      const normal = readAccessor(document, binary, primitive.attributes.NORMAL, 3, readFloat, 4);
      const uv = readAccessor(document, binary, primitive.attributes.TEXCOORD_0, 2, readFloat, 4);
      const attributes = new Float32Array(position.length / 3 * 5);
      for (let vertex = 0; vertex < position.length / 3; vertex++) {
        attributes.set(normal.subarray(vertex * 3, vertex * 3 + 3), vertex * 5);
        attributes.set(uv.subarray(vertex * 2, vertex * 2 + 2), vertex * 5 + 3);
      }
      hall.targets.forEach((target, level) => {
        if (!target) {
          triangles[level] += indices.length / 3;
          return;
        }
        const goal = Math.max(3, Math.round(target * (indices.length / 3) / total) * 3);
        const [simplified] = MeshoptSimplifier.simplifyWithAttributes(
          indices, position, 3, attributes, 5, (level === 2 ? [0.18, 0.18, 0.18, 0.12, 0.12] : [0.35, 0.35, 0.35, 0.3, 0.3]), null,
          goal, [0.04, 0.09, 0.3][level], level === 2 ? ["Permissive", "Prune"] : ["Permissive"]
        );
        const record = Buffer.alloc(16 + simplified.length * 4);
        [mesh, primitiveIndex, level, simplified.length].forEach((value, i) => record.writeUInt32LE(value, i * 4));
        simplified.forEach((index, i) => record.writeUInt32LE(index, 16 + i * 4));
        chunks.push(record);
        triangles[level] += simplified.length / 3;
      });
    });
    console.log(hall.output, document.meshes[mesh].name, triangles.join(" / "));
  }
  header.writeUInt32LE(chunks.length, 4);
  await writeFile(new URL(hall.output, directory), Buffer.concat([header, ...chunks]));
}
