# Log of `prove-base`

## Forecast (written 2026-12-25 11:27 UTC, before any proof; left as it is)

- **Proved:** 6 of 10. Sure: `mod`, `fld`, `invmod`. Likely: `ispow2`, `ndigits`, `lcm` once `gcd` is there. Even odds: `power_by_squaring`, `gcd`. Unlikely in an hour: `isqrt`, `binomial`.
- **Size:** median 200 lines; `gcd` and `binomial` over 400. **Minutes:** median 40.
- **The likeliest failure** isn't the mathematics but the machine under it: states that grow with every turn (stale values), a `refl` over a long symbolic run that meets the step limit, and 250 methods in one table.
- **The tool that pays most** will be a rule for calls (a callee's theorem used under any caller) or something that makes the state at a loop's head without writing it by hand.
- **Base is wrong somewhere in the ten:** 5%.

## The ten, frozen before the first try

`Int64` arguments throughout. First half, then second half, each easy to hard.

| | Function | Where | Why it is here |
|---|---|---|---|
| 1 | `mod(x, y)` | `int.jl` | easy: no branch, all in masks |
| 2 | `ispow2(x)` | `intfuncs.jl` | easy code, a fact about counting bits |
| 3 | `invmod(n)` | `intfuncs.jl` | a loop over a range, algebra modulo 2^64 |
| 4 | `ndigits(x)` | `intfuncs.jl` | leading zeros, a guess, a table in memory |
| 5 | `gcd(a, b)` | `intfuncs.jl` | hard: Stein's loop with shifts, one overflow error |
| 6 | `fld(x, y)` | `div.jl` | easy: masks, one error |
| 7 | `lcm(a, b)` | `intfuncs.jl` | a call of a proved function, and an exact claim about overflow |
| 8 | `isqrt(x)` | `intfuncs.jl` | a guess by floating point, then one Newton step |
| 9 | `power_by_squaring(x, p)` | `intfuncs.jl` | hard: loops in a loop, negative powers |
| 10 | `binomial(n, k)` | `intfuncs.jl` | hard: 128-bit products, and an exact claim about overflow |

The second half is somewhat harder than the first, so a gain there is not flattered by the choice. It is still two different sets of five: the comparison is a hint and no experiment.

## Where it stands

12:53 UTC. **All ten are proved,** and both functions with memory, first for vectors that fill their memory and then for every vector. A proved Rattle `gcd` stands in for `Base`'s. Of a second ten, chosen and stated before any try, all ten are proved. The claim on one page is [CLAIM.md](CLAIM.md).

| Function | By | Lines | of them machine | Minutes | Checker runs | Kit |
|---|---|---|---|---|---|---|
| `ispow2` | Sonnet | 128 | 22 | 2 | 18 | first |
| `invmod` | Sonnet | 156 | 36 | 3 | 30 | first |
| `mod` | Opus | 224 | 42 | 3 | 15 | first |
| `ndigits` | Opus | 242 | 70 | 6 | 22 | first |
| `gcd` | Opus | 593 | 154, and 183 to join | 8 | 15 to 27 | first |
| `fld` | Sonnet | 314 | 26 | 4 | 7, and 13 looks | second |
| `lcm` | Opus | 301, 21 of them for the name | 44, and 102 to join | 5 | 9, and 17 looks | second |
| `power_by_squaring` | Opus | 321 | 83, and 144 mixed | 5 | 8, and 28 looks | second |
| `isqrt` | Sonnet | 698 | 30 | 10 | about 35, and 20 looks | second |
| `binomial` | Opus | 597 | 232, and 108 to join | 11 | 13, and 36 looks | second |
| `searchsortedfirst` | Opus | 160 | 39, and 57 to join | 3 | 10, and 9 looks | heap |
| `reverse!` | Opus | 341 | 81, and 132 to join | 7 | 24 | heap |
| both, for every vector | Opus | 116 and 195 | | 2 | 7 | from the two above |
| `clamp` | Sonnet | 40 | 10 | 1 | 5 | third |
| `factorial` (n ≤ 20) | Sonnet | 47 | 32 | under 1 | 3 | third |
| `bitrotate` | Sonnet | 75 | 10 | 1 | 7 | third |
| `nextpow(2, x)` | Sonnet | 77 | 17 | under 1 | 4 | third |
| `checked_mul` | Opus | 111 | 6, and 23 to join | 2 | 3 | third |
| `mod1` | Opus | 57 | 8, and 14 to join | 1.5 | 3 | third |
| `cld` | Opus | 201 | 21, and 8 to join | 1 | 2 | third |
| `fldmod` | Opus | 93 | 13, and 10 to join | 2.5 | 3 | third |
| `gcdx` | Opus | 261, and 132 on signed words | about 105 | 5 | 9 | third, with a loop |
| `powermod` (p ≥ 0) | Opus | 1,183 in five files, 230 of them written by a script | about 590 | 17 | about 30 | third, with three loops |

Minutes are the provers' own, by the clock of this machine.

**What repeated** in the first five reports: where to stop the machine and after how many steps (all five); a tracer (four wrote or wanted one); lemmas about signs and words; `ifelse` on two words, which stops a run. The second kit answers each: `look.sh`, `trace.jl`, exported lemmas, `Fast.antt`. In the second five reports the look-ups were the largest cost (13 to 36 for a function), and two asked for a tool that walks all branches by itself. That is `paths.py`, the third kit: it finds every path from the start or a loop's head to the next head or the end, keeps at a head only what is read later, and writes each path as a lemma that `refl` proves. For `gcd` it needs 20 s and gives 9 paths; the hand-made proof has 154 lines for them.

**Did the kits halve the effort?** The second didn't: the median went from 3 minutes to 5, on harder functions. The third did, and this was measured on the same functions. Two fresh provers did `gcd` and `power_by_squaring` again, with the machine's part only from the generated paths (`GcdAgain.antt`, `PowerAgain.antt`):

| | Lines on the machine and to join it, by hand | From `paths.py` | Minutes | Checker runs |
|---|---|---|---|---|
| `gcd` | 337 | 126 | 2 | 4 |
| `power_by_squaring` | 227 | 106 | 2 | 6 |

The lines are a fair comparison. The minutes are none: both had the old proof's lemmas about numbers, and the first had read it. For the eight new functions without a loop the look-ups fell from 13 to 36 a function to none, and machine lines to a median of 12; `gcdx`, with a loop, took 5 minutes. What the two ask for next: one case lemma for each start and head, that splits on the tests, hands over facts such as `x ≡ 0`, and carries the step count and the cut by itself.

## Decisions, with reasons

- **The brief's facts, checked.** 28 methods, 128 lines, `n < 2^63`: right. But the old kernel knows only `Int64`, has 13 primitives, no way to throw, no varargs, and a tuple type without its elements. All ten functions need more than that, so the kernel is rewritten and not only widened.
- **No timing here,** so the quiet machine matters only until about 12:00 UTC: until then short probes and small AnTT files.

- **One image for all ten functions,** so that `lcm` can use `gcd`'s theorem. 164 method bodies, 203 call signatures, 1,810 statements, 50 primitives. Exporting twice gives the same file. From now on the image is frozen: a new export could renumber the types, and proofs name them.
- **A method that no sample reached is missing from the image,** and the kernel gets stuck there. That can make a proof fail. It can't make a false one pass.
- **`Returns` speaks of a call with any frames waiting below,** and not only of a whole run: the same theorem then serves a caller. With no frames it is the whole run (`returns_top`).
- **What an exception holds isn't claimed,** only its type.
- **Doubles are whole numbers of 2^-1074.** Every finite double is one, in one way, so `sqrt` and rounding are defined on numbers. Infinities and NaN have no value: the kernel gets stuck.
- **Statements were frozen before any proof** (commit `d5b7b97f`); a change after the review is logged here.
- **Provers work in copies** (`antt/new.sh`), one fresh agent for each function, all with one brief (`BRIEF.md`).

- **After the first five, two repairs to the kernel** that the review asks for: `trunc_int` and `fptosi` to a type without a width must fail (no run reaches this). Not before, so that the first five all have the same kernel.
- **`lcm`'s claim is a formula,** a·b/gcd. Beside the proof there will be a theorem that this is the least common multiple.

- **The image can grow.** The exporter takes functions in batches, and a new batch doesn't renumber an old one. All 164 old bodies came out the same beside 92 new ones, and all old proofs check on the grown image with no change.
- **`checked_pow` was in the second ten and left before any try:** its named argument needs facts about tuples that the exporter can't write. `checked_mul` took its place. `factorial` above 20 isn't claimed: the kernel stops where the error's text is put together.
- **`nextpow` is claimed as it is, not as it should be:** above 2^62 it gives a negative number. That is known (JuliaLang/julia issue 45880, open).

## What is proved or measured, and where

- *Proved:* the 22 functions of the table, by `antt/run.sh check --no-cache src`: 2,067 declarations, none refused, 5 to 20 s. *Proved, by the lead:* `Local` (a run never looks below its own frames), `Forget` and `HLogic` (wiping values out can't change how a run ends, without and with a heap), `Fast` (an `ifelse` that doesn't stop), `Logic` and `Cuts` (calls, loops, paths). *Proved:* `fast/` (Rattle): what this `gcd` gives is what running `Base`'s own gives, and 220,256 pairs agree with rc1 beside it.
- *Ran, by the first reviewer:* the first ten claims, transcribed over `BigInt`, against rc1 on edge values and 100,000 or more random inputs: no difference. *By the lead:* the same for the second ten, 200,000 or 300,000 inputs each.
- *Ran:* 15,321 answers of primitives and 1,364 whole runs, computed by the checker and equal to rc1's (`export/run.sh`, then `antt/edges.sh`, 10 s), and 129 runs over a heap, with the memory that rc1 left (`MemEdges.antt`). For runs that throw, only the type is compared. Primitives on types and structs are only seen through whole runs.
- *Ran:* `export/survey.jl`. Of the public functions of `Base` in the files about numbers that take one to three `Int64`s, 174 (each count of arguments apart) already run on the Julia-side kernel as in rc1, on a few edge values and with primitives that the proved kernel has. 44 more need another primitive, mostly on floating point.

## What failed, and why

- **The kernel's first try got stuck in 190 of 378 runs,** for two reasons: `getfield` on a type (`T.flags`), and the type of `Union{}`, which rc1 calls `Core.TypeofBottom`. Both are fixed. No primitive differed.
- **The memory theorems said less than their words.** They held only for a vector that starts and ends with its memory; `push!` and `popfirst!` make others. The red team found it, and `ReverseAny` and `SearchAny` close it.
- **The heap's runs were compared with Python's answers,** not with rc1's, while a brief said otherwise. `mem_edges.jl` asks rc1 now.
- **The sampled runs missed a gap.** They were every so many of a list whose last argument turns fastest, so nearly all of `powermod`'s had m = 1. A prover found that the kernel got stuck on `powermod(3, 5, 7)`: the code asks whether a variable is defined yet, and the kernel knew only yes. The samples are spread now, and the exporter answers no where no way through the code has assigned the variable.
- **The second review found three places where the kernel could have said something false,** none of them reached by this image: a type inside a tuple always counted as a `DataType`; a static parameter that the exporter couldn't write had a value; a small number of any width counted as an `Int64` in a question about types. All three are repaired, and all proofs passed with no change but one line in `Forget`.
- **"Every vector" was too much:** `unsafe_wrap` makes two memories over the same bytes, and `reverse!` on one changes the other. The words say so now.
- **The path finder gave way on `powermod`,** whose multiplier for fast division is computed by a loop two calls deeper: 32 paths in 6 minutes and 6 it couldn't join, and some lemmas too long for `rw`. The prover cut the paths at two more places with a script of its own (`antt/steps.py`). `paths.py` was made to turn every word at a head into a variable meanwhile, also in structs and waiting frames; it hasn't been tried on `powermod` since.
- **A path of this machine was published:** `antt-project.json` in commit `53f1cff9` names the folder of AnTT's library. `run.sh` writes that file now, and git ignores it. The commit stays in the pushed history, since nothing is force-pushed: a line for the report.

## The patched `nextpow` (2026-12-27)

- The machine's part came from `paths.py` without a change: three paths, and a fourth that no x takes (x > 0 and x < 0 at once). The old proof's lemmas about numbers moved to `NextpowNum.antt`, and both proofs use them.
- **A session of rc1 doesn't lower as the build of rc1 did.** Evaluated in a session, rc1's own `nextpow` has 94 statements, the shipped one 96: the session uses JuliaLowering, the build used the old front end. Neither `Core._setlowerer!` nor `Base.fl_toplevel_eval` alone brings the shipped code back; both together do, and `export.jl` uses them when `PATCH` names a file.
- *Not tried:* the same theorem for the code that JuliaLowering makes of the patched method.

## Next step

The report is written. After that: `paths.py` should cut long paths by itself; a heap for `paths.py`, words that compute by themselves when they are closed, and a loop whose head has more frames below than one.
