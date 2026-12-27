# Does the evaluator that Verne ships melt too?

[melt](../melt) works out ahead of time everything in *our own* definition of Julia that doesn't depend on a method's inputs. Verne has a second definition, the one that its evaluator is proved against:
[EvalIr.antt](https://github.com/crutcher/verne/blob/df4811234e33/crates/verne/eval/specs/EvalIr.antt), with one step called `move`. **The question: can methods be melted from that one, with a proof that Verne's evaluator still gives the same answer?**

**The answer: yes, from the whole of `move`, for five small examples.** A script translates `move` into the small language that `melt` reads, and AnTT proves the translation right. One compiler then melts all five from it, and the
[checker proved in Rattle](../melt-proof) accepts the results. **But nothing can use them yet:** no program recognises a running state as one that a graph fits, and nothing is installed in Verne.

## What is proved

1. **The translation.** `Quoted.agrees`: the translated step means exactly `EvalIr.move`, for every limit on the depth of calls, every outer code, every table of methods (or none) and every state. So whenever the translated code finishes on a state, it has made the move that `move`
   makes. That it always finishes isn't proved.
2. **One step with a guard** (`Guard.one`): do nothing if the last move ended the program, asked for something or wrote something; otherwise make a move.
3. **Verne's evaluator may skip ahead** (`WholeHit.listener`): if the checker accepts a graph, the evaluator that uses it as a shortcut gives the same answer as the one that doesn't, for every state, budget of moves, and answer from outside.

**The third says nothing about how often a shortcut is taken.** It holds for every way to look one up, also for one that never finds any. That it isn't empty is shown separately, for each example: its first state fits the graph, for every value of the inputs, and from one
sample input AnTT computes how many moves are skipped.

| Example | Blocks | Moves skipped, for the sample | Answer |
|---|---:|---:|---:|
| `f(x) = x + 1`, for 41 | 9 | 3 | 42 |
| a sum in a loop, from 5 | 77 | 77 | 15 |
| `g(x)`, which calls `f`, for 41 | 17 | 7 | 42 |
| a loop over a tuple, `(1, 2, 3)` | 104 | 58 | 6 |
| `f` again, in the table of 24 methods that Verne has after loading its prelude | 10 | 4 | 42 |

The evaluator makes the last move, the return, itself.

## Are all 3,009 definitions covered?

`move` needs 3,009 definitions, and each is translated. 2,920 have an equation of their own with the original, and nine more are compared by special rules. **The other 80 have none:** 77 helpers that the compiler made for pattern matching, and three private functions. That hides nothing, because
the equation for `move` is about the whole, with those 80 inside. AnTT reports no assumption and no gap below it.

## What it doesn't say

* **The graphs fix much more than the translation does.** The first four hold for a limit of one call at a time, a table with only their own methods, and a nearly empty process. Free are the inputs and the fuel.
* **The fifth isn't a real run after the prelude.** Its table, its caller and its world numbers are the real ones, but the rest of the process is a sample, with nothing in `Base`. A state that the real prelude leaves doesn't fit it.
* **For real states there's one shortcut, made by hand:** `Prelude.offer`, for `x + 1`. It looks at the state and decides by itself. It's proved for every `x`, caller, world and table with that method in it, as long as `Main` has no `+` of its own.
* **Loading the prelude, choosing the method and getting to its first statement** are outside every theorem here.
* Vectors with the prelude don't get this far: Verne's lowering refuses the example with R2500.

## What has to be trusted

* **From the Julia file to the method in the theorem:** Verne's lowering prints the method, and [lower.ts](lower.ts) and [prelude.ts](prelude.ts) read it back. If they're wrong, the theorem is about another method.
* **Rattle's types**, which [stage.ts](stage.ts) rebuilds for AnTT. The definitions themselves are `main`'s files, unchanged.
* **That the checker saw the graph in the theorem.** [graphs.ts](graphs.ts) writes the graph twice, for AnTT and for the checker. Nothing proves that the two are the same. AnTT takes the checker's yes as a premise.
* AnTT with its built-in numbers, characters and strings, and Rattle.

Not trusted: the translator and the compiler that makes the graphs.

## How we know

Everything was made and checked from nothing: 30,830 declarations in 166 modules, none refused. The translated code also makes 265 moves of 18 runs exactly as AnTT computes them. **Put in on purpose:** with one change in `move` (a step that costs no fuel) AnTT refuses the translation, and of 120 changed numbers in two graphs' data the checker accepts none.

## Repeat it

On the branch `rfc02/engines-fast`, which has `one-evaluator`. The evaluator comes from `main` at `df4811234`, which must be in your clone.

```sh
git checkout origin/rfc02/trunk -- docs/frontier/rfc02/{melt,melt-proof,melt-main}
export RATTLE=... ANTT=... KIT=... EVAL_WORK=$(mktemp -d)
nice -n 19 bash docs/frontier/rfc02/melt-main/check.sh
```

`RATTLE` is Rattle's checkout, `ANTT` the proof checker, and `KIT` a folder with Rattle's libraries compiled without proofs (`lib/*.rti`); no script here makes one. The first run builds the checker with Bazel. After that, `--reuse-checker` skips it.

[DETAILS.md](DETAILS.md) says how it works, with the earlier version that treats one statement at a time (`sameListener`). [INTEGRATION.md](INTEGRATION.md) says what a runtime would have to do.
