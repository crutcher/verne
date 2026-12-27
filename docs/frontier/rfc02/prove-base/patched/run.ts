#!/usr/bin/env bun
// The proof about the patched `nextpow` of nextpow.jl. All commands need only `bun`, the checker and, where said, rc1.
//   bun run.ts check      every proof here from nothing, on the image with the patch
//   bun run.ts mutants    planted mistakes in the method: for each, a new image from rc1; the proof has to fail, and the claim has to be refutable (rc1, 3 min)
//   bun run.ts same       rc1's own text, put in the way that the patch is, gives the image of `antt/src` again (rc1)
//   bun run.ts export     writes src/Image.antt from nextpow.jl (rc1)
//   bun run.ts edges      rc1 with the patch against the kernel: primitives and whole runs, computed by the checker (rc1)
//   bun run.ts paths      writes src/NextpowPaths.antt again, with antt/paths.py
//   bun run.ts source REPO COMMIT      is nextpow.jl the method that this commit of Julia has?
import { $ } from "bun";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";

const here = import.meta.dir, base = join(here, "../antt"), cache = join(here, ".cache");
const julia = process.env.JULIA ?? join(homedir(), ".local/opt/julia-1.14.0-rc1/bin/julia");
mkdirSync(cache, { recursive: true });

// The modules of `antt/src` that the proof stands on. They are used as they are; only the image differs.
const SHARED = ["Words", "Kernel", "Statements", "Run", "Local", "Forget", "Logic", "Fast", "IsqrtNum", "Gcd", "Mod", "NextpowNum"];
const OWN = ["Image", "Statement", "NextpowPaths", "Nextpow"];

const WORDS = [...readFileSync(join(base, "src/Words.antt"), "utf8").matchAll(/^unfoldable pub (\w+) :/gm)].map((m) => m[1]);

/** The planted mistakes: what is changed, an x on which the claim is then wrong, and which part of the claim and what happens instead.
 *  `end` is 1 for a value and 2 + T for an exception of type T (18 DomainError, 19 OverflowError). */
const MUTANTS = [
  { name: "unpatched", from: "", to: "", x: "4611686018427387905", part: "large", end: 1, says: "rc1's own method, x = 2^62 + 1: a value comes back" },
  { name: "strict", from: "p2 >= x ||", to: "p2 > x ||", x: "4", part: "fits", end: 21, says: "`p2 > x`, x = 4: an OverflowError" },
  { name: "wrong_error", from: "throw(OverflowError(\"result is beyond the range of type of `x`\"))", to: "throw(DomainError(x, \"result is beyond the range of type of `x`\"))", x: "4611686018427387905", part: "large", end: 20, says: "a DomainError where the OverflowError belongs, x = 2^62 + 1" },
  { name: "zero", from: "x <= 0 &&", to: "x < 0 &&", x: "0", part: "negative", end: 1, says: "`x < 0` as the first test, x = 0: a value comes back" },
];
/** A proof that the claim is false on the image of a mutant. */
function wrong(m: (typeof MUTANTS)[number]): string {
  const call = `[ nextpow_fn, i64 2, i64 ${m.x} ]`, run = `at 1000 (start image ${call})`;
  const refuted = {
    large: `not_thrown ${call} OverflowError 1000 ${m.end - 1} ((c ${m.x} omega).2 (rw (int_low ${m.x} omega) (of_nat-<.1 omega))) happens`,
    fits: `not_returned ${call} _ 1000 ${m.end - 1} ((c ${m.x} omega).1 (rw (int_low ${m.x} omega) (of_nat-<.1 omega)) (rw (int_low ${m.x} omega) (of_nat-≤.1 omega))).2 happens`,
    negative: `not_thrown ${call} DomainError 1000 ${m.end - 1} ((c ${m.x} omega).0 (rw (int_low ${m.x} omega) (of_nat-≤.1 omega))) happens`,
  }[m.part];
  return `from Prim.Native.Nat use ℕ
from native.Int use of_nat-<, of_nat-≤
from std.List use [], ◌∷◌
from std.Path use refl, ◌≡◌
from base.Ends use ended, not_returned, not_thrown
from base.Image use image, nextpow_fn
from base.Kernel use start
from base.Mod use int_low
from base.Run use at
from base.Statement use DomainError, Nextpow_patched, OverflowError
from base.Statements use i64
from base.Words use ${WORDS.join(", ")}

happens : ended (${run}) ≡ ${m.end}
unfolding ${WORDS.join(" ")}
happens = refl
pub claim_is_false : Nextpow_patched → ⊥
claim_is_false c = absurd (omega (${refuted}))
`;
}

/** A project of its own in .cache, with this image. */
function project(name: string, image = join(here, "src/Image.antt")): string {
  const d = join(cache, name);
  rmSync(d, { recursive: true, force: true });
  mkdirSync(join(d, "src"), { recursive: true });
  for (const m of SHARED) cpSync(join(base, `src/${m}.antt`), join(d, `src/${m}.antt`));
  for (const m of OWN) if (existsSync(join(here, `src/${m}.antt`))) cpSync(join(here, `src/${m}.antt`), join(d, `src/${m}.antt`));
  cpSync(image, join(d, "src/Image.antt"));
  for (const f of ["run.sh", "look.sh", "paths.py", "short.py"]) cpSync(join(base, f), join(d, f));
  cpSync(join(base, "look"), join(d, "look"), { recursive: true });
  const all = readdirSync(join(d, "src")).map((f) => f.replace(".antt", "")).filter((m) => m !== "Lib");
  writeFileSync(join(d, "src/Lib.antt"), all.map((m) => `pub mod ${m}\n`).join(""));
  return d;
}
async function antt(d: string, ...args: string[]) {
  const r = await $`timeout 280 ./run.sh ${args}`.cwd(d).nothrow().quiet();
  return { code: r.exitCode, text: r.stdout.toString() + r.stderr.toString() };
}
/** The image of rc1 with the methods of `jl` in place. A second file gets rc1's answers. */
async function image(jl: string, out: string, edges?: string) {
  const r = await $`nice -n 19 timeout 600 ${julia} -O1 --startup-file=no ../export/export.jl ${edges ? [out, edges] : [out]}`
    .cwd(here).env({ ...process.env, PATCH: jl }).nothrow().quiet();
  if (r.exitCode !== 0) throw new Error(`${basename(jl)}: ${r.stderr.toString().slice(0, 2000)}`);
}
const method = (text: string) => {
  const m = text.match(/^function nextpow\(a::Real, x::Real\)\n[\s\S]*?^end\n/m);
  if (!m) throw new Error("no nextpow in this text");
  return m[0];
};
const rc1Text = () => method(readFileSync(join(julia, "../../share/julia/base/intfuncs.jl"), "utf8"));
const patched = () => readFileSync(join(here, "nextpow.jl"), "utf8");
const uncommented = (f: string) => readFileSync(f, "utf8").split("\n").filter((l) => !l.startsWith("-- ")).join("\n");

const verdict = (ok: boolean, text: string) => { console.log(`${ok ? "ok  " : "BAD "} ${text}`); if (!ok) process.exitCode = 1; };

const commands: Record<string, (...a: string[]) => Promise<void>> = {
  async check() {
    const r = await antt(project("check"), "check", "--no-cache", "src");
    console.log(r.text.trim().split("\n").slice(r.code === 0 ? -1 : -40).join("\n"));
    verdict(r.code === 0, `the theorem about the patched nextpow, exit ${r.code}`);
  },
  async export() { await image(join(here, "nextpow.jl"), join(here, "src/Image.antt")); },
  async same() {
    const jl = join(cache, "rc1.jl"), out = join(cache, "ImageRc1.antt");
    writeFileSync(jl, rc1Text());
    await image(jl, out);
    verdict(uncommented(out) === uncommented(join(base, "src/Image.antt")), "rc1's own nextpow, evaluated into Base: the image is that of antt/src, but for comments");
  },
  async edges() {
    const out = join(cache, "ImageAgain.antt"), e = join(cache, "Edges.antt");
    await image(join(here, "nextpow.jl"), out, e);
    verdict(readFileSync(out, "utf8") === readFileSync(join(here, "src/Image.antt"), "utf8"), "src/Image.antt is what rc1 gives now");
    const d = project("edges");
    cpSync(e, join(d, "src/Edges.antt"));
    writeFileSync(join(d, "src/Lib.antt"), "pub mod Words\npub mod Kernel\npub mod Image\npub mod Edges\n");
    const r = await antt(d, "check", "--no-cache", "src/Edges.antt"), n = (readFileSync(e, "utf8").match(/ -- nextpow/g) ?? []).length;
    console.log(r.text.trim().split("\n").at(-1));
    verdict(r.code === 0, `rc1 and the kernel agree, on ${n} runs of the patched nextpow among others`);
  },
  async paths() {
    const d = project("paths");
    await $`nice -n 19 timeout 280 ./paths.py -j 2 Nextpow x ${"[ nextpow_fn, int 0 2, int 0 x ]"}`.cwd(d);
    cpSync(join(d, "src/NextpowPaths.antt"), join(here, "src/NextpowPaths.antt"));
  },
  async mutants() {
    for (const m of MUTANTS) {
      const jl = join(cache, `mutant_${m.name}.jl`), out = join(cache, `Image_${m.name}.antt`);
      if (m.from && patched().split(m.from).length !== 2) throw new Error(`${m.name}: its place isn't in nextpow.jl, or not once`);
      writeFileSync(jl, m.from ? patched().replace(m.from, () => m.to) : rc1Text());
      await image(jl, out);
      const d = project(`mutant_${m.name}`, out);
      const proof = await antt(d, "check", "src/Nextpow.antt"), paths = await antt(d, "check", "src/NextpowPaths.antt");
      const refused = [...(paths.text + proof.text).matchAll(/\(in `(\w+)`\)|: in `(\w+)`/g)].map((r) => r[1] ?? r[2]);
      verdict(proof.code === 1, `${m.name}: the proof is refused (exit ${proof.code}), at ${[...new Set(refused)].join(", ")}`);
      cpSync(join(here, "mutants/Ends.antt"), join(d, "src/Ends.antt"));
      writeFileSync(join(d, "src/Wrong.antt"), wrong(m));
      writeFileSync(join(d, "src/Lib.antt"), readFileSync(join(d, "src/Lib.antt"), "utf8") + "pub mod Ends\npub mod Wrong\n");
      const no = await antt(d, "check", "src/Wrong.antt");
      if (no.code !== 0) console.log(no.text.slice(0, 3000));
      verdict(no.code === 0, `${m.name}: AnTT proves that the claim is false there (${m.says})`);
    }
  },
  async source(repo, commit) {
    const t = await $`git -C ${repo} show ${commit}:base/intfuncs.jl`.text();
    verdict(method(t) === patched(), `nextpow.jl is the method of ${commit}`);
  },
};
const [name = "check", ...rest] = process.argv.slice(2);
if (!commands[name]) throw new Error(`no command ${name}`);
await commands[name](...rest);
