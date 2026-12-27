// Is there a state that a checked graph starts from? The theorem assumes one, so here is one, for `*`:
//   bun entry.ts        with the same settings as real.ts, OWN too. Runs `real.ts '*'` first.
// For all x and y, the first block stands for the state in which the definition has just chosen `*(::Int64, ::Int64)`
// in Julia's own image, called by nobody. The graph then runs to the end, and the theorem says that the definition does too.
import { cpSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const { EVAL_WORK, OWN } = process.env;
if (!EVAL_WORK || !OWN) throw Error("EVAL_WORK and OWN are needed, see real.ts");
if (Bun.spawnSync(["bun", import.meta.dir + "/real.ts", "*"], { stdout: "inherit", stderr: "inherit" }).exitCode) process.exit(1);
const root = resolve(EVAL_WORK, "melt-proof-real"), dir = root + "/entry";
const { mounts } = await Bun.file(root + "/last/antt-project.json").json();
mkdirSync(dir + "/src", { recursive: true });
await Bun.write(dir + "/antt-project.json", JSON.stringify({ name: "entry", mounts: { ...mounts, last: root + "/last" }, "native-extensions": ["nat", "char", "string"] }));
cpSync(resolve(import.meta.dir, "../unknown-inputs/src/ProgramsImage.antt"), dir + "/src/ProgramsImage.antt");
await Bun.write(dir + "/src/Lib.antt", "pub mod ProgramsImage\npub mod Entry\n");
await Bun.write(dir + "/src/Entry.antt", `from Prim.Native.Nat use ℕ, zero, suc
from std.List use List, [], ◌∷◌
from std.Path use ◌≡◌, refl, subst
from machine.Core use V, num, pair
from julia.State use State, struct, named, bits, empty, quiet
from julia.Step use move
from julia.Choice use ours
from julia.Run use booted
from julia.Meaning use Log, run
use julia.Known as K
from basis.Prefix use prefix
from terms.Term use Rep
from own.Data use tState_State
from own.Encode use encodeState, validState
use entry.ProgramsImage
from melted.Tree use Regs, build
from melted.Residual use Stop, exec
from melted.Hit use Quiet
use speed.M0
use last.M0 as Last

-- One move after the call was booted: object 140 of the image is \`*\`.
abbrev pub called : ℕ → ℕ → State
called x y = move ours 0 quiet (booted ProgramsImage.image (struct (named 140 empty) empty) [ bits K.Int64 x, bits K.Int64 y ])

abbrev heap : V → V
heap (pair h _) = h
heap v = v

-- The numbers: objects made, x, y. The trees: the heap and the callers, here nobody.
abbrev pub regs : ℕ → ℕ → Regs
regs x y = record {
  n = λ i. elim i [ zero ↦ 0 | suc j ↦ elim j [ zero ↦ x | suc _ ↦ y ] ];
  v = λ i. elim i [ zero ↦ heap (encodeState (called x y)) | suc _ ↦ pair (num 0) (num 0) ]
}

pub same : (x y : ℕ) → encodeState (called x y) ≡ build (regs x y) M0.block·0.state
same x y = refl

pub entered : (x y : ℕ) → Rep tState_State (called x y) (build (regs x y) M0.block·0.state)
entered x y = subst (Rep tState_State (called x y)) (same x y) (validState (called x y))

-- Nine moves asked for, nine done: the call needs three, and then nothing changes any more.
abbrev pub result : ℕ → ℕ → Stop
result x y = exec M0.program 9 9 M0.block·0 (regs x y)

pub far : (x y : ℕ) → (result x y).moves ≡ 9
far x y = refl

abbrev pub silent : Log
silent = []

pub reached : (x y : ℕ) → Rep tState_State (run ours (prefix silent 9) (called x y)) (result x y).state
reached x y = (Last.compiled (regs x y) (called x y) (called x y) silent 0 refl (entered x y) 9 9 (λ i lt. refl)).1
`);
const antt = process.env.ANTT ?? resolve(process.env.HOME ?? "/", ".local/share/rattle-toolchains/3237c149/antt");
const p = Bun.spawnSync(["nice", "-n", "19", antt, "check", "-j", "1", "src"], { cwd: dir });
const said = (p.stdout.toString() + p.stderr).split("\n").filter(l => l && !l.includes("warning"));
console.log(p.exitCode ? said.slice(0, 8).map(l => l.slice(0, 600)).join("\n") : "entry of *: accepted");
process.exit(p.exitCode ?? 1);
