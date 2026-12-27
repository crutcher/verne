// Export two complete replay cursors and check both sides of each cut.
// The text conversion is untrusted. The final proof checks the decoded
// terms against the actual prefixes and composes with the suffix proofs.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const work = process.env.EVAL_WORK;
if (!work) throw Error("Set EVAL_WORK to a scratch directory.");
const root = mkdtempSync(join(work, "include-"));
const src = join(root, "src");
mkdirSync(src);
const own = import.meta.dir;
const project = JSON.parse(readFileSync(join(own, "antt-project.json"), "utf8"));
project.name = "bridge";
project.mounts.own = own;
for (const [name, path] of Object.entries<string>(project.mounts))
    project.mounts[name] = resolve(own, path);
writeFileSync(join(root, "antt-project.json"), JSON.stringify(project, null, 2));

const antt = process.env.ANTT ?? "antt";
function check(args: string[]): string {
    const p = Bun.spawnSync(["timeout", "-k", "2s", "114s", antt, ...args], {
        cwd: root, stdout: "pipe", stderr: "pipe",
    });
    if (!p.success) {
        throw Error(args.join(" ") + "\n" + p.stderr.toString().slice(0, 1200) +
                    "\n" + p.stdout.toString().slice(0, 1200));
    }
    return args[0] === "nf" ? p.stdout.toString() : p.stdout.toString() + p.stderr.toString();
}
function moduleFile(name: string, text: string) {
    writeFileSync(join(src, name + ".antt"), text);
}
function modules(...names: string[]) {
    moduleFile("Lib", names.map(n => "pub mod " + n + "\n").join(""));
}

console.log("Scratch project", root);
const cases = [1, 2];
modules("Start");
moduleFile("Start", `from own.Cut use Cursor, initial, run
from own.Caller use prefix
from julia.LengthImage use image
from cold.Loader use start_at
` + cases.map(n => `
abbrev pub input${n} : Cursor
input${n} = run 5 (prefix ${n}) (initial (start_at image))
`).join(""));

// Keep the printer's record fields and constructor arguments verbatim.
// Only shorten the qualified names. Normal printing is capped at 1 MiB.
// This small example deliberately never requests an unbounded print.
function exportTerm(n: number): string {
    const term = check(["nf", "-j", "1", "--process-memory", "2GiB",
                        "src/Start.antt", "input" + n]);
    console.log("Caller", n, "normal form bytes", Buffer.byteLength(term));
    return term.replaceAll("own.Cut.", "C.").replaceAll("julia.State.", "S.")
        .replaceAll("julia.Names.", "N.").replaceAll("std.List.", "")
        .replaceAll("std.Bool.", "B.").replaceAll("std.Option.", "O.");
}
moduleFile("Saved", `use own.Cut as C
use julia.State as S
use julia.Names as N
from std.List use [], ◌∷◌
use std.Option as O
use std.Bool as B
` + cases.map(n => `
abbrev pub data${n} : C.Cursor
data${n} = ${exportTerm(n)}
`).join(""));

// Only the data and suffix modules are declared during this check.
// No import of Start or own.Caller. The expected endpoint is hand-written.
modules("Saved", "Resume");
moduleFile("Resume", `from std.List use [], ◌∷◌
from std.Path use refl, ◌≡◌
from cold.Loader use closing
from own.Cut use run
from own.Snapshot use final
use bridge.Saved as D
` + cases.map(n => `
pub finish${n} : run 5 [ closing ] D.data${n} ≡ final ${n}
finish${n} = refl
`).join(""));
const flags = ["check", "-j", "2", "--process-memory", "4GiB", "--no-cache"];
console.log("Suffix only");
console.log(check([...flags, "src/Resume.antt"]).trim());

// The final check recompares each entire cursor, including identifiers,
// the heap and the saved caller. The stated equalities check the printer output.
modules("Start", "Saved", "Resume", "Link");
moduleFile("Link", `from std.List use [], ◌∷◌
from std.Path use ap, refl, sym, ◌∙◌, ◌≡◌
from julia.Lists use join
from julia.LengthImage use image
from cold.Loader use closing, load, start_at
from own.Cut use result, resume, run
from own.Caller use prefix
from own.Snapshot use final
use bridge.Start as P
use bridge.Saved as D
use bridge.Resume as R
` + cases.map(n => `
pub exact${n} : P.input${n} ≡ D.data${n}
exact${n} = refl

pub linked${n} : load 5 (join (prefix ${n}) [ closing ]) (start_at image) ≡ result (final ${n})
linked${n} = sym (resume 5 (prefix ${n}) [ closing ] (start_at image))
  ∙ ap (λ c. result (run 5 [ closing ] c)) exact${n}
  ∙ ap result R.finish${n}
`).join(""));
console.log("Both links");
console.log(check([...flags, "src"]).trim());
