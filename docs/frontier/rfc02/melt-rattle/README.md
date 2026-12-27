# From a checked graph to a proved Rattle function

[melt](../melt) turns a Julia method into a small graph: tests, sums and jumps, with each block standing for one state of the evaluator. [melt-proof](../melt-proof) has a proved checker for such graphs. But a graph is only data, and the fast code of [melt-sink](../melt-sink) is a separate program that nobody proved. **The question: can one script print a graph as a Rattle function, together with a proof that the function does what the graph does?**

**The answer: yes, for eight of melt's ten small methods.** Rattle accepts all eight, and the checker accepts the graph of each. The other two write to memory, which the printer can't do.

| Method | What it is | Rattle, in lines | Its contract and proof |
|---|---|---:|---:|
| `s` ([sum](sum)) | a loop that adds up | 113 | 228 |
| `*` ([product](product)), `>` ([greater](greater)) | one operation on two numbers | 31, 47 | 92, 126 |
| `f`, `g`, `raise_word` | short, without a loop | 47, 31, 31 | 126, 92, 92 |
| `gcds` | a loop with subtractions | 317 | 390 |
| `pairs` | a loop in a loop | 389 | 397 |

All 2,549 lines are printed. For one method a person writes only its name, in [examples.ts](examples.ts).

## What is proved

A function gets a budget of moves and the method's arguments, and returns the number of moves made, the block where it stopped, and the block's registers. **It has no precondition:** the contract, `Agrees`, is what it promises for every 64-bit budget and argument. The theorem `exact` says what that means: **count and state are exactly those of running the graph.** So a function that gives up early for no reason breaks its contract, and one that stops within a loop hands over the exact state.

Two theorems connect that with Julia. AnTT takes two things there as premises: that the function meets its contract (Rattle proves it) and that the graph is good (the checker says so).

* **`From*.from-image`, one for each method, written by [image.ts](image.ts):** for all arguments, start in the state that a real call of the method leaves, with one thread and nobody else calling. Then the evaluator, making as many moves as the function says, arrives at the state that the function returns.
* **`joined` in [Join.antt](Join.antt):** a driver that uses the function as a shortcut gives the same answer as one that doesn't. It needs a guard that recognises the state. [Used.antt](Used.antt) shows for `sum` that this isn't an empty promise: a guard, proved right, finds the argument 5 in the state after a real call and declines a value that isn't a state, and the graph makes 134 of 200 moves from there.

## What it doesn't say

* **Nothing runs Julia with these functions yet.** The guard is a definition in AnTT, not a program, and there is one only for `sum`. Reading the arguments out of a state and writing the new state back isn't covered either.
* **Nothing was timed.** The times in `melt-sink` and [melt-base](../melt-base) belong to other code.
* **Numbers only.** No writes to memory, no vectors, and only the shapes of branches and loops that the eight need. How many other methods it can print hasn't been tried.

## What has to be trusted

* **That the checker and the contract mean the same graph.** One script, [verify.ts](verify.ts), reads one file twice: it gives it to the checker, and prints it as the AnTT data in the contract. Nothing proves that the two agree.
* Verne's lowering, the export of the methods, and the way the evaluator's step is written into that file.
* AnTT and Rattle, with Rattle's compiler.

Not trusted: the scripts that find the graph and print the function, contract and proof. If they make a mistake in the function or its proof, Rattle refuses it.

## How we know

The script made the graphs and the proofs again, and the printed files came out byte for byte as they are here. (Rattle's verdict on unchanged files may come from Bazel's cache.) Then, put in on purpose:

* **One wrong instruction in each of the eight functions** (`+` for `-`, `<=` for `<`, a move too few in the count): Rattle refuses all eight.
* **One changed number at a time in four of the graph files, 549 in all:** the contract changed every time, or the file couldn't be read. The checker still accepted four, where the change renames a register that nothing reads.

The compiled functions also give the same 17,120 results as an interpreter in the script.

## Repeat it

On the branch `rfc02/engines-fast`, which has `one-evaluator`:

```sh
git checkout origin/rfc02/trunk -- docs/frontier/rfc02/{melt,melt-proof,melt-sink,melt-rattle}
export RATTLE=... ANTT=... EVAL_WORK=$(mktemp -d)
nice -n 19 docs/frontier/rfc02/melt-rattle/run.sh
```

`RATTLE` is Rattle's checkout, which Bazel also wants beside this one, and `ANTT` the proof checker. [DETAILS.md](DETAILS.md) says how it works.
