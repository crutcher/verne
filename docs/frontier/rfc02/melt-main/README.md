# Does the evaluator that Verne ships melt too?

[melt](../melt) works out ahead of time everything in *our own* definition of Julia that doesn't depend on a method's inputs. Verne has a second definition, the one that its evaluator is proved against:
[EvalIr.antt](../../../../crates/verne/eval/specs/EvalIr.antt), with one step called `move`. **The question: can a method be melted from that one, with a proof that Verne's evaluator still gives the same answer?**

**The answer: yes, proved, for two very small methods** (`f(x) = x + 1` and a sum in a loop). **But the general step itself doesn't melt yet:** AnTT first simplifies it for one method, statement by statement, and the result of that is what melts. Nothing is
installed in Verne, and nothing was timed.

## How it goes

1. Verne's own lowering turns the Julia file into numbered statements: 4 for `f`, 18 for the sum.
2. For each statement [inspect.ts](inspect.ts) asks AnTT to simplify `move` with that statement known and all values unknown. What's left is a row: this frame becomes that frame.
3. [prove.ts](prove.ts) writes the rows as a table in the small language that `melt` reads, with two equations for each row, for all values: **`move` does this, and the table does this.** AnTT checks both by computing.
4. The table melts: 9 blocks and 51 instructions for `f`, 71 blocks and 1,030 instructions for the sum. A second graph comes from [melt-proof](../melt-proof), and with it a proof that it does what the table does.
5. [link.ts](link.ts) joins the two proofs.

## What the theorem says

`sameListener`, once for each of the two methods: run the melted code from the method's first statement with some budget of moves. If it stops in a running state after k moves, then Verne's evaluator, going on from that state with k moves fewer, gives exactly the
answer that it gives from the beginning. (The evaluator here is `s_listen`, which makes moves until the program ends, prints, or has used up its budget.)

**It holds for** every argument, whoever is waiting for the method to return, every limit on moves and on fuel, every limit on the depth of calls, any world number and any top-level code.

**It doesn't cover**

* **the last move.** When the method returns or runs out of fuel, the theorem says nothing and the evaluator does that move itself. It doesn't say either how far the code gets: that was checked on 13 runs, all of which get to the last move;
* **a real run of Verne.** The table of methods holds this one method, and `Main` holds one name, the function. With `Base` loaded, or a second global, a name like `+` could mean something else, and the equations no longer apply as they stand;
* **the call.** It starts inside the method, at the first statement. Choosing the method, and recognising at run time that a state is one that this code may start from, isn't there;
* **the newest `main`.** This is the evaluator as on this branch, from commit `e3caf81f5` of 2026-12-26. By `df4811234` about a thousand lines of `EvalIr.antt` had changed; `s_listen` is there a case of a listener that also answers calls to foreign functions.

**What each row assumes:** the method and the statement, which kind of value each operand is (`link.ts` proves that this holds at every statement the method can get to), names of one byte, and that some fuel is left. A row for `return` also assumes that nobody is waiting, but the
theorem never uses that row.

**What has to be trusted:** the printer of the lowered code and [lower.ts](lower.ts), which reads it back in (it fills in the number of arguments, and position 0 in the file); the declarations of Rattle's types that [stage.ts](stage.ts) rebuilds for
AnTT; and AnTT with its built-in numbers, characters and strings. If the printed code were wrong, the theorem would be about another method.

## How we know

* AnTT checks everything from source: 2,729 declarations, none refused. Among them are 196 moves of 13 runs, spelled out one by one from the method's first frame, and 50 stops at chosen budgets.
* **Three mistakes put in on purpose are refused:** `+ 2` for `+ 1` in a row, in the table, and in the melted graph.

## Why not the general step?

[whole.ts](whole.ts) tries: `move` needs 1,364 definitions, and [one-evaluator](https://github.com/crutcher/verne/tree/rfc02/engines-fast/docs/frontier/rfc02/one-evaluator)'s translator, which was made for our own definition, takes 12 and stops at `bind_step`, whose result type has two type arguments.
What else is in the way, from reading and not from trying:

| What `move` uses | What it would take |
|---|---|
| Statements and operands, from another crate | nothing new: a fixed table for each method |
| Lists of slots and results, fuel, callers | the numbers and pairs that the small language has |
| `Int64` | arithmetic with an explicit remainder; other widths and floating-point numbers come later |
| Strings, names, function values | tables of bytes and numbers |
| Method choice and subtyping | walks over lists; a proof of its own for a shortcut |
| Printing and calls to foreign functions | stop there and let the evaluator do it |
| Functions inside the definition (lenses) | simplify them away first |

## Repeat it

On the branch `rfc02/engines-fast`, with [melt's setup](../melt#repeat-it), and this folder and `melt` from here beside it. It was checked with an earlier [melt-proof](../melt-proof), whose compiler takes other arguments, and stops with an error on today's. So take that one from
`7c16542c3`: `git checkout 7c16542c3 -- docs/frontier/rfc02/melt-proof`. A minute, once the printer is there.

```sh
bazel build //crates/verne/lower/driver:lower_driver_unproved    # Verne's lowering as a program; no proofs
export LOWER=$PWD/bazel-bin/crates/verne/lower/driver/lower_driver_unproved
cd docs/frontier/rfc02/melt-main
nice -n 19 bun run.ts --no-cache      # rows, tables, graphs, proofs, 13 runs
nice -n 19 bun inspect.ts             # only the rows, as AnTT simplifies them
nice -n 19 bun whole.ts               # how far the general step gets
```

With a folder of Rattle's libraries compiled without proofs (`KIT`), [driver.sh](driver.sh) builds the printer in seconds without Bazel; there's no script here that makes such a folder.
