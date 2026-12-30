// Static GLB subset. Decode only geometry, never a URI, extension, script or shader.
export function geometry(bytes: Uint8Array) {
  function check(x: unknown): asserts x {
    if (!x)
      throw Error(
        "Unsupported GLB. Use one self-contained static triangle mesh.",
      );
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u = (n: number) => view.getUint32(n, true);
  check(
    bytes.length >= 32 &&
      bytes.length <= 5 * 1024 * 1024 &&
      u(0) === 0x46546c67 &&
      u(4) === 2 &&
      u(8) === bytes.length &&
      u(16) === 0x4e4f534a,
  );
  const json = u(12),
    offset = 28 + json;
  check(
    json <= 262144 &&
      offset <= bytes.length &&
      offset % 4 === 0 &&
      u(offset - 4) === 0x004e4942 &&
      u(offset - 8) === bytes.length - offset,
  );
  const doc = JSON.parse(
    new TextDecoder().decode(bytes.subarray(20, 20 + json)),
    (key, value) => {
      check(
        ![
          "uri",
          "extensions",
          "extensionsRequired",
          "extensionsUsed",
          "skins",
          "animations",
          "images",
          "textures",
          "cameras",
          "sparse",
          "targets",
          "shaders",
          "scripts",
          "extras",
          "__proto__",
        ].includes(key),
      );
      return value;
    },
  );
  check(
    doc.asset.version === "2.0" &&
      doc.buffers.length === 1 &&
      doc.meshes.length === 1 &&
      doc.meshes[0].primitives.length === 1,
  );
  const primitive = doc.meshes[0].primitives[0];
  check((primitive.mode ?? 4) === 4);
  function accessor(i: number, position: boolean) {
    const a = doc.accessors[i],
      v = doc.bufferViews[a.bufferView];
    const size = position ? 12 : a.componentType === 5123 ? 2 : 4;
    check(
      position
        ? a.type === "VEC3" && a.componentType === 5126
        : a.type === "SCALAR" && [5123, 5125].includes(a.componentType),
    );
    const start = v.byteOffset ?? 0,
      skip = a.byteOffset ?? 0;
    check(
      v.buffer === 0 &&
        [start, skip, v.byteLength, a.count].every(
          (n) => Number.isSafeInteger(n) && n >= 0,
        ) &&
        a.count > 0 &&
        a.count <= (position ? 50000 : 150000) &&
        start + v.byteLength <= bytes.length - offset &&
        skip + a.count * size <= v.byteLength &&
        (v.byteStride ?? size) === size,
    );
    return { at: offset + start + skip, count: a.count, size };
  }
  const p = accessor(primitive.attributes.POSITION, true);
  const positions = new Float32Array(p.count * 3);
  for (let i = 0; i < positions.length; i++) {
    positions[i] = view.getFloat32(p.at + i * 4, true);
    check(Math.abs(positions[i]) <= 10000);
  }
  const indices: number[] = [];
  if (primitive.indices !== undefined) {
    const ix = accessor(primitive.indices, false);
    for (let i = 0; i < ix.count; i++) {
      const index =
        ix.size === 2 ? view.getUint16(ix.at + i * 2, true) : u(ix.at + i * 4);
      check(index < p.count);
      indices.push(index);
    }
  }
  check((indices.length || p.count) % 3 === 0);
  return { positions, indices };
}
