// Read the method events of the same export that the stackless proofs import.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { entries, registry } from "../../install/image";

export const root = resolve(import.meta.dir, "..");
export function read(path: string) {
  return readFileSync(resolve(root, path), "utf8");
}
const image = read("../stackless/basis/src/ProgramsImage.antt");
const { ids: functions, bodies: exported } = entries(image);
const installed = registry(image, read("../stackless/methods.tsv"));

export function globalWord(name: string, home?: number) {
  const binding = installed.globals.get(home + " " + name);
  const id = binding?.value.startsWith("fn ") ? Number(binding.value.slice(3)) : functions.get(name);
  const tag = id && (installed.words.get("fn " + id) ?? (["length", "<="].includes(name) ? "Func" : undefined));
  if (!id || !tag) throw Error(`no Word for global ${name}`);
  return { id, tag };
}

export type Body = {
  name: string; home: number; decl: string; event: number; slots: number; arity: number;
  code: string[]; method?: string; tag?: string; vector: boolean;
};
export const world = Number([...image.matchAll(/^  adds \S+?,? +-- (\d+)$/gm)].at(-1)![1]) + 1;
export const bodies: Body[] = [...exported.values()].map(m =>
  installed.methods.find(b => b.event === m.event) ?? m);

export function select(name: string) {
  const found = bodies.filter(b => b.name === name && b.home === 2);
  if (found.length !== 1) throw Error(`${name}: expected one method in Main, got ${found.length}`);
  return found[0]!;
}

// A supplied Julia function must lower to this method in the image. This
// comparison checks the source link. The proofs start at the exported body.
export function compare(methods: Pick<Body, "name" | "arity" | "slots" | "code" | "vector">[], source: string) {
  const result = Bun.spawnSync([process.env.JULIA || process.env.HOME + "/.local/opt/julia-1.14.0-rc1/bin/julia", "-O1", "--startup-file=no", "--threads=1",
    resolve(root, "tools/lower.jl"), source, ...methods.map(m => `${m.name}/${m.vector ? "vector" : m.arity}`)]);
  if (!result.success) throw Error(result.stderr.toString());
  const actual = result.stdout.toString().trimEnd().split("\n");
  const expected = methods.flatMap(m => [`${m.name} ${m.slots}`, ...m.code]);
  const mismatch = expected.findIndex((s, i) => s !== actual[i]);
  const i = mismatch < 0 ? expected.length : mismatch;
  if (expected.length !== actual.length || mismatch >= 0)
    throw Error(`Julia lowering differs from this image at row ${i + 1}. Expected ${expected[i]}, got ${actual[i]}`);
}
