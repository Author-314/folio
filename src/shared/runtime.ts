const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
type Imports = Record<string, (...args: any[]) => any>;
const common: Imports = {
  define: (a, k, v) =>
    Object.defineProperty(a, k, {
      value: v,
      writable: true,
      enumerable: true,
      configurable: true,
    }),
  infinity: () => Infinity,
  object: () => ({}),
  array: (...a) => a,
  keys: (x) => Object.keys(x ?? {}),
  values: (x) => Object.values(x ?? {}),
  push: (a, v) => a.push(v),
  merge: (a, b) => {
    for (const [key, value] of Object.entries(b ?? {}))
      common.define(a, key, value);
    return a;
  },
  clone: structuredClone,
  parse: JSON.parse,
  json: JSON.stringify,
  true: () => true,
  false: () => false,
  null: () => null,
  includes: (a, b) => a?.includes(b),
  has: (a, b) => a != null && Object.hasOwn(a, b),
  record: (a) => a !== null && typeof a === "object" && !Array.isArray(a),
  arrayTest: Array.isArray,
  isString: (a) => typeof a === "string",
  sorted: (a) => a.toSorted(),
  union: (a, b) => [...new Set([...a, ...b])],
  matches: (v, re) => new RegExp(re).test(v),
  uuid: () => crypto.randomUUID(),
  error: (message) => {
    throw Error(message);
  },
};
// Each call gets a private handle table. Discard the instance after any host
// exception, since Wasm cannot unwind Blood's allocator through a JS throw.
function create(module: WebAssembly.Module) {
  let table: any[] = [];
  let imports: Imports = {};
  let memory: WebAssembly.Memory;
  const ref = (v: any) => (v === undefined ? 0 : table.push(v) - 1);
  const bytes = (p: number, n: number) => new Uint8Array(memory.buffer, p, n);
  const read = (p: number, n: number) => decoder.decode(bytes(p, n));
  const instance = new WebAssembly.Instance(module, {
    env: {
      folio_string: (p: number, n: number) => ref(read(p, n)),
      folio_size: (x: number) => encoder.encode(String(table[x])).length,
      folio_read: (x: number, p: number, n: number) =>
        encoder.encodeInto(String(table[x]), bytes(p, n)),
      folio_number: ref,
      folio_value: (x: number) => Number(table[x]),
      folio_truth: (x: number) => !!table[x],
      folio_same: (a: number, b: number) => table[a] === table[b],
      folio_get: (x: number, k: number) =>
        ref(
          k && common.has(table[x], table[k]) ? table[x][table[k]] : undefined,
        ),
      folio_put: (x: number, k: number, y: number) => {
        if (!y) delete table[x][table[k]];
        else common.define(table[x], table[k], table[y]);
      },
      folio_invoke: (p: number, n: number, a: number, count: number) => {
        const op = read(p, n);
        const fn = Object.hasOwn(common, op)
          ? common[op]
          : Object.hasOwn(imports, op)
            ? imports[op]
            : undefined;
        if (!fn) throw Error("Unbound Blood import " + op);
        return ref(
          fn(
            ...Array.from(
              new Uint32Array(memory.buffer, a, count),
              (i) => table[i],
            ),
          ),
        );
      },
    },
  });
  memory = instance.exports.memory as WebAssembly.Memory;
  (instance.exports.__wasm_call_ctors as Function)();
  return (name: string, args: unknown[], host: Imports) => {
    table = [undefined];
    imports = host;
    try {
      const fn = instance.exports["folio_" + name] as Function;
      return table[fn(...args.map(ref))];
    } finally {
      table = [];
      imports = {};
    }
  };
}
export function bind(encoded: string) {
  const module = new WebAssembly.Module(
    Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
  );
  let idle: ReturnType<typeof create> | undefined;
  return function blood<T = any>(
    name: string,
    args: unknown[],
    host: Imports = {},
  ): T {
    const run = idle ?? create(module);
    idle = undefined;
    const value = run(name, args, host);
    idle = run;
    return value;
  };
}
