# What does one whole call cost?

[melt](../melt) turns the definition of Julia into straight code for one method, and [melt-sink](../melt-sink) keeps the changing words in registers. Both counted instructions; machine code was timed for one loop only. Here 13 small functions of `Base` are
called from outside, as machine code and with everything that a call needs: find the method, check that the state is one that this code was made for, compute, and write down the whole new state of the program. **The question: how far is that from Julia, and
where does the time go?**

**The answer: 94 to 501 ns a call, where `julia -O2` takes 1.8 to 3.2. The work itself is a few ns of it. Four fifths go into writing the state, which happens twice.** Nothing here comes within twice Julia's time.
The way out is to melt a caller together with what it calls, since nothing is written in between: a loop that calls `top_set_bit` 8 or 9 times gets to its answer in 20 ns, Julia in 9.5. All of this ran, and **nothing is proved.**

## Where the time goes

| Step | ns, median of the 13 | |
|---|--:|---|
| The test program's loop, and one call that does nothing | 6 | already more than Julia's whole call, its loop included |
| Find the method | 19 | a binary search among the 69 to 353 method bodies of that program |
| Check the state | 3 | the program, its version, the types, and for a vector its header |
| Compute | 3 | |
| Write the state before the last move | 52 | 34 to 156 pairs of numbers |
| Make the last move (the `return`), write the state after it | 60 | 34 to 162 pairs |

Each row is the difference between two versions of the same program, one of which returns a step earlier. So the split is measured; in rows of a few ns it's mostly noise.

The state is written twice because the last move doesn't melt when the caller is unknown: `melt` stops before it, and a second function reads that state and makes the move.

## What leaner versions would take

| ns a call | Everything | Remembered method | Only the last state | Only what changes | Only the answer | `julia -O1` | `julia -O2` |
|---|--:|--:|--:|--:|--:|--:|--:|
| `length` | 138 | 108 | 76 | 24 | 13 | 2.6 | 2.5 |
| `firstindex` | 141 | 104 | 63 | 25 | 12 | 2.5 | 3.0 |
| `eachindex` | 132 | 102 | 70 | 23 | 16 | 2.2 | 3.2 |
| `midpoint` | 164 | 156 | 79 | 30 | 13 | 1.9 | 1.9 |
| `top_set_bit` | 176 | 150 | 84 | 29 | 13 | 2.4 | 2.4 |
| `bswap` | 121 | 88 | 66 | 23 | 14 | 1.8 | 1.9 |
| `-` | 137 | 98 | 60 | 25 | 13 | 1.8 | 1.8 |
| `<` | 105 | 88 | 58 | 26 | 12 | 1.8 | 2.0 |
| `axes1` | 152 | 127 | 90 | 25 | 15 | 2.6 | 2.5 |
| `unchecked_oneto` | 209 | 156 | 95 | 21 | 12 | 1.9 | 2.4 |
| `>` | 94 | 85 | 55 | 23 | 15 | 2.3 | 1.9 |
| `*` | 141 | 107 | 70 | 28 | 13 | 2.3 | 2.3 |
| `collect_to!` | 501 | 468 | 264 | 33 | 16 | 2.8 | 2.8 |
| `s` | 360 | 346 | 144 | 41 | 20 | 11.5 | 9.5 |
| `sum16` | 238 | 218 | 135 | 38 | 25 | 11.8 | 2.9 |

Medians of 15 rounds of a million calls on a busy machine (load 61 to 82 on 32 threads). Each of our columns but the first also has the *remembered method*: the place of the call keeps which method it found last time, and compares four numbers.

* **Only the last state** writes the state once, after the last move. It needs nothing that isn't here.
* **Only what changes** writes the few numbers that differ from call to call (3 to 8), and a number for the shape of the rest. **Nothing is lost:** the test program makes the whole state from it at every stop, before and after the last move, and it's
  the same. But nobody reads this form yet. An interpreter that went on from here would have to, and that cost isn't in the number. So for a caller that is interpreted, read it as a lower bound.
* **Only the answer** is what's left if the caller is melted code too and needs no state at all. Two fifths of it is the test program's own loop and call.

`collect_to!` copies nothing, since what it copies from is at its end. Its program was exported for this, since the one in `melt` lacks a method. `s` is a loop over `top_set_bit` up to 16 (a number from 1 to 16), `sum16` adds the numbers from 16 down to 1; they aren't among the 13.

## What isn't in it

* **Every call comes from outside,** with nobody waiting, one thread, and one set of argument types for each method, known beforehand. There's no search among subtypes.
* **None of the 13 writes to the heap.** The heap is a constant; the vectors have 0 to 15 elements and are never read, only their headers.
* **[methods.tsv](methods.tsv)** counts instructions instead, for the ten methods of `melt` and 19 of its first lot, before and after registers. `StepRange` isn't in registers: a move there throws on one side of a test, which is left to the interpreter, and goes on on the other. The script doesn't split such a move.

## How we know

* **The machine code stops where it should:** 109,150 states that it returned, for every budget of moves up to the end and beyond, in five of its versions, are the same as our interpreter's. It also refuses a call from another version of the program, with other types, or with a vector that it doesn't know.
* All versions and Julia give the same sum of answers over the million calls.
* The interpreter and `melt` share their arithmetic, so that comparison isn't independent; [melt](../melt#how-we-know) says how far it was compared with the proof checker.

## Repeat it

On the branch `rfc02/engines-fast`, with [melt's setup](../melt#repeat-it), and `melt`, `melt-sink` and `plain-rattle` from here beside this folder. `KIT` as in [melt-sink](../melt-sink#repeat-it).

```sh
export KIT=... JULIA=...
nice -n 19 ./repeat.sh                       # an hour or so; SAMPLES=3 ROUNDS=1 for a short check
diff methods.tsv $EVAL_WORK/methods.tsv      # timings.tsv has the times of the run above
```

[machine.rt](machine.rt) is the frame of the program, [emit.ts](emit.ts) writes the rest, [check.ts](check.ts) compares the states, [time.ts](time.ts) takes the times. The columns of [timings.tsv](timings.tsv): `floor`, `find`, `guard`, `word`, `save` and `full` are the rows of the
first table, each with all before it; `cached`, `last`, `compact` and `answer` the columns of the second; `shaped` is `compact` without the remembered method.
