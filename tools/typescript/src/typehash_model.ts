/**
 * The type-hash oracle (#1610; RFC 08's model; ported from `tools/python/typehash_model.py`, #2115):
 * the reference Julia's `objectid` and `hash` of types, struct instances and modules, recomputed from the
 * C runtime's recipe, and checked against `tools/julia/typehash_probe.jl`'s output.
 * `crates/verne/base/src/objectid.rt` ports the same recipe in Rattle; this model is what the port's
 * tests and the types crate's are checked against where no Julia runs.
 *
 *     bun tools/typescript/src/typehash_model.ts tests/typehash/rc2-1.txt [run2.txt ...]
 *     bun tools/typescript/src/typehash_model.ts --rfc09 FILE...     RFC 09's review's probe output
 *     tools/shell/julia_probe.sh tools/julia/typehash_probe.jl > run.txt     a new run
 *
 * Input from each run: only its `build_id` lines (each module's `build_id`, read with
 * `Base.module_build_id`, whose low word is the field `m->build_id.lo` that `src/datatype.c:85` reads:
 * `jl_uuid_t` is `{hi, lo}`, `src/julia.h:979-982`, and `module_build_id` returns `hi << 64 | lo`,
 * `base/loading.jl:3274-3277`). Everything else is computed here and compared with the run's
 * `objectid`/`hash` lines. No Julia hash is called. A run-time module's build id (`A`'s) changes from
 * process to process, so its rows are Any (ADR 0008); the model still matches each run given its ids.
 * Exit status 1 if any value differs.
 *
 * The recipe, all at tag v1.14.0-rc1:
 *   - symbol hash: `inthash(-(memhash(name) ^ 0xAAAA...))` (`src/symbol.c:22-27`); `memhash` is
 *     MurmurHash3_x64_128 with seed 0xcafe8881, second word (`src/support/hashing.c`);
 *   - type name: `bitmix(bitmix(module ? module->build_id.lo : 0, name->hash), 0xa1ada1da)`
 *     (`src/datatype.c:85`); `bitmix(a, b) = int64hash(a ^ bswap64(b))` (`src/support/hashing.h`).
 *     Every type name made by `jl_init_types` gets module NULL, so build id 0 (`src/jltypes.c:3440`,
 *     `core` is NULL there except at `:3909-3918`, where no type is made);
 *   - a datatype's `hash` field (32 bits): `typekey_hash` (`src/jltypes.c:2062-2085`): start at 3, mix
 *     in each parameter's `type_hash` (`:1977-2021`: a datatype's own `hash`; any other value's objectid,
 *     truncated), then `bitmix(~name->hash, h)`; zero becomes 1;
 *   - `objectid` of a datatype is its `hash` field (`src/builtins.c:582-588`); of an immutable instance,
 *     `immut_id_(dt, v, dt->hash)` (`:575`, `:493-545`): `~h` if it has no bytes, `bits_hash(bytes) ^ h`
 *     if its bytes hold no pointer or padding, else `bitmix(h, objectid(field))` field by field; of a
 *     `String`, `memhash_seed(bytes, 0xedc3b677)` (`:552-557`); of a module, `m->hash`
 *     (`:566-569`), set at creation to `bitmix(name->hash, parent ? parent->hash : Module's hash)`
 *     (`src/module.c:618-619`);
 *   - `hash(T::Type, h) = hash(jl_type_hash(T), h)` (`base/hashing.jl:45`) and
 *     `hash(x, h) = hash(objectid(x), h)` (`:46`), with `hash(::UInt64, h) =
 *     hash_finalizer(3h - x)` (`:52-62`, `:72`) and `HASH_SEED` (`:3`);
 *   - `Dict` order: slot `hash & (sz-1)`, linear probing, `sz = 16` below 11 entries
 *     (`base/dict.jl:128-132`, `base/abstractdict.jl:587`).
 *
 * Integers are bigints throughout, masked to 64 or 32 bits where C's would wrap, as the Python model did.
 */
import { readFileSync } from "node:fs";
import { writeOut } from "../lib/output.ts";
import { pyValue } from "../lib/pyrepr.ts";

export const M64 = (1n << 64n) - 1n;
export const M32 = (1n << 32n) - 1n;
export const HASH_SEED = 0xbdd89aa982704029n;

// ---- src/support/hashing.{h,c}

export function int32hash(x: bigint): bigint {
  let a = x & M32;
  a = (a + 0x7ed55d16n + (a << 12n)) & M32;
  a = (a ^ 0xc761c23cn ^ (a >> 19n)) & M32;
  a = (a + 0x165667b1n + (a << 5n)) & M32;
  a = ((a + 0xd3a2646cn) ^ (a << 9n)) & M32;
  a = (a + 0xfd7046c5n + (a << 3n)) & M32;
  a = (a ^ 0xb55a4f09n ^ (a >> 16n)) & M32;
  return a;
}

export function int64hash(x: bigint): bigint {
  let k = x & M64;
  k = (~k + (k << 21n)) & M64;
  k ^= k >> 24n;
  k = (k + (k << 3n) + (k << 8n)) & M64;
  k ^= k >> 14n;
  k = (k + (k << 2n) + (k << 4n)) & M64;
  k ^= k >> 28n;
  k = (k + (k << 31n)) & M64;
  return k;
}

export function bswap64(x: bigint): bigint {
  let v = x & M64;
  let out = 0n;
  for (let i = 0; i < 8; i++) {
    out = (out << 8n) | (v & 0xffn);
    v >>= 8n;
  }
  return out;
}

export const bitmix = (a: bigint, b: bigint) => int64hash((a & M64) ^ bswap64(b & M64));

const rotl = (x: bigint, r: bigint) => ((x << r) | (x >> (64n - r))) & M64;

function fmix(x: bigint): bigint {
  let k = x;
  k ^= k >> 33n;
  k = (k * 0xff51afd7ed558ccdn) & M64;
  k ^= k >> 33n;
  k = (k * 0xc4ceb9fe1a85ec53n) & M64;
  k ^= k >> 33n;
  return k;
}

/** MurmurHash3_x64_128 of `data` with `seed`: its two words. */
export function murmur3x64x128(data: Uint8Array, seed: bigint): [bigint, bigint] {
  const c1 = 0x87c37b91114253d5n;
  const c2 = 0x4cf5ad432745937fn;
  let h1 = seed & M32;
  let h2 = h1;
  const n = data.length;
  const nblocks = Math.floor(n / 16);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (let i = 0; i < nblocks; i++) {
    let k1 = view.getBigUint64(16 * i, true);
    let k2 = view.getBigUint64(16 * i + 8, true);
    k1 = (k1 * c1) & M64;
    k1 = rotl(k1, 31n);
    k1 = (k1 * c2) & M64;
    h1 ^= k1;
    h1 = rotl(h1, 27n);
    h1 = (h1 + h2) & M64;
    h1 = (h1 * 5n + 0x52dce729n) & M64;
    k2 = (k2 * c2) & M64;
    k2 = rotl(k2, 33n);
    k2 = (k2 * c1) & M64;
    h2 ^= k2;
    h2 = rotl(h2, 31n);
    h2 = (h2 + h1) & M64;
    h2 = (h2 * 5n + 0x38495ab5n) & M64;
  }
  const tail = data.subarray(16 * nblocks);
  let k1 = 0n;
  let k2 = 0n;
  for (let i = tail.length - 1; i > 7; i--) k2 ^= BigInt(tail[i] as number) << BigInt(8 * (i - 8));
  if (tail.length > 8) {
    k2 = (k2 * c2) & M64;
    k2 = rotl(k2, 33n);
    k2 = (k2 * c1) & M64;
    h2 ^= k2;
  }
  for (let i = Math.min(tail.length, 8) - 1; i >= 0; i--) k1 ^= BigInt(tail[i] as number) << BigInt(8 * i);
  if (tail.length > 0) {
    k1 = (k1 * c1) & M64;
    k1 = rotl(k1, 31n);
    k1 = (k1 * c2) & M64;
    h1 ^= k1;
  }
  h1 ^= BigInt(n);
  h2 ^= BigInt(n);
  h1 = (h1 + h2) & M64;
  h2 = (h2 + h1) & M64;
  h1 = fmix(h1);
  h2 = fmix(h2);
  h1 = (h1 + h2) & M64;
  h2 = (h2 + h1) & M64;
  return [h1, h2];
}

export const memhash = (data: Uint8Array, seed = 0xcafe8881n) => murmur3x64x128(data, seed)[1];

const utf8 = (s: string) => new Uint8Array(Buffer.from(s, "utf8"));

export function symhash(name: string): bigint {
  const oid = memhash(utf8(name)) ^ 0xaaaaaaaaaaaaaaaan;
  return int64hash(-oid & M64);
}

// ---- base/hashing.jl

export function hashFinalizer(x0: bigint): bigint {
  let x = x0;
  x ^= x >> 32n;
  x = (x * 0x63652a4cd374b267n) & M64;
  x ^= x >> 33n;
  return x;
}

export const jhashUint64 = (x: bigint, h = HASH_SEED) => hashFinalizer((3n * h - x) & M64);

// ---- the type store: what a declaration must keep

/** A declared datatype: its name, the module whose build id its type name mixed in (`"C"` for one made by `jl_init_types`, so build id 0), and its parameters. */
export class Ty {
  constructor(
    readonly name: string,
    readonly module: string,
    readonly params: Value[] = [],
  ) {}
}

/** A non-type parameter or an instance: its type and how `immut_id_` sees its bytes. */
export class Val {
  constructor(
    readonly ty: Ty,
    readonly kind: "string" | "empty" | "bits" | "fields",
    readonly data: Uint8Array = new Uint8Array(),
    readonly fields: Value[] = [],
  ) {}
}

export class Sym {
  constructor(readonly name: string) {}
}

export class Mod {
  constructor(
    readonly name: string,
    readonly parent: Mod | null = null,
  ) {}
}

export type Value = Ty | Val | Sym | Mod;

/**
 * `recipe` 1.14 seeds a type name with its module's `build_id.lo` (rc1, `src/datatype.c:85`); 1.15 with
 * its module's `hash` (the nightly, from commit 8dda794eec, #65077).
 */
export class Model {
  readonly lo = new Map<string, bigint>();

  constructor(
    buildIds: Map<string, [bigint, bigint]>,
    readonly recipe = "1.14",
  ) {
    for (const [k, v] of buildIds) this.lo.set(k, v[1]);
    this.lo.set("C", 0n);
  }

  seed(module: string): bigint {
    if (module === "C") return 0n;
    if (this.recipe === "1.14") {
      const lo = this.lo.get(module);
      if (lo === undefined) throw new Error(`KeyError: '${module}'`);
      return lo;
    }
    const mod = MODULE_OF[module];
    if (mod === undefined) throw new Error(`KeyError: '${module}'`);
    return this.objectid(mod);
  }

  tnhash(t: Ty): bigint {
    return bitmix(bitmix(this.seed(t.module), symhash(t.name)), 0xa1ada1dan);
  }

  typeHash(p: Value): bigint {
    if (p instanceof Ty) return this.dtHash(p);
    const h = this.objectid(p) & M32;
    return h || 1n;
  }

  dtHash(t: Ty): bigint {
    let h = 3n;
    for (const p of t.params) h = bitmix(this.typeHash(p), h) & M32;
    h = bitmix(~this.tnhash(t) & M64, h) & M32;
    return h || 1n;
  }

  objectid(v: Value): bigint {
    if (v instanceof Ty) return this.dtHash(v);
    if (v instanceof Sym) return symhash(v.name);
    if (v instanceof Mod) {
      const parent = v.parent ? this.objectid(v.parent) : this.dtHash(MODULE);
      return bitmix(symhash(v.name), parent);
    }
    let h = this.dtHash(v.ty);
    if (v.kind === "string") return memhash(v.data, 0xedc3b677n);
    if (v.kind === "empty") return ~h & M64;
    if (v.kind === "bits") {
      const b = v.data;
      let hb: bigint;
      if (b.length === 1) {
        const byte = b[0] as number;
        hb = int32hash(BigInt(byte < 128 ? byte : byte - 256));
      } else if (b.length === 8) hb = int64hash(new DataView(b.buffer, b.byteOffset, 8).getBigUint64(0, true));
      else hb = memhash(b);
      return hb ^ h;
    }
    for (const f of v.fields) h = bitmix(h, this.objectid(f));
    return h;
  }

  /** `hash(v)`, or null for a string, which hashes by content, not modelled. */
  hash(v: Value): bigint | null {
    if (v instanceof Ty) return jhashUint64(this.dtHash(v)); // hashing.jl:45, through jl_type_hash
    if (v instanceof Sym) return this.objectid(v); // hash(::Symbol) is its objectid
    if (v instanceof Val && v.kind === "string") return null;
    return jhashUint64(this.objectid(v)); // hashing.jl:46
  }

  dictOrder(keys: Value[]): Value[] {
    const sz = 16n;
    const slots: (Value | null)[] = new Array(16).fill(null);
    for (const k of keys) {
      let i = (this.hash(k) as bigint) & (sz - 1n);
      while (slots[Number(i)] !== null) i = (i + 1n) & (sz - 1n);
      slots[Number(i)] = k;
    }
    return slots.filter((k): k is Value => k !== null);
  }
}

function i64(x: bigint): Uint8Array {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigInt64(0, x, true);
  return b;
}

function f64(x: number): Uint8Array {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setFloat64(0, x, true);
  return b;
}

const cat = (...parts: Uint8Array[]) => new Uint8Array(Buffer.concat(parts));

// Core, made by jl_init_types (src/jltypes.c), so type-name build id 0:
export const [ANY, INT64, BOOL, UINT8, STRING, SYMBOL, NOTHING, MODULE, DATATYPE] = [
  "Any",
  "Int64",
  "Bool",
  "UInt8",
  "String",
  "Symbol",
  "Nothing",
  "Module",
  "DataType",
].map((n) => new Ty(n, "C")) as [Ty, Ty, Ty, Ty, Ty, Ty, Ty, Ty, Ty];
// Core, declared in base/boot.jl:265-284 after Core exists:
export const [FLOAT64, CHAR, INT8, INT128] = ["Float64", "Char", "Int8", "Int128"].map((n) => new Ty(n, "Core")) as [Ty, Ty, Ty, Ty];

const CORE_MOD = new Mod("Core");
const CPU = new Val(new Ty("AddrSpace", "C", [CORE_MOD]), "bits", new Uint8Array([0])); // Core.CPU, src/jltypes.c:3828
const MEMORY_UINT8 = new Ty("GenericMemory", "C", [new Sym("not_atomic"), UINT8, CPU]);

const ONE = new Val(INT64, "bits", i64(1n));
const [MAIN_P, MAIN_S, MAIN_R, MAIN_W] = ["P", "S", "R", "W"].map((n) => new Ty(n, "Main")) as [Ty, Ty, Ty, Ty];
const MAIN_PP_INT = new Ty("PP", "Main", [INT64]);
const A_P = new Ty("P", "A");
const A_Q = new Ty("Q", "A");

export const TYPES: Record<string, Ty> = {
  Any: ANY,
  Int64: INT64,
  Bool: BOOL,
  UInt8: UINT8,
  String: STRING,
  Symbol: SYMBOL,
  Nothing: NOTHING,
  Module: MODULE,
  DataType: DATATYPE,
  Float64: FLOAT64,
  Char: CHAR,
  Int8: INT8,
  Int128: INT128,
  "Vector{Int64}": new Ty("Array", "C", [INT64, ONE]),
  "Tuple{Int64,Int64}": new Ty("Tuple", "C", [INT64, INT64]),
  "Tuple{}": new Ty("Tuple", "C"),
  "Memory{UInt8}": MEMORY_UINT8,
  "Dict{Int64,Int64}": new Ty("Dict", "Base", [INT64, INT64]),
  "Base.RefValue{Int64}": new Ty("RefValue", "Base", [INT64]),
  IOBuffer: new Ty("GenericIOBuffer", "Base", [MEMORY_UINT8]),
  "Base.OneTo{Int64}": new Ty("OneTo", "Base", [INT64]),
  "Base.Order.ForwardOrdering": new Ty("ForwardOrdering", "Base.Order"),
  "Main.P": MAIN_P,
  "Main.S": MAIN_S,
  "Main.R": MAIN_R,
  "Main.W": MAIN_W,
  "Main.PP{Int64}": MAIN_PP_INT,
  "A.P": A_P,
  "A.Q": A_Q,
};
export const INSTANCES: Record<string, Value> = {
  "Main.P(1)": new Val(MAIN_P, "bits", i64(1n)),
  "Main.P(-7)": new Val(MAIN_P, "bits", i64(-7n)),
  "Main.S()": new Val(MAIN_S, "empty"),
  "Main.R(1,2.5)": new Val(MAIN_R, "bits", cat(i64(1n), f64(2.5))),
  'Main.W("abc")': new Val(MAIN_W, "fields", undefined, [new Val(STRING, "string", utf8("abc"))]),
  "Main.PP{Int64}(3)": new Val(MAIN_PP_INT, "bits", i64(3n)),
  "A.P(1)": new Val(A_P, "bits", i64(1n)),
  "A.Q()": new Val(A_Q, "empty"),
  "Symbol(:abc)": new Sym("abc"),
  'String("abc")': new Val(STRING, "string", utf8("abc")),
};
const MAIN_MOD = new Mod("Main");
const BASE_MOD = new Mod("Base", MAIN_MOD);
export const MODULES: Record<string, Mod> = { Core: CORE_MOD, Base: BASE_MOD, Main: MAIN_MOD, A: new Mod("A", MAIN_MOD) };
const MODULE_OF: Record<string, Mod> = { ...MODULES, "Base.Order": new Mod("Order", BASE_MOD) };
const ONE_TO_SIX = ["1", "2", "3", "4", "5", "6"];
const DICTS: Record<string, [Value[], string[]]> = {
  types: [
    [INT64, STRING, BOOL, FLOAT64],
    ["Int64", "String", "Bool", "Float64"],
  ],
  mixed: [
    [MAIN_S, A_Q, MAIN_P, INT64, A_P],
    ["S", "Main.A.Q", "P", "Int64", "Main.A.P"],
  ],
  "Main.P": [ONE_TO_SIX.map((i) => new Val(MAIN_P, "bits", i64(BigInt(i)))), ONE_TO_SIX],
  "A.P": [ONE_TO_SIX.map((i) => new Val(A_P, "bits", i64(BigInt(i)))), ONE_TO_SIX],
};

/** Python's `str.split()`: on runs of whitespace, none at either end. */
const words = (s: string) => s.split(/\s+/).filter((w) => w !== "");

/** A file's lines with their ends, as Python's iteration over an open file gives them. */
const fileLines = (path: string) => readFileSync(path, "utf8").replaceAll("\r\n", "\n").split(/(?<=\n)/).filter((l) => l !== "");

/** Python's `int(text)`. */
const pyInt = (text: string, base = 10) => {
  const t = text.trim().replaceAll("_", "");
  if (base === 16) return BigInt(/^[+-]?0x/i.test(t) ? t : `0x${t}`);
  return BigInt(t);
};

const label = (names: string[], keys: Value[], k: Value) => names[keys.indexOf(k)] as string;

/** Checks one run of typehash_probe.jl against the model, printing a summary and each value that differs; returns how many differ. */
export function check(path: string): number {
  const buildIds = new Map<string, [bigint, bigint]>();
  const rows: [string, string, bigint, bigint][] = [];
  const dicts: Record<string, string[]> = {};
  let recipe = "1.14";
  for (const line of fileLines(path)) {
    const w = words(line);
    if (w.length === 0) throw new Error("IndexError: list index out of range");
    const [w0, w1, w2, w3] = w as [string, string, string, string];
    if (w0 === "version") recipe = w1.startsWith("1.14") ? "1.14" : "1.15";
    else if (w0 === "build_id") buildIds.set(w1, [pyInt(w2, 16), pyInt(w3, 16)]);
    else if (w0 === "type" || w0 === "inst" || w0 === "module") rows.push([w0, w1, pyInt(w2.split("=")[1] as string), pyInt(w3.split("=")[1] as string)]);
    else if (w0 === "dict") {
      const rest = (/^\s*\S+\s+\S+\s+([\s\S]*)$/.exec(line)?.[1] ?? "").trim();
      const items = rest.slice(rest.indexOf("[") + 1, rest.lastIndexOf("]"));
      dicts[w1] = items.split(",").map((s) => s.trim());
    }
  }
  const m = new Model(buildIds, recipe);
  let ok = 0;
  let bad = 0;
  const fails: string[] = [];
  const tables: Record<string, Record<string, Value>> = { type: TYPES, inst: INSTANCES, module: MODULES };
  for (const [kind, name, oid, h] of rows) {
    const v = tables[kind]?.[name];
    if (v === undefined) throw new Error(`KeyError: '${name}'`);
    const gotOid = m.objectid(v);
    const gotH = m.hash(v);
    for (const [what, want, got] of [
      ["objectid", oid, gotOid],
      ["hash", h, gotH],
    ] as [string, bigint, bigint | null][]) {
      if (got === null) continue;
      if (got === want) ok++;
      else {
        bad++;
        fails.push(`  ${kind} ${name} ${what}: rc1 ${want} model ${got}`);
      }
    }
  }
  for (const [name, [keys, names]] of Object.entries(DICTS)) {
    const order = m.dictOrder(keys).map((k) => label(names, keys, k));
    const rc = dicts[name];
    if (rc === undefined) throw new Error(`KeyError: '${name}'`);
    if (order.length === rc.length && order.every((o, i) => o === rc[i])) ok++;
    else {
      bad++;
      fails.push(`  dict ${name}: rc1 ${pyValue(rc)} model ${pyValue(order)}`);
    }
  }
  const a = buildIds.get("A");
  if (a === undefined) throw new Error("KeyError: 'A'");
  writeOut(`${path}: recipe ${recipe}: ${ok} of ${ok + bad} values match (A's build id lo 0x${a[1].toString(16).padStart(16, "0")})\n`);
  for (const f of fails) writeOut(`${f}\n`);
  return bad;
}

/**
 * RFC 09's review ran `reviews/09/probes/typehash.jl` (`review/rfc-09` `f6b81e5`) on two builds: rc1 and
 * a local 1.14 build with other build ids. Check each block's `hash` lines and type-keyed `Dict` order
 * with that block's own three ids.
 */
export function checkRfc09(path: string): number {
  const blocks = readFileSync(path, "utf8")
    .replaceAll("\r\n", "\n")
    .split("\n\n")
    .filter((b) => b.trim() !== "");
  let bad = 0;
  for (const b of blocks) {
    const lines = b.trim().split("\n");
    const head = lines[0] as string;
    const w = words(lines[1] ?? "");
    const ids = new Map<string, [bigint, bigint]>([
      [w[1] as string, [0n, pyInt(w[2] as string, 16)]],
      [w[3] as string, [0n, pyInt(w[4] as string, 16)]],
      [w[5] as string, [0n, pyInt(w[6] as string, 16)]],
    ]);
    const m = new Model(ids, head.includes("(master)") ? "1.15" : "1.14");
    let ok = 0;
    let n = 0;
    for (const line of lines.slice(2)) {
      if (line.includes(" hash ")) {
        const parts = line.split(" hash ");
        if (parts.length !== 2) throw new Error("ValueError: too many values to unpack");
        const name = (parts[0] as string).trim().replace("Int64, Int64", "Int64,Int64");
        const h = parts[1] as string;
        const t = TYPES[name];
        if (t === undefined) throw new Error(`KeyError: '${name}'`);
        n++;
        if (m.hash(t) === pyInt(h)) ok++;
        else writeOut(`  ${head} ${name}: rc1 ${h} model ${m.hash(t)}\n`);
      } else if (line.startsWith("Dict{DataType")) {
        const rc = line
          .slice(line.indexOf("(") + 1, line.lastIndexOf(")"))
          .split(",")
          .map((s) => (s.split(" => ")[0] as string).trim());
        const keys = [INT64, STRING, BOOL, FLOAT64];
        const names = ["Int64", "String", "Bool", "Float64"];
        const order = m.dictOrder(keys).map((k) => label(names, keys, k));
        n++;
        const same = order.length === rc.length && order.every((o, i) => o === rc[i]);
        if (same) ok++;
        else writeOut(`  ${head} Dict order: rc1 ${pyValue(rc)} model ${pyValue(order)}\n`);
      }
    }
    writeOut(`${path} [${head}]: recipe ${m.recipe}: ${ok} of ${n} values match\n`);
    bad += n - ok;
  }
  return bad;
}

export function main(args: string[]): number {
  if (args[0] === "--rfc09") return args.slice(1).reduce((sum, p) => sum + checkRfc09(p), 0) ? 1 : 0;
  return args.reduce((sum, p) => sum + check(p), 0) ? 1 : 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
