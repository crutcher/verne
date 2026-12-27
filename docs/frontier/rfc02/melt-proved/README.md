# Do methods that nobody chose pass the proved checker?

There were two compilers that melt a Julia method into a graph. [melt](../melt) copes with many methods, but nothing proves its graphs right. The one in [melt-proof](../melt-proof) writes evidence that a proved checker accepts, but we had only tried it on ten small methods of our own choice. **The question: can one script do both, on methods drawn by lot?**

**The answer: yes, for 25 of 30.** The script was fixed, then 30 methods were drawn, then it ran once. All 25 graphs pass the checker, and on all eight inputs they do every move but the last, the `return` or the `throw`. That last move belongs to the caller, so the interpreter makes it.

| Of the 30 methods | |
|---|---:|
| melt, pass the checker and get to the last move | **25** |
| of these, return on at least four of the eight inputs | 22 |
| of these, can go round a loop | 6 |
| of these, loop over the elements of a vector | 4 (`total`, `add_to!`, `_deletebeg!`, `_deleteend!`) |

**Many are short.** Half of the 25 make 18 moves or fewer before the last one, and eight make five or fewer. The longest, `add_to!`, makes some 630.

## What the checker's yes means

By the theorem in [melt-proof](../melt-proof), a graph that the checker accepts stops in exactly the state that the definition reaches after the same number of moves, for all arguments, callers and heaps. The 25 also pass with the step that first looks for a pause, so the theorem about a whole driver holds for them too.

**The checker has a new kind of line for this.** A graph may guess the answer of a lookup, compare it in full when it runs, and go on only if the guess was right. The theorem covers that line, and the Rattle checker is proved with it. It let the script handle vectors without a change to the definition.

## What it doesn't say

* **How far a graph gets isn't proved.** A graph that stops at once passes too. So the counts above come from running each graph, on eight small inputs for each method, and comparing whole states with the interpreter.
* **The answers aren't always Julia's.** `has_offset_axes(1)`, `f(0)` and `steprange_last(4, 3, 2)` return in Julia 1.14.0-rc1 and throw here, because our exported image lacks a method that they call. All 30 methods themselves are the ones that Julia picks. Where both give a number or a Boolean, they agree. We didn't compare the vectors and other objects.
* **It's no estimate for Julia programs.** The lot had quotas, for example for methods with loops, and drew from the methods that our own examples reach: 283, less the 60 of two earlier draws.
* **Writes only to small vectors.** For methods that write, the trial refuses vectors with room for more than twelve elements. Without that refusal a graph writes the first twelve and stops at a guard.
* **Nothing about speed.** Nothing here was made into machine code.

## The five that failed

| Method | Why |
|---|---|
| `_push!` | gave up on a test while growing the vector, on a way that none of the eight inputs took |
| `try_yieldto` | gave up on the first test |
| `_gcd` | counting trailing zeros splits into too many cases |
| `&` for `Int64` and `UInt64`, `copyto!` | our image lacks a method that they call |

Their unfinished graphs pass the checker too, and stop early.

## What has to be trusted

The same as in [melt-proof](../melt-proof), above all the scripts that write the graph to a file and read it back: nothing proves that the file holds the graph that ran. In the trial both come from the same object in memory.

## How we know

The author's log shows the order: the script and the seed were committed, the test for an older draw file came out empty, then came the draw and one run. The same list of methods also gives the two earlier draws again. A second person ran all 30 again and got the same 30 rows, apart from times. **Put in on purpose:** 300 changed numbers in the graph of `__safe_setindex!`. The checker refused 209, 78 were unreadable, and it accepted 13. By the theorem those are right too: they rename a register or change a lookup, and the rest of the graph doesn't depend on it.

## Repeat it

On the branch `rfc02/engines-fast`, which has `one-evaluator`:

```sh
git checkout origin/rfc02/trunk -- docs/frontier/rfc02/{melt,melt-proof,melt-proved}
export RATTLE=... ANTT=... JULIA=... EVAL_WORK=$(mktemp -d) JOBS=1
docs/frontier/rfc02/definition/check.sh --version
cd docs/frontier/rfc02/melt-proved
export TERM_DIR=$(bun ../one-evaluator/generate.ts | tail -1)/work
bun checked.ts tables blind              # the 30; about ten minutes
bun checked.ts method demo.jl f          # a method of your own: file, name, number of arguments
```

[DETAILS.md](DETAILS.md) has the rules for counting, [TABLES.md](TABLES.md) every method, also of the earlier draws, and [rows](rows) the raw results.
