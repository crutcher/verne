# One round of open research, 27 December 2026

Twenty-three pieces of work on Julia's meaning, each by one researcher (an AI agent) with a free hand, in one evening. This folder keeps what they made: reports,
proofs, scripts, raw results, first attempts and proposals. The list of ideas, with what became of each, is crutcher/verne#3084.

**This is a record, not finished work.** What proves itself moves to a folder of its own beside this one, or into a pull request, and is cleaned up there.

## Where to look

| Folder | The question, and what came out | Issue |
|---|---|---|
| [unknown-input](unknown-input) | Can the definition run on an input that it doesn't know? Yes, unchanged, with one lemma for all primitives. On a blind draw of ten small functions, eight get a theorem for all inputs as it is, and nine with one addition. | #3155 |
| [exp-distance](exp-distance) | How far is Julia's `exp` from the true value? At most 0.54 of the last place wherever the result is a normal number, and 0.77 of the smallest step near zero, proved from the machine code that Julia loads. The same for `exp2`. | #3157 |
| [check-one-call](check-one-call) | Can one check what Julia's optimizer did to one call? Of twenty callers drawn blind, none with the first checker and six after it was extended with them in view. | #3154 |
| [lost-distinction](lost-distinction) | What did the others miss? A wrong optimization passes such a check if our export of the program lost the same detail. | #3172, #3173 |
| [verne-and-definition](verne-and-definition) | Do `verne` and the definition agree on what a call returns and prints? Proved for a small file. And of ten calls that `verne` refuses, drawn blind, nine get a replacement that the definition writes, proved for all contents. In the fourth round 20 of 20 whole sessions run by a proved replacement, but a person wrote these; the program that should write them managed 0 of 53 others. | #3145 |
| [every-client](every-client) | The same for every program that is built from four kinds of statement, of any length: calls that pick a method, additions, prints, and `if`. One theorem, with at most one print on each way. A few inputs then decide whether two such programs always agree. | #3145 |
| [may-i-add](may-i-add) | May I add this method without breaking anybody? Asked of 46 methods that Julia's standard libraries did add. | #3146 |
| [upgrade](upgrade) | Which calls that work survive a new version of a library? | #3146, #2283 |
| [subtype-meaning](subtype-meaning), [subtype-judge](subtype-judge) | What should `A <: B` mean? Two researchers who didn't know of each other came to the same answer. The judge decides 201 of 240 questions about `Base`'s own methods, all as Julia does. | #3150, #540 |
| [programs-that-agree](programs-that-agree) | Rules of the form "these two programs must agree" find bugs before anybody knows the right answer. | #3147 |
| [tests-to-laws](tests-to-laws) | Julia's own tests as laws for all inputs. | #3171 |
| [rounding-choices](rounding-choices) | Which results depend on where Julia rounds once in place of twice? | #3148 |
| [change-a-rule](change-a-rule) | Change one rule of Julia: which programs notice, and at which step? | #3162 |
| [check-an-image](check-an-image) | Every proof about Julia's own code starts at a file that our exporter writes. How can one check such a file without trusting the exporter? In the third round 100 programs have a checked file, over one shared reading of `Base`; five of the old files were wrong, though what they print was right. | #3143, #3172, #3174 |
| [julia-repairs](julia-repairs) | Three repairs for Julia 1.14.0-rc2, with their tests. The patches aren't here; nothing was sent to Julia's project. | #3130, #3142, #3151 |
| [waiting-state](waiting-state) | What must a task that waits remember? With the repair of two faults of the definition. | #3153, #3144 |
| [names](names) | Four tables are enough to look up names, and a search needs no limit. | #3158 |
| [count-on-rc2](count-on-rc2) | How many programs that nobody here wrote does the definition get right? 929 of 1,163, and 134 of 200 fresh ones. | #3089 |
| [regex](regex), [missing-rules](missing-rules) | Regular expressions in the definition, and the rules that stopped 56 programs, 40 of which are right with them. | #3089 |
| [boot-in-pieces](boot-in-pieces) | Can Julia's boot be cut into pieces, and what must each piece hand on? | #3149 |
| [loops-and-open-goals](loops-and-open-goals) | Proving that a loop ends, apart from what it returns. `Base._gcd` ends for some callers and not for others. | #3081 |

## How to read a report

`REPORT.md` is a researcher's first answer; `ROUND2.md` and `ROUND3.md` go on from there, and correct it where it was wrong. `PROPOSALS.md` says what they'd do next.
Each claim carries a mark:

- ***Proved*:** AnTT checked it, without holes. Nearly always it is about our definition of Julia, or about a small model that the report describes, and not about Julia itself.
- ***Ran*:** a program ran and gave this, in the version of Julia that is named.
- ***Read*:** it stands in the source, at the place given.
- ***Guess*:** nobody has checked it.

## Running it

Needed: Linux on x86-64, [Rattle's checkout](../../../TOOLCHAIN.md), `bun`, and the versions of Julia that a report names.

```sh
export RATTLE=$HOME/src/rattle                       # Rattle's checkout
export ANTT=$RATTLE/antt/target/release/antt         # its proof checker; also needed as `antt` on the PATH
export JULIAS=/opt                                   # holds julia-1.14.0-rc1, julia-1.14.0-rc2, and so on
export EVAL_WORK=$(mktemp -d)                        # scratch space
bun setup.ts                                         # writes the project files, once
```

Then follow the README in the folder.

**What was changed after the authors' last runs:** paths of the machine where this was made. Then the main check of these folders ran again from here and passed, on today's
definition: `boot-in-pieces`, `change-a-rule`, `check-an-image`, `check-one-call`, `every-client`, `loops-and-open-goals`, `lost-distinction`, `may-i-add`, `programs-that-agree`,
`rounding-choices`, `subtype-judge`, `subtype-meaning`, `tests-to-laws`, `unknown-input`, `upgrade` and `waiting-state`.

**These don't pass from here, or weren't tried:**
- `names` was proved about the definition before #3087 changed how names are looked up. With the new one, three of its 251 declarations fail. It passes on `3933e3bbf`.
- `verne-and-definition` compares a checksum of the exported program, and a comment in that file holds the path of the folder. `every-client` has the repaired comparison.
- `count-on-rc2`, `regex`, `missing-rules` and `julia-repairs` weren't tried from here. The first two need the outside programs, the last its own build of Julia. The second and third round of `check-an-image` and the fourth of `verne-and-definition` need the outside programs, too; the last two were repeated where they were made, on 28 December.
- `exp-distance` doesn't start from here. Its clean version is crutcher/verne#3182. That of `unknown-input` is crutcher/verne#3176, and that of `waiting-state` crutcher/verne#3185.

The later rounds of a folder have checks of their own; not all of them were repeated from here.

In texts and Julia scripts a path may read `/opt/…` or `/tmp/work`, where yours will differ. `JULIA_SRC` names a checkout of Julia's source where a script asks for one.
Some checks also want the outside programs with Julia's answers ([yardstick](../yardstick)), whose images aren't in the repository. Background notes that a report
mentions as `given/` are here only if a program reads them.
