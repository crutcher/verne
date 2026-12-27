# Is melted code right? One theorem, and a proved checker

[melt](../melt) runs the definition of Julia ahead of time on one method, with unknown arguments, callers and heap, and leaves a small graph of blocks. A script does that, and nobody proved the script.
**The question: can we prove that such a graph does what the definition does?**

**Yes, for every graph that a checker accepts.** The checker runs the definition once more, on states with registers in them, and compares the result with the next block. The theorem ([fast/Julia.antt](fast/Julia.antt)):

> Take any graphs that the checker accepts, any state of a Julia program, any input still to come, any budget of moves and any fuel. A driver that uses the graphs as shortcuts gives the same states, the same number of moves and the
> same pauses as the definition alone.

It's proved without holes or axioms. The checker is a function in our proof language, and also a program in [Rattle](checker/src/lib.rt), proved to give the same answer on every input. The program accepts the graphs of ten Julia methods, of up to 1,060 blocks.
It has since accepted 25 of 30 methods drawn by lot, from a script that copes with more: [melt-proved](../melt-proved).
[DESIGN.md](DESIGN.md) says how it works and what comes next, [COMMANDS.md](COMMANDS.md) has every command.

## Can a graph skip a state in which something happens?

No. The checker doesn't work on the definition's step but on one that first looks at the state it starts from, and gets stuck if there is anything to see: an ending, or a request to the outside such as printing. We tried it with a small machine that shows something in its state 3. A graph that jumps over that state passes a check with
the plain step, and is refused with the looking one, whether it jumps in one go or in two. A graph that stops there is accepted. A graph that reports a wrong number of moves is refused by both.

## What it doesn't say

* **How far a graph gets.** A graph whose blocks all stop at once passes the check too, and is right: it does nothing. That has to be measured, below.
* **Anything about most situations.** A graph is used only where one thread runs and waits for nothing, and only once all input has been read. In any other state the driver is the definition alone, and the theorem holds because nothing is skipped.
* **What happens after the fuel is gone.** Then the theorem gives the state and the count so far. It doesn't say that the definition would stop there.
* **Anything about machine code or speed.** The registers hold numbers of any size and whole trees. One loop is a step closer: for the sum `s`, called by nobody, the loop on 64-bit words that [melt-sink](../melt-sink) made is proved to keep to the checked graph ([fast/Loop.antt](fast/Loop.antt),
  [fast/Drive.antt](fast/Drive.antt)). It has a theorem of its own, takes minutes to check, and isn't data for the checker.
* **Anything about the graphs that [melt](../melt) counts.** The compiler here, [emit.ts](emit.ts), is a second one, which writes the evidence for the check along with the graph.
* **Anything about Verne's own evaluator.** This is the research definition, in the version of the branch `rfc02/engines-fast`.

## How far the ten graphs get

Twenty calls of each method, from a small program of ours. The last move, the `return` or the `throw`, needs the caller, so the graph leaves it to the interpreter.

| Method | Blocks | Moves done, of all | Stops before |
|---|--:|--:|---|
| `s` | 90 | 2,420 of 2,440 | the last move |
| `gcds` | 1,060 | 4,852 of 4,872 | the last move |
| `pairs` | 405 | 2,368 of 2,388 | the last move |
| `>` | 12 | 100 of 120 | the last move |
| `*` | 5 | 40 of 60 | the last move |
| `per_round` | 31 | 350 of 3,250 | reading an object back in ten calls, else the last move |
| `f` | 31 | 310 of 330 | the last move |
| `two_boxes` | 19 | 340 of 1,200 | reading an object back |
| `raise_word` | 3 | 20 of 40 | the last move |
| `g` | 8 | 100 of 120 | the last move |

So eight do everything but the last move. On every one of these calls the state in which the graph stopped was the same as our interpreter's.

**What the checker refuses:** we changed one number at a time in the data for `*`, sixty times. It refused 28, and 30 no longer read as a graph. It accepted two: both rename a register that nothing reads afterwards, so those graphs are right as well.

## Getting in

Before a graph may start, its first block has to match the state. The match looks at 57 to 69 places for these ten, if a comparison may stop where state and graph hold the same object in memory. If they share nothing, it's 128,101 to 145,073. The match is proved right ([src/Enter.antt](src/Enter.antt)). A Rattle version isn't written.

## What must be trusted

* **The proof checker, AnTT,** with its built-in numbers and strings.
* **The definition of Julia.** The [register](../register) says what is known to be wrong or missing there.
* **Rattle's compiler, and the program around the checker.** The theorem takes the checker's yes as a premise. AnTT hasn't computed it: for `*`, with its 5 blocks, it ran out of 10 GB. So the yes comes from the Rattle program. [Its reader](checker/bench/src/main.rt) and
  [the script that writes the file](checker/input.ts) aren't proved: nothing shows that the step, the calm view and the graph in the file are those that the theorem names, or that the graph belongs to the method on its label.
* **How a state is written as a tree.** Every state has such a tree, that's proved. That two states never share one isn't.
* **156 lines** that say what a graph means: [src/Tree.antt](src/Tree.antt) and [src/Residual.antt](src/Residual.antt).

Not trusted: `emit.ts`, and what it writes as evidence.

## Repeat it

On the branch `rfc02/engines-fast`, which has `one-evaluator`. This branch lacks it, so its [.bazelignore](../../../../.bazelignore) leaves this folder out.

```sh
git checkout origin/rfc02/trunk -- docs/frontier/rfc02/{melt,melt-proof,melt-sink}
bazel build //docs/frontier/rfc02/melt-proof/checker/...    # the Rattle checker, with its proof
export BENCH=$PWD/bazel-bin/docs/frontier/rfc02/melt-proof/checker/bench/bench
export RATTLE=... ANTT=... EVAL_WORK=$(mktemp -d) JOBS=1     # Rattle's checkout, the proof checker, scratch space
docs/frontier/rfc02/definition/check.sh --version
cd docs/frontier/rfc02/melt
ONE=$(bun ../one-evaluator/generate.ts | tail -1); export TERM_DIR=$ONE/work OWN=$ONE/src
export STARTS=$(bun prepare.ts)       # the first state of each method, by AnTT
cd ../melt-proof
bun check.ts check -j 2 --process-memory 8GiB --no-cache src     # the library
export WATCHED=$(bun watch.ts)        # the step that looks first
bun julia.ts --no-cache               # the theorem for Julia, and that WATCHED is the step it means
export TERM_DIR=$WATCHED
bun checker/input.ts gcds > $EVAL_WORK/gcds.wire && $BENCH < $EVAL_WORK/gcds.wire     # 1 is yes; other names as in the table
bun reach.ts                          # how far they get
```
