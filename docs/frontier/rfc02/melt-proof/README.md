# Is melted code right? A theorem, and a check for each method

[melt](../melt) runs the definition of Julia ahead of time on one method, with unknown arguments, callers and heap, and leaves a small graph of blocks. A script does that, and nobody proved the script.
**The question: can we prove that such a graph does what the definition does?**

**Yes, for every graph that passes a check in our proof checker, AnTT.** The check runs the definition once more, on states with registers in them, and compares the result with the next block. The theorem, for all
contents of the registers:

> Take a state that the definition reaches after some moves, and a block of a checked graph that stands for it. Run the graph from there with a budget of moves. It stops within the budget, and says after how
> many moves. The state in which it stops is the one that the definition reaches after exactly so many moves more.

It's proved without holes or axioms, in 17 modules (`hit` in [src/Hit.antt](src/Hit.antt)). Graphs of ten Julia methods pass. [DESIGN.md](DESIGN.md) says how it works and what comes next; `open/` has the statements that aren't proved yet.

## What it doesn't say

* **How far a graph gets.** A graph whose blocks all stop at once passes the check too, and is right: it does nothing. So a check that passes tells a reader nothing about use. That has to be measured, below.
* **Anything about machine code or speed.** The registers of a graph hold numbers of any size and whole trees, and a search through a list is one line. The step from there to a machine is open.
* **Anything about the graphs that [melt](../melt) and [melt-sink](../melt-sink) count and time.** The compiler here, [emit.ts](emit.ts), is a second one, which writes the evidence for the check along with the graph. It makes one move a block
  and forgets what a method writes to the heap. A second theorem, for loops that keep only a few words in registers ([src/Slim.antt](src/Slim.antt)), is proved, but so far applied only to a small example ([src/Light.antt](src/Light.antt)) and to no Julia method.
* **That a running program is in such a state.** All that the graph takes as known must be as it was at compile time: every type and method, the serial numbers, the tasks, one thread, nothing caught. Nothing
  checks that at run time yet. That there are such states is proved for `*` ([entry.ts](entry.ts)): for all `x` and `y`, its first block stands for the state in which Julia's image has just chosen `*`, and its graph then runs to the end.
* **What happens when input arrives.** The theorem is about a stretch in which thread zero runs and nothing comes in.

## How far the ten graphs get

Twenty calls of each method, from a small program of ours. The last move, the `return` or the `throw`, needs the caller, so the graph leaves it to the interpreter.

| Method | Blocks | Moves done, of all | Stops before | Check, seconds |
|---|--:|--:|---|--:|
| `s` | 90 | 2,420 of 2,440 | the last move | 167 |
| `gcds` | 1,060 | 4,852 of 4,872 | the last move | 1,841 |
| `pairs` | 405 | 2,368 of 2,388 | the last move | 483 |
| `>` | 12 | 100 of 120 | the last move | 39 |
| `*` | 5 | 40 of 60 | the last move | 15 |
| `per_round` | 31 | 350 of 3,250 | reading an object back in ten calls, else the last move | 69 |
| `f` | 31 | 310 of 330 | the last move | 123 |
| `two_boxes` | 19 | 340 of 1,200 | reading an object back | 56 |
| `raise_word` | 3 | 20 of 40 | the last move | 30 |
| `g` | 8 | 100 of 120 | the last move | 118 |

So eight do everything but the last move. `two_boxes` and `per_round` stop where they read an object back that they wrote before. With nobody as the caller, the eight run to the end. On every one of these calls the state in which the graph stopped was the same as our
interpreter's. The seconds are one run on a machine with up to three times more work than cores, and include the theorem in the definition's own words. Without that, on a quieter machine, its author measured 4 to 9 for `*`, 44 for `s` and 274 for `gcds`, which takes 13 GB.

**What the check refuses:** we changed the graph of `*` by hand. An addition in place of the product, the product without its remainder by 2^64, and a move counted twice were all refused. The graph that stops at once was accepted.

## What must be trusted

* **AnTT,** with its built-in numbers and strings.
* **The definition of Julia** and the exported image of a program. The [register](../register) says what is known to be wrong or missing there. The one used here is older than this branch's.
* **How a state is written as a tree.** Every field and constructor is there, and each constructor has a number of its own: we compared all 28 types with the definition, 25 of them by a script. That two different states never get the same tree isn't proved.
* **156 lines** that say what a graph means: [src/Tree.antt](src/Tree.antt) and [src/Residual.antt](src/Residual.antt).

Not trusted: `emit.ts`, and what it writes as evidence.

## Repeat it

On the branch `rfc02/engines-fast`, which has `one-evaluator`:

```sh
git checkout origin/rfc02/trunk -- docs/frontier/rfc02/melt docs/frontier/rfc02/melt-proof
export RATTLE=... ANTT=... EVAL_WORK=$(mktemp -d) JOBS=1     # Rattle's checkout, the proof checker, scratch space
docs/frontier/rfc02/definition/check.sh --version
cd docs/frontier/rfc02/melt
ONE=$(bun ../one-evaluator/generate.ts | tail -1); export TERM_DIR=$ONE/work OWN=$ONE/src
export STARTS=$(bun prepare.ts)       # the first state of each method, by AnTT
cd ../melt-proof
bun check.ts src check --no-cache -j 4 src     # the theorems, 7 s
bun real.ts '*' s                     # compile, check, and the theorem for each; other names as in the table
bun entry.ts                          # a real state that the graph of `*` starts from
bun reach.ts                          # how far they get; TOP=1 compiles them for nobody as the caller
```
