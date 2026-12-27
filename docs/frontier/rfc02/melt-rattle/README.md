# From a checked graph to a proved Rattle function

[melt](../melt) turns a Julia method into a small graph: tests, sums and jumps, with each block standing for one state of the evaluator. [melt-proof](../melt-proof) has a proved checker for such graphs. But a graph is only data. **The question: can a script print a graph as a Rattle function, together with a proof that the function does what the graph does?**

**The answer: yes, in two ways, and neither is fast code for a whole method yet.**

| | The word printer | The wide printer |
|---|---|---|
| Which methods | 8 of melt's 10 examples: numbers only | all 35: the 25 of [melt-proved](../melt-proved), drawn by lot, and the 10 examples, also those that write to memory |
| What it prints | the method itself: its numbers, tests and jumps stand in the Rattle code, on 64-bit words | **the method's shape:** the kinds of its instructions and how they branch. The numbers, constants and targets of jumps are read from the graph when the program starts |
| Values | machine words | trees and numbers of any size, as in the evaluator, so probably slow (not timed) |
| Same graph as the checker's? | a script says so | **proved:** the function reads the graph, runs the proved checker on it, and refuses to load it if the answer is no |

## What is proved

**The word printer.** A function gets a budget of moves and the method's arguments, and returns the number of moves made, the block where it stopped, and the block's registers. It has no precondition: its contract, `Agrees`, holds for every 64-bit budget and argument, and `exact` says that count and state are exactly those of running the graph. So a function that gives up early for no reason breaks its contract.

Two theorems connect that with Julia: `From*.from-image`, one for each method (from the state that a real call leaves, the evaluator arrives where the function says), and `joined` in [Join.antt](Join.antt) (a driver that uses the function gives the same answer as one that doesn't, if a guard recognises the state). [Used.antt](Used.antt) shows for the sum that this isn't an empty promise.

**The wide printer.** `link` takes a graph and its evidence. Either it refuses, or what it returns means exactly that graph, and the checker has accepted it. The function then does what the graph does, for every budget and all registers, and returns the whole state, memory included. No precondition here either. **But only for registers that fit the first block's facts, such as "this vector has its memory there", are these the moves of Julia's evaluator** (`Link.linked`). Nothing here checks that a running program fits them.

## Long vectors, and two names for one vector

* **Room for more than twelve elements:** the trial's own reader of arguments, a script, refuses vectors that long for methods that write to them. The functions don't know that limit. We took the refusal out and gave `add_to!` vectors of 13 and 20 elements: the graph wrote the first twelve, then a guard failed and it stopped, in the definition's own state.
* **Two names for one vector:** covered by the theorem, since each lookup is made in the current memory. `add_to!(a, a)` came out right, with up to twelve elements.

## What it doesn't say

* **Nothing was timed.** The times in [melt-sink](../melt-sink) and [melt-base](../melt-base) belong to other code.
* The word functions run inside a real program in [melt-run](../melt-run). The wide ones don't run in any.
* The wide graphs use the evaluator's plain step, without a look at whether it should pause. So the theorem about a driver doesn't cover them as they are.

## What has to be trusted

* **For both:** which method the graph is for, Verne's lowering, the export of the methods, and the way the evaluator's step is written into the file.
* **For the word printer also** that the checker and the contract mean the same graph. [verify.ts](verify.ts) reads one file twice, and nothing proves that the two agree.
* **For the wide printer also** the reader that turns the file's bytes into a graph, and the one that finds the registers for given arguments.
* AnTT and Rattle, with Rattle's compiler.

## How we know

A second person ran both scripts again.

* **Wide:** 35 graphs loaded, and 4,114 results (moves and the whole state, at various budgets) are the definition's. Ten changes in the printed code: Rattle refused nine, among them a skipped check, a dropped guard and a budget that isn't spent. The tenth swapped the two sides of a `+`, which is right.
* **Word:** the printed files came out byte for byte the same, 17,120 results match, and one wrong instruction in each of the eight functions was refused eight times. Of 549 changed numbers in four graph files none gave the same contract; the checker accepted four, which rename a register that nothing reads.

Rattle's verdict on unchanged files may come from Bazel's cache.

## Repeat it

The branch `rfc02/engines-fast` must be in your clone, since the scripts take the evaluator from there.

```sh
export RATTLE=... ANTT=... EVAL_WORK=$(mktemp -d)
nice -n 19 docs/frontier/rfc02/melt-rattle/run.sh      # the 35, on this branch; some minutes
nice -n 19 docs/frontier/rfc02/melt-rattle/scalar.sh   # the 8, on rfc02/engines-fast with melt, melt-proof, melt-sink and melt-rattle from here
```

`RATTLE` is Rattle's checkout, `ANTT` the proof checker. [WIDE.md](WIDE.md) and [DETAILS.md](DETAILS.md) say how the two printers work, and [TABLES.md](TABLES.md) has every method.
