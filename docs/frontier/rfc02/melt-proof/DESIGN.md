# The definition as its own compiler: the theorem

Julia is defined here by `move ours`, a function that takes a state one step further. A program in a small language, *Core* (16 instructions on trees of numbers, pairs and closures), computes it, provably. An untrusted specialiser runs that program on a state known only in part: one method, with unknown arguments, callers and heap. What remains is a graph of blocks on registers, without a trace of the interpreter. This page says what we claim of such graphs, why it holds, and what is open.

## The theorem

*Take any graphs. If the checker says yes to them, the driver that uses them as shortcuts can't be told from the definition: same states, counts of moves, pauses and reasons to stop.*

```antt
theorem : (graphs : List Graph) → accepted (watch step see calm) quiet graphs ≡ true →
  (s : State) (v : V) → S s v → (l : Log) (log : List V) → Schedule I l log → (blocks b fuel : ℕ) →
  Same see asks S O s l b fuel just
    (drive just just step see asked log quiet fuel (shortcuts blocks graphs log) b b 0 v)
```

A `Graph` is a program and its evidence, both plain data. The premises are all in the type: one Boolean, that `v` encodes the state `s`, and that `log` encodes the log `l`. `Same` is what was proved of the driver without shortcuts. [Julia.antt](fast/Julia.antt) has this for `move ours`, and [Carried](src/Carried.antt) for any step and view with correct programs.

The Boolean is `verdict`, for each graph. A function in [Rattle](checker/src/lib.rt), proved equal to it, answers yes for all ten graphs in 2.5 to 5 s of processor time (3.5 and 9 s by the clock in two runs on a busy machine), with at most 26 MB. `gcds`, with 1,060 blocks, takes 0.5 to 0.8 s of it.

**To trust:** AnTT's kernel with its built-in numbers, the definition and its encoding of states, and what `drive` and `exec` say. If the Boolean comes from the Rattle program, also Rattle's compiler, and the reader that brings step and graph into its memory: AnTT has not computed the Boolean itself, and the theorem takes it as a premise.

**Not claimed:** progress (a graph that stops at once is correct), how blocks become machine code, and anything about `main`'s own machine, whose driver needs a theorem of its own. A graph is used only in a state with one thread that waits for nothing, and only once the log has been read to its end: in any other state the driver is the definition alone. If the fuel runs out, the theorem gives the state and the count so far, and doesn't say that the definition would stop there.

## Why it holds

1. **One proved run, and search outside.** Which blocks to make and what to forget at a loop is search, and stays in TypeScript ([emit.ts](emit.ts)). The checker runs Core on *trees with registers* ([`reduce`](src/Reduce.antt)) and compares with the next block. Where the run would look into a register, it asks, and the evidence is the list of answers. So nothing is proved again when the specialiser changes.
2. **No loop invariants.** To generalise is to jump with a constant in a register: substitution commutes with building.
3. **A graph makes a prefix of moves.** Out of budget, declined, unknown caller: it stops *before* what it can't do, and the definition goes on. `compiled` ([Theorem](src/Theorem.antt)) says that it stops within the budget, in exactly the state after the moves that it reports, for all contents of the registers.
4. **No pause is skipped.** A state that shows a request, an end or an event must not be passed. Instead of a second checker, [Watch](src/Watch.antt) has a second *program*: `watch step see w` takes the step, looks at the state before it, and gets stuck unless the view was `w`, the view of a calm state. The same checker on that program settles both.
5. **The driver** ([Table](src/Table.antt), `held`) asks the graphs before each move, gives them at most the budget that is left, and offers nothing while the log has inputs.

## The entry

A graph fixes 128,000 to 145,000 nodes of the state at its entry, nearly all in the table of definitions. [Enter](src/Enter.antt) is the guard in the theorem: one walk down the block's pattern, which fills the registers on the way, builds nothing, and compares each part without registers as a whole. Proved: if it answers, the registers stand for the state.

If a comparison may stop at equal addresses, as in our Rattle code, and the state shares its definitions with the graph, an entry visits **57 to 69 nodes** in each of the ten graphs. In a TypeScript copy that took 1 to 4 µs on the busy machine. Without sharing it is all of them, 128,101 to 145,073 nodes, 3 to 17 ms. So the runtime must load a graph's constants from the state, once. A Rattle version of the guard isn't written.

Three lengths instead of an address would do in principle: `nothing-redefined` ([Stamp](src/Stamp.antt)) proves that definitions with equal lengths of types, modules and events, reached from the same state, are equal. Missing are that a table has only one encoding, and lengths that can be read without counting. It would only replace one address comparison.

## Faster loops, by a separate theorem

Registers *worked out from others*, such as a counter's old value, are equations on registers and have nothing to do with Julia. [Slim](src/Slim.antt) composes: if a checked graph matches every step of a leaner one, the leaner one keeps the property. The loop of `s` from the second pass ([melt-sink](../melt-sink)), on machine words with one budget test per 24 moves, goes through it ([Loop](fast/Loop.antt), [Drive](fast/Drive.antt)). Such a loop is an `Engine` for `held` and not yet data for the theorem above.

## What is open

* **Rows of the heap as data.** `two_boxes` and `per_round` can carry two rows through their loops with proof terms ([Writes](src/Writes.antt)). As data they stop there instead (19 blocks for 62, 31 for 145).
* **A redefinition spoils a graph,** also an unrelated one. To survive it, the table has to be a register, and the graph owes only its lookups. [redefine](../redefine) proves when the choice of a method stays.
* `fast.ts` takes loops on words, not loops that write to the heap. With `PATHS=1` the emitter doesn't finish on `gcds`.

## What the wide specialiser adds

**This was the plan. It's done, in a simpler way,** in [melt-proved](../melt-proved). One new line of a graph, `verify`, checks the whole expected answer of a shortcut before it's used. On success the checker may use the fact, on failure the graph leaves the state as it was. That covers cells of a vector and rows after a write, so the step and the table of shortcuts stayed as they are.

[specialise.ts](../melt/specialise.ts) melts 25 of 30 methods of Base that it hadn't seen, without certificates. [emit.ts](emit.ts) has the certificates and lacks those features. The checker replays the real step, so a feature is free if it only chooses *what to forget* or *what to ask*. It costs something if it *skips* a piece of Core. (Read in both scripts, not tried.)

| Feature | In emit.ts |
|---|---|
| Widening of loops, liveness | **As it is:** a hidden cell is a jump with that cell in a register. Take it first: `gcds` went from 1,018 blocks to 47 |
| Unknown caller; other views of a written store | **As they are:** `leave`, and `scan atKey` in the new heap |
| Stores bound at entry | **As it is,** with a `scan atKey` at the first use. To save that lookup, make the row a fact of block 0. Then the guard must look it up: a new lemma, no new rule |
| Loads from a store | **As it is:** `scan atIndex`, then `unpair` and `unnum`, which stop at a cell that is no word. Facts like "all cells are words" would only save tests |
| Known list, unknown index | **As it is,** with `scan atIndex` on the constant list. The wide script goes into the code behind the shortcut, and the checker doesn't allow that when the shortcut answers |
| Older rows kept after a write | **Two new rules** in [Rules](src/Rules.antt), from the lemmas in [Writes](src/Writes.antt): the row just written under a child reference, and an older one carried past it |
| Writes to a store (`Lists.set`) | **A new shortcut** in Core, with its proof and its case in [Natural](src/Natural.antt): `reduce` can't walk a list of unknown length. This changes the step |
| Repeated cells | **A new shortcut** of the same kind. It brought one method: later |
| Bit length, trailing zeros, integer to float | **Leave out.** Each needs a proof about its own piece of Core. Together they brought no method and doubled the code |

I'd take them in this order: widening, stores by `scan`, the shortcut for `set`, the two rules.

[COMMANDS.md](COMMANDS.md) has the commands.
