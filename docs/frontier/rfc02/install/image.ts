// Read the unambiguous, numbered part of the exporter's notation.
// The checker still has to reduce dispatch and the code of every method.
export function entries(image: string) {
  const blocks = new Map(image.split("\n\n").map(block => [
    /^(\S+) = record \{/m.exec(block)?.[1], block,
  ]));
  const ids = new Map([...image.matchAll(/^typeof⟨(.+?)⟩ = named (\d+) empty$/gm)]
    .map(m => [m[1]!, Number(m[2])]));
  const bodies = new Map<string, Entry>();
  for (const [, decl, i] of image.matchAll(/^  adds (\S+?),? +-- (\d+)$/gm)) {
    const block = blocks.get(decl);
    if (!block?.includes("body = some")) continue;
    const fn = /sig = .*?\(typ typeof⟨([^⟩]+)⟩\)/.exec(block)?.[1];
    const [, name, home] = /name = '([^']+)'; home = (\d+);/.exec(block)!;
    const args = /nargs = (\d+); isva = (\w+); statics = \[([^\]]*)\]/.exec(block)!;
    const slots = block.match(/slots = \[([^\]]*)\]/)?.[1]?.match(/'[^']*'/g)?.length ?? 0;
    const code = [...block.slice(block.indexOf("code = ["), block.indexOf("lines = ["))
      .matchAll(/^      (.*?),?  -- (\d+)$/gm)].map(m => m[1]!);
    const vector = /sig = .*typ \(named Array′ \(more \(typ Int64\) \(more \(bits Int64 1\) empty\)\)\)/.test(block);
    bodies.set(decl!, { name: name!, home: Number(home), decl: decl!, event: Number(i), slots, code, vector,
      arity: Number(args[1]) - 1, vararg: args[2] !== "false", statics: args[3]!.trim(),
      fn, id: fn ? ids.get(fn) : undefined });
  }
  return { ids, bodies };
}
export type Entry = {
  name: string; home: number; decl: string; event: number; slots: number; arity: number; code: string[];
  vector: boolean; vararg: boolean; statics: string; fn?: string; id?: number;
};
export type Method = Entry & { tag: string; method: string; types: string; id: number; word: string };
export type Binding = { name: string; home: number; tag: string; word: string; value: string };

// Extra word instructions can enter the image with a new Base method.
// The proof of each expression lives with the other primitives.
export const operations = [
  { name: "neg_int", word: "NegInt", arity: 1, answer: "Int(0u64.wrapping_sub(a))" },
  { name: "or_int", word: "OrInt", arity: 2, answer: "Int(a | b)" },
  { name: "xor_int", word: "XorInt", arity: 2, answer: "Int(a ^ b)" },
  { name: "sle_int", word: "SleInt", arity: 2,
    answer: "Bool(a.wrapping_add(1u64 << 63) <= b.wrapping_add(1u64 << 63))" },
];

export function registry(image: string, list: string) {
  const { ids, bodies } = entries(image);
  const words = new Map<string,string>();
  const methods: Method[] = [];
  for (const line of list.trim().split("\n")) {
    if (line.startsWith("#")) continue;
    const [tag, method, types, decl] = line.split("\t");
    const m = bodies.get(decl!);
    if (!tag || !method || !m?.id || !types) throw Error("missing function body for " + line);
    if (!/^(i|ii|b)$/.test(types) || m.arity !== types.length || m.vararg || m.slots <= m.arity)
      throw Error("unsupported call shape for " + decl);
    if (m.statics && (m.statics.includes(",") || !types.startsWith("i")))
      throw Error("unsupported static parameters for " + decl);
    const value = "fn " + m.id;
    const word = words.get(value) ?? tag;
    if (methods.some(x => x.tag === tag || x.method === method || (x.word === word && x.types === types)))
      throw Error("duplicate tag or call for " + line);
    words.set(value, word);
    methods.push({ ...m, id: m.id, tag, method, types, word });
  }

  // Intrinsics have handwritten implementations. Their numbers come from the image.
  const intrinsics = new Map([...image.matchAll(/^  means \d+ '([^']+)' \(constant \(some \(bits IntrinsicFunction (\d+)\)/gm)]
    .map(m => [m[1]!, "intr " + m[2]]));
  const other = new Map(Object.entries({ "===": "Egal", ">>": "Shift", add_int: "AddInt", sub_int: "SubInt",
    slt_int: "SltInt", not_int: "NotInt", mul_int: "MulInt", and_int: "AndInt" }));
  const globals = new Map<string,Binding>();
  for (const op of operations) other.set(op.name, op.word);
  for (const m of methods) for (const s of m.code) {
    for (const [, mod, name] of s.matchAll(/global (\d+) '([^']+)'/g)) {
      const key = mod + " " + name;
      if (globals.has(key)) continue;
      const home = Number(mod);
      const local = methods.find(x => x.home === home && x.name === name);
      const id = local?.id ?? ids.get(name!);
      const value = (id && "fn " + id) || intrinsics.get(name!);
      const word = value && (words.get(value) ?? other.get(name!));
      if (!word || !value) throw Error(m.decl + ": no Word for global " + key);
      words.set(value, word);
      const tag = (home === 2 && ["==", "<"].includes(name!) ? "Main" :
        home > 2 || [...globals.values()].some(g => g.tag === word) ? "Mod" + mod : "") + word;
      globals.set(key, { name: name!, home, word, tag, value });
    }
  }
  return { methods, words, globals };
}
export type Registry = ReturnType<typeof registry>;
