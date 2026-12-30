const paths = {
  imax: "/theatres/imax-seat-lod.bin",
  screenx: "/theatres/screenx-seat-lod.bin",
} as const;

export type SeatLodTable = Map<string, Array<Uint32Array | undefined>>;

export async function loadSeatLod(hall: keyof typeof paths, signal: AbortSignal): Promise<SeatLodTable> {
  const response = await fetch(paths[hall], { signal });
  if (!response.ok) throw new Error("Seat LOD download failed.");
  const bytes = await response.arrayBuffer();
  const table: SeatLodTable = new Map();
  const view = new DataView(bytes);
  if (view.getUint32(0, true) !== 0x31444f4c) throw new Error("Unsupported seat LOD data.");
  const count = view.getUint32(4, true);
  let offset = 8;
  for (let record = 0; record < count; record++) {
    const key = view.getUint32(offset, true) + ":" + view.getUint32(offset + 4, true);
    const level = view.getUint32(offset + 8, true);
    const length = view.getUint32(offset + 12, true);
    offset += 16;
    const levels = table.get(key) ?? [];
    levels[level] = new Uint32Array(bytes, offset, length);
    table.set(key, levels);
    offset += length * Uint32Array.BYTES_PER_ELEMENT;
  }
  return table;
}
