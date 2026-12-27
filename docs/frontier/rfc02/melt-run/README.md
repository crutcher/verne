# A Julia program that runs with proved shortcuts

[melt-rattle](../melt-rattle) has eight small Julia methods as proved Rattle functions. Nothing used them. **The question: can an interpreter of Julia use them inside a running program, and is that right at every stop, and faster?**

**The answer: right at every stop we tried, and a little faster:** 1.34 times for a program that calls a sum in a loop, 1.14 times for one that calls all eight. That's against our own interpreter, which is very slow. Julia takes about a tenth of a microsecond for what takes us seconds.

| Whole program | Without shortcuts | With them | `julia -O2` |
|---|---:|---:|---:|
| 24 calls of a sum, 7 bytes written | 3.29 s | 2.45 s | 0.12 µs |
| each of the eight once or more, 2 bytes written | 0.78 s | 0.68 s | 3.1 µs |

## Where the time goes

**Writing.** In the first program with shortcuts, 84% of the interpreter's own steps' time goes into the seven calls of `write`, one byte each: it goes through Julia's stream code, one small step at a time. The shortcuts take over almost two thirds of all steps, but the cheap ones. All 49 looks at them together, including the work of the functions, take 0.2 ms.

So a shortcut costs next to nothing here, and what's left to gain is in the library code that isn't melted. Of the eight only the sum matters in the first program; adding `>` changed nothing that could be told from noise.

## Is the comparison fair?

Between the two columns in the middle, yes: one binary, the same loaded tables, the same loop around it, each run starting with an empty cache, in turns, and startup and loading left out. **But it says nothing about Verne's own evaluator.** This interpreter runs our research definition, translated as a whole, and takes some 0.3 ms for a step. With a faster one, the gain could be larger or smaller.

## What was checked

* **Every stop.** A run may be stopped after any number of steps. At 25,382 stops the state, the count, what it asks for and every byte written are the same with and without shortcuts. That's every possible stop of three programs, the first one twice (with the sum alone and with all eight).
* **An exception thrown into a waiting caller,** and a caller that goes on after a shortcut.
* **A method that is replaced while the program runs:** the shortcut is used before, and declined after.
* The answers and the bytes are Julia's.

## What is proved

A shortcut first compares the state with the pattern that its graph starts from. **If it matches, the function's result is the state that the interpreter would reach, in as many steps, within the budget,** and nothing is written or asked for on the way ([Prefix.antt](Prefix.antt)). For this the graphs were made again, so that they stop before they look at the caller.

## What has to be trusted

* **That the checker, the functions and the table of patterns are about the same graphs.** Scripts write all three ([stage.ts](stage.ts), [connect.ts](connect.ts), [pack.ts](pack.ts)).
* **The loop around it all,** which picks a candidate, answers requests and counts: tested, not proved.
* Julia's lowering, the export, the top-level frame that replaces a method, which was written by hand, and AnTT and Rattle.

## Repeat it

The branch `rfc02/engines-fast` must be in your clone.

```sh
export RATTLE=... ANTT=... JULIA=... EVAL_WORK=$(mktemp -d)
nice -n 19 docs/frontier/rfc02/melt-run/run.sh
```

It takes some ten minutes, and times nothing if the machine is busy. [DETAILS.md](DETAILS.md) says how it works.
