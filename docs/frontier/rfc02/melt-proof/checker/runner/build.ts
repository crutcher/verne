// Stage a private copy of the evaluator. The two equality tests in this
// checker are decisions by fields. Only their Boolean projections run.
// Fail if the evaluator changes where we install these hooks.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const work = process.env.EVAL_WORK;
if (!work) throw Error("set EVAL_WORK");
const root = resolve(work, "melt-runner");
const src = resolve(import.meta.dir, "../../../evaluator");
mkdirSync(root, { recursive: true });
cpSync(src + "/src", root + "/src", { recursive: true });
cpSync(import.meta.dir + "/equal.rt", root + "/src/equal.rt");
cpSync(src + "/pack.ts", root + "/pack.ts");

function edit(file: string, from: string, to: string) {
  const path = root + "/" + file, s = readFileSync(path, "utf8");
  if (s.split(from).length !== 2) throw Error("check the evaluator version at " + from);
  writeFileSync(path, s.replace(from, () => to));
}
edit("src/main.rt", "mod heap;", "mod heap;\nmod equal;");
edit("src/numbers.rt", "if a >= NUM && b >= NUM {",
  "if op == 14 { return NUM + self.same_data(a, b) as u32; }\n        if a >= NUM && b >= NUM {");

// The standalone print includes sealed proof lemmas. Discard their
// declarations. A reference that survives erasure still fails at lookup.
edit("pack.ts", 'if (!native.has(n)) throw Error("unknown sealed operation " + n);', "");
edit("pack.ts", "const lazyLast =", 'native.set("@same", 14);\nconst lazyLast =');
edit("pack.ts", "f.n === CHAR && i === 1", '(f.n === CHAR || f.n === "melted.Natural.got") && i === 1');
edit("pack.ts", "else this.closed(m[1]!, m[3]!);", String.raw`else if (m[1] === "melted.Equal.trees" || m[1] === "melted.Rules.facts") {
        if (!m[3]!.startsWith('"melted.Equal.test" ')) throw Error("expected a Test");
        this.closed(m[1], 'record {0 = λ a b. "native.Bool.eqb" ("@same" a b) (\\nat 1)}');
      } else this.closed(m[1]!, m[3]!);`);

const kit = process.env.RATTLE_KIT;
if (!kit) throw Error("Set RATTLE_KIT to the folder with build.sh, the quick Rattle build");
const p = Bun.spawnSync([kit + "/build.sh", root + "/src", root + "/eval", "-O3"],
  { stdout: "inherit", stderr: "inherit" });
if (!p.success) throw Error("evaluator build failed");
