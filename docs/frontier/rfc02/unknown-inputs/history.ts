// Give every allocation a different probe Ref. Record how to prove each
// lookup after every subsequent operation, also on the older of two objects.
import { fail } from "./terms";

type ObjectInfo = { prev: string; size: string; ty: string; loc: string; xs: string[]; has: string; probes?: string[] };
export type History = { value: string; objects?: ObjectInfo[] };
const list = (xs: string[]) => xs.length ? `[ ${xs.join(", ")} ]` : "[]";
const describe = (p: ObjectInfo) => `${p.ty} ${p.loc} ${p.probes ? list(p.xs) : "(fields " + list(p.xs) + ")"}`;
const old = (log: string) => log === "[]" ? "w" : `(replay w ${log})`;
const found = (p: ObjectInfo, log: string) => `${describe(p)} ${old(log)}.heap ${p.has}`;

// In the general case xs and probes describe cells. The common word-only
// case keeps its shorter history and the original public equations.
export function allocate(m: History, ty: string, size: string, xs: string[], probes?: string[]) {
  const w = old(m.value), loc = `(fresh ${w} ${size})`;
  const prev = m.objects ?? [];
  if (prev.length >= 2) fail("more than two allocations between loop heads on one path");
  const rewrite = (field: string, replay: boolean) => field.replace(/\blocal[AB]\b/g, key => {
    const i = key === "localA" ? 0 : 1;
    if (!prev[i]) return fail("field refers to an object not yet allocated");
    return replay ? `(earlier ps ${prev.length - 1 - i})` : prev[i].loc + ".p";
  });
  const birth = probes ? `birth_cells ${ty} ${size} (λ ps. ${rewrite(list(xs), true)})` : `birth ${ty} ${size} ${list(xs)}`;
  if (probes) xs = xs.map(x => rewrite(x, false));
  const has = `(${probes ? "born_cells" : "born"} ${w} ${ty} ${size} ${list(xs)})`;
  const objects = prev.map(p => ({ ...p,
    has: `(${probes ? "across_cells" : "across_birth"} ${found(p, m.value)} ${ty} ${loc} ${list(xs)} (consecutive ${p.prev} ${p.size} ${size}))`,
  }));
  objects.push({ prev: w, size, ty, loc, xs, has, probes });
  return { objects, value: `(${birth} ∷ ${m.value})` };
}

export function lookup(m: History, key: string, j: number) {
  const index = ["localA", "localB"].indexOf(key);
  const p = m.objects?.[index];
  if (!p || !p.xs[j]) fail(`no known cell at field ${j} of ${key}`);
  return { value: p.xs[j], probe: p.probes?.[j], proof: `(field_at ${found(p, m.value)} ${j})` };
}

export function store(m: History, key: string, j: number, x: string) {
  const index = ["localA", "localB"].indexOf(key);
  const p = m.objects?.[index];
  if (!p || !p.xs[j]) fail(`write outside the initialized fields of ${key}`);
  if (p.probes) fail("write to an object with general fields");
  const objects = m.objects!.map((q, i) => {
    if (i === index) {
      const xs = [...p.xs];
      xs[j] = x;
      return { ...p, xs, has: `(changed ${found(p, m.value)} ${j} ${x})` };
    }
    const [a, b] = m.objects!;
    const d = `consecutive ${a!.prev} ${a!.size} ${b!.size}`;
    const apart = i < index ? `(${d})` : `(λ e. ${d} (sym e))`;
    return { ...q, has: `(across_write ${found(q, m.value)} ${describe(p)} ${p.has} ${j} ${x} ${apart})` };
  });
  return { objects, value: `(edit ${objects.length - 1 - index} ${j} ${x} ∷ ${m.value})` };
}
