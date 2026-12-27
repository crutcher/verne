# From one move at a time to one trip round the loop

[melt](../melt) turns [the definition of Julia](../definition) into straight code for one method, but that code still writes the whole state anew after every move. Here a second pass keeps only the words that change
in registers and goes from one loop head to the next in one piece. **The question: does it get as short as a compiler's loop, and can it still stop after any move with the exact state?**

**The answer: yes to both, for eight small methods that nobody called.** The loop of `s`, which adds up `n + (n-1) + … + 1`, falls from 633 counted instructions a trip to 8. **It ran; nothing is proved.** This is the whole loop, as
[print.ts](print.ts) writes it:

```rust
if (0u64 as i64) < (r1363 as i64) {
    if left < 24 { /* rebuild the state at the loop's head, then take `left` single moves */ }
    left -= 24;
    r1194 = r1194.wrapping_add(r1363);
    r1363 = r1363.wrapping_add(18446744073709551615u64);
    continue;
}
```

A trip is 24 moves of the definition, so the budget goes down by 24 at once. If fewer are left, the code rebuilds the state and the slower code from `melt` takes the rest one by one.

| Method | Instructions a move, `melt` | In registers | With the last state written out | A trip of the loop, before and after |
|---|--:|--:|--:|--:|
| `s`, a sum | 25.45 | 0.36 | 0.99 | 630 → 8, for 24 moves |
| `gcds`, by subtraction | 26.78 | 0.28 | 0.74 | 953 or 968 → 9.6, for 35 or 36 |
| `pairs`, two nested loops | 28.63 | 0.42 | 0.92 | 709 → 9.6, for 22 |
| `per_round`, a new object in each round | 27.44 | 0.47 | 1.63 | 936 → 16, for 33 |
| `sfield`, a sum in a field | 27.05 | 0.32 | 1.27 | 1,229 → 13, for 44 |
| `twice` | 25.33 | 0.32 | 0.59 | 630 → 8, for 24 |
| `two_boxes`, `two_fields`, no loop | 26.48, 24.98 | 0.40, 0.33 | 3.23, 2.94 | |

Averages over 1,000 inputs, first trips included (a steady trip of `s` costs 633 before). An instruction here is an operation on registers, a branch, a jump, or a store; [melt](../melt) says what it counts. Loading the method and checking
its entry aren't counted.

## How fast, against Julia

Only `s` has machine code, through Rattle at `-O3` and without a proof. Medians of 15 runs on a busy machine, for one call that also writes the last state:

| | This code | The same sum in plain Rattle, `-O3` | Julia 1.14.0-rc1, `-O1` | Julia, `-O2`, its default |
|---|--:|--:|--:|--:|
| 1,000,000 trips | 262 µs | 203 µs | 340 µs | **some 2 ns** |
| 16 trips | 101.5 ns | 6.3 ns | 8.0 ns | some 1 ns |

**It isn't faster than Julia.** At `-O1` Julia does one addition at a time, where Rattle's compiler does four; that is the whole lead. At `-O2` Julia sees that the sum has a formula and doesn't loop at all. Our code can't do that as it
stands, since it has to count moves. What the table shows: counting moves and staying able to stop costs a third over the plain loop when it's long. A short call pays some 90 ns for writing the state.

## How we know that it stops right

* **Every stop is the whole state:** heap, tasks, methods, all of it, compared with our interpreter of the definition: budgets 0 to 50, one in between, the exact number of moves and a larger one, for 1,000 inputs a method (423,591 stops).
  Those runs are short, 15 trips for `s`. [long.ts](long.ts) takes up to 900 trips and 304 budgets for each method, most of them drawn at random, and holds them against `melt`'s code one move at a time.
* **The budget counts moves:** each path carries the list of the moves that it replaces, and `table.ts` holds that list against the moves of the older code, one by one.
* **The machine code too,** for `s`: 1,108 stops for eight values of `n`, the edges of `Int64` among them, and the first 4,200 budgets for `n = 170`, where the loop runs with vectors.
* **A mistake is found:** with a wrong constant in the code that rebuilds a register, `long.ts` fails.

None of this shares nothing: our interpreter and `melt` use the same arithmetic. [melt](../melt#how-we-know) says how far that was compared with the proof checker itself.

## Where it stops

* Only methods that `melt` melts whole, with nobody calling, `Int64` arguments, one thread. It knows words, comparisons of short lists, and writes to the heap whose reads `melt` has already resolved.
* **Writes to the heap pile up** in a list until the call stops, and are done then. A loop that makes a million objects needs room for a million entries.
* The budget is fixed when the call begins. To stop a running call from outside you'd have to give it small budgets.
* A proof would relate the few registers at a loop's head to the whole old state, and show that one trip is exactly 24 moves; and that the state it writes at the end is the one it stands for.

## Repeat it

On the branch `rfc02/engines-fast`, with [melt's setup](../melt#repeat-it) and this folder beside it. `KIT` is a folder with Rattle's standard library compiled without proofs (`lib/*.rti`); there's no script here that makes one.
Without it everything runs but `time.ts` and the second line for `long.ts`.

```sh
unset STARTS; export STARTS=$(bun cases.ts)
SAMPLES=30 nice -n 19 bun table.ts     # the first table; without SAMPLES as above
nice -n 19 bun long.ts
nice -n 19 bun list.ts                 # each path of `s` and `gcds`, instruction by instruction
nice -n 19 bun print.ts                # the program for `s`
nice -n 19 bun time.ts                 # builds it, checks 1,108 stops, then 15 pairs of runs for each comparison
nice -n 19 bun long.ts rattle
for o in 1 2; do julia -O$o --startup-file=no bench.jl 1000000 64; done    # nanoseconds for 64 calls
```
