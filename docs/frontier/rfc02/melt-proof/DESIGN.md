# The definition as its own compiler: the theorem

Julia is defined here by `move ours`, a function that takes a state one step further. A program in a small language, *Core* (16 instructions on trees of numbers, pairs and closures), computes it, provably. An untrusted specialiser runs that program on a state known only in part: one method, with unknown arguments, callers and heap. A graph of blocks on registers remains, without a trace of the interpreter. Here is what we claim of such a graph, and why it holds.

**Both theorems below are proved,** without holes or axioms (`bun check.ts`, 8 s from nothing). Graphs of ten Julia methods pass the check in AnTT, but two of them stop a third of the way or sooner; [the README](README.md) has the results and their limits. What is left makes the check faster and joins the graphs to the driver.

## The choice: search outside, one proved run inside

| | Proved once | When the specialiser changes |
|---|---|---|
| (a) prove the specialiser | its 500 lines, every heuristic | prove again |
| (b) prove each output | nothing | nothing, but each method needs a proof about whole states |
| **(c) chosen** | `reduce`, Core on trees with registers: 114 lines, 400 of proof | nothing |

Which blocks to make, what to forget at a loop, when to give up: that is search, and stays in TypeScript ([emit.ts](emit.ts)). The output is *right* because Core, run on a tree with registers, arrives at the tree of the next block. `reduce` is that run. Where it would have to look into a register, it asks. The certificate is the **list of answers**, with a short proof term for the facts they rely on. AnTT repeats the run and compares by `refl`.

**To trust at the end:** AnTT's kernel with its built-in numbers, the definition and its encoding of states, and 156 lines that give graphs their meaning ([Tree](src/Tree.antt), [Residual](src/Residual.antt)). Turning blocks into machine code is a separate question.

**Cost in AnTT,** one core: `*` (5 blocks) 4 to 9 s. `s`, a loop (90 blocks), 44 s and 1.8 GB. `gcds` (1,060 blocks, about 30,000 instructions) 274 s and 13 GB. A checker in Rattle, modules 3 to 5, should need about a second for `gcds` (a guess), but adds Rattle's compiler to what is trusted.

**I'd change my mind** if certificates came to need long proofs, or if some method had to be *guaranteed* to compile. Only (a) can promise that.

## The language

A block has a *state* (a tree with registers), *facts* that it relies on, and a *body*:

```
body ::= leave | jump k block registers | covers k body body        stop; k moves are done; is the budget ≥ k?
       | down x r body body | arith r op a b body                   x = 0 or x = r + 1; r := a op b
       | scan r shortcut tree body | unpair x l r body | unnum x r body
```

`exec p blocks moves b s` returns `{moves; state}`: how far it got, and the state, which it builds only there. Whatever can fail is a line that stops.

## The first theorem

*Started on registers that stand for a state, a checked graph stops within the budget, in exactly the state that the definition reaches after the number of moves that the graph reports.*

```antt
compiled : (c : Code) (q : V) (p : Program) → Checked c q p →
  (j : ℕ) (b : Block) → get_elem? p j ≡ some b → (s : Regs) → All s b.facts → (blocks moves : ℕ) →
  let x = exec p blocks moves b s in (x.moves ≤ moves) × Moves c q x.moves (build s b.state) x.state
```

`Moves` is a chain of runs of the definition. [Hit.antt](src/Hit.antt) says the same with `move ours`, and no Core is left in it.

* **Out of budget, declined, unknown caller:** the graph stops *before* what it can't do, and the definition goes on from there. A decline at the entry is 0 moves and the same state. So the claim is about an exact prefix of moves, not about calls.
* **Unknown parts** are registers. The claim holds for all their contents, also senseless ones. Core's own fuel is hidden in `Moves`.
* **As a shortcut in a loop** (RFC 14, and `Budget` on `main`): `offered` gives nothing, or `(k, t)` with `0 < k ≤ budget` and a chain of `k` moves. [Pause.antt](src/Pause.antt) proves for *any* loop that such hits change no answer. By its form it serves both machines, but `main` needs graphs made from its own move.
* **Not claimed:** progress, as a graph that stops at once is correct. That no state on the way asks for anything is a check of its own (`silent`, module 6).

## The second theorem

The first already covers words in registers, states built only at stops, one budget test per trip of `k` moves, and a twin loop for short budgets: a block may lie `k` checked moves after another. It doesn't cover registers *worked out from others*, such as a counter's old value or a heap write that waits. Those are equations on registers and have nothing to do with Julia. So [Slim.antt](src/Slim.antt) is a **separate theorem, composed with the first**. Take blocks over registers of any type, each with a function that builds the state at a stop, and a relation `Mirror` between old and new registers. If the checked graph matches every step, with equal counts and `Mirror` kept, the new blocks have the first theorem's property. [Light.antt](src/Light.antt) does it for a loop that no longer adds up its sum. [Words.antt](src/Words.antt) has the equations on 64-bit words that Julia's loops need.

## The hard spots

| | What deals with it |
|---|---|
| Loops that close on generalised facts | No invariant is needed. To generalise is to *jump with a constant in a register*: `refilled` (substitution commutes with building), and `entering` for the facts |
| Unused work that could have failed | Kept as a line that stops. Only what can't fail may go: module 8 |
| Shortcuts on unknowns | The owed `shortcut op (build s e) ≡ some (build s t)` holds by `refl` for a variable `s`, so for every completion. Outside AnTT: module 3 |
| Remembered writes | Two laws of maps, ill-formed ones too: module 2 |

## What remains

Fixed statements with holes are in [open/src](open/src) (`bun check.ts open`). Sizes are guesses, in lines.

| | Module | Says | Size | Needs |
|---|---|---|---:|---|
| 1 | Equal | equality tests; match a state against a block | 150 | |
| 2 | Store | lookup after insertion | 150 | |
| 3 | Natural | eight shortcuts on trees with registers | 400 | |
| 4 | Rules | facts and evidence as data | 250 | 1, 2, 3 |
| 5 | Checker | `verdict p w ≡ true → Checked c q p` | 300, Rattle 1,000 | 4 |
| 6 | Turn | the driver with hits is still correct; `silent` | 250 | 1 |
| 7 | Library | two checked graphs side by side | 120 | |
| 8 | Tidy | unused lines go | 200 | |

Start with 2, 6 and 7, which are useful without a Rattle checker.

**Doubts.** At the entry, thousands of fixed nodes must be the expected ones. Comparing them is too slow for each call, so it takes a stamp for "nothing was redefined" and a theorem about it. And `emit.ts` writes one move per block and forgets heap writes, so it gives up earlier than the experiment on `two_boxes` and `per_round`, where they read an object back.

**Try it.** `bun real.ts '*' s` compiles methods, checks them, and proves the theorem about `move ours` for each. On an overloaded machine that took 37 s and 215 s.
