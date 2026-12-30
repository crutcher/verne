# May this call still use the compiled loop?

**Claim.** After functions were added or replaced, a check of one bit and one number decides at run
time whether a call may use the compiled gcd loop of [the folder beside this one](../verified). If it
says yes, the compiled loop runs, otherwise Verne does. **Either way the call does what Verne would
do.** That is proved. The check doesn't look at the program: it relies on a proof made beforehand for
that state of the program, and there are five of them here.

**For which programs.** One loop, [subtraction gcd](../cases/gcd.jl), installed as `Main.f`, on
Verne's small `Base`.

**The example.** Take a program with gcd as `f` and a second function `g` that calls `f` in a loop.
Start `g`, pause it, and replace `f` by `f(n) = 99`. Now the *same* program has two right answers for
`f(14)`. A new caller gets **99**. The paused `g` keeps the functions of the time when it started, as
Julia's rules say, and for it `f(14)` is still **7**. The check compares that age: at the old age the
compiled loop runs, at the new one it doesn't.

## What is proved

**The check is safe** ([Register.antt](Register.antt), `guarded-slot`). The Rattle function
[`guarded`](gate/src/lib.rt) takes a *slot*, which is the bit and the age that it is good for. It
reads the age of the calling frame itself. For every slot that has a proof behind it, every frame
age, input word, fuel, step budget and cap on laps, with room for two frames, its contract implies
that of Verne's listener: the same state at a pause; the same result, machine and backtrace at a
stop. The call is again the fixed caller that fetches `Main.f`, calls it on one `Int64` and returns.

**What a slot's proof consists of** (`Ticket`, printed by [generate.ts](generate.ts), with
[World.antt](World.antt)). For one program and one age:

- the name `f` leads to the same function, and a call of it selects the gcd body, for every `Int64`;
- `<` and `-`, which the loop uses, are still `Base`'s own at that age;
- the four steps from the call into the loop leave the state that the loop's proof expects.

The name, the age and the number of the method together aren't enough: two programs agree in all
three, and one of them answers 99 (`collision`). Nor is the same code enough: with `<` replaced, `f`
is the same and does something else (`same-code`, `dep-rejected`).

**Five slots, from five ways to get there** ([Ledger.antt](Ledger.antt), `guarded`). The gate knows a
fixed table of histories. Any other history gets no slot, and Verne runs.

| After installing gcd | Age of the caller | Slot |
|---|---|---|
| nothing more | new | yes |
| `g` added | new | yes |
| `g`, a method `rem` in `Main`, then `f(n) = 99` | from before the changes | yes |
| the same | new | no |
| `rem` alone (gcd doesn't use it) | new | yes |
| `rem`, then `<` replaced | new | no |
| `f(n) = 99` first, then gcd again, now under another number | new | yes |

**A caller that was paused** ([Nested.antt](Nested.antt)). `g` stops after two steps, `rem` and the
new `f` are installed, and `g` goes on. Its first call of `f` may use the compiled loop, for every
input of `g` and all budgets, at the depth limit of Verne's command line. This is a theorem about
these two changes at this one place, not about every pause. The answers 7 and 99 on the changed
program are proved too (`edits-ok`), by running Verne's specification.

There are no holes, no axioms and nothing marked `unproved` in this folder.

## What was run

- **[demo](demo)**, one binary: it loads the definitions with Verne, and compares the guarded call
  with Verne's in the rows above and a few more, 16 comparisons in all. It also runs `g(21)` once
  straight through and once with the changes during the pause. Both give 0, which the new `f` couldn't.
- **Two more definitions** as a trial of [extend.ts](extend.ts), which makes a slot for definitions
  that you supply: after `f(x::Bool) = 123` there is a slot. After `f(x::Int64) = 87` there is one for
  the older age and none for the new one. After `-` is replaced there is none.
- **Julia itself** ([program](program)): 1.14.0-rc2 prints `7 7 7 99 7 99` for a caller that replaces
  `f` while it runs. Verne at this commit refuses `eval` there (R2500), so the binary above changes
  the program from outside, through Verne's own loader.

## What is assumed

- What [the compiled loops](../verified/README.md#what-is-assumed) assume.
- **The host keeps its books right:** a slot stays with the exact program that it was made for, and
  every change of the program goes through the table. The steps of the table are proved
  (`install`, `prepare`); that the demo calls them in the right order is not.
- Everything is about Verne at `92cd401b1`.

## What is not covered

- **No general rule for changes.** A new history needs a new proof, made offline with `extend.ts`,
  in seconds once the check below has run. The binary's table doesn't grow by itself. [World
  reuse](../../world-reuse) has a journal for the question which method is selected; the two aren't
  joined yet.
- Loops other than gcd, methods with other arguments, and the later calls of `f` inside `g`, which
  Verne runs.
- Speed. Nothing was timed.

## Check it

You need what [the compiled loops](../verified/README.md#check-it) need, and `JULIA` set to Julia
1.14.0-rc2. From the root:

```sh
docs/frontier/rfc02/loop-compiler/reuse/check.sh
```

This took 6 minutes on a shared 32-core machine on 2026-12-30: 3 for the thirteen loops, 1 for the
gate, 2 for Bazel, which found most of its work in its cache.

It proves the thirteen loops again, then the gate without AnTT's cache, tries the extra definitions,
builds the proof crate, the demo and Verne's command line with Bazel (whose caches it uses), and runs
the demo and the two Julia programs. The demo prints nothing; its exit code is 0 if every comparison
held.

**To try definitions of your own,** take the project directory `P` that the command printed, and put
one top-level statement in each file. The number says after how many of them the caller started:

```sh
ulimit -S -s 524288
nice -n 19 bun docs/frontier/rfc02/loop-compiler/reuse/extend.ts "$P" 1 first.jl second.jl
```

It answers `certified`, with the slot in `src/Extension.antt` of that project, or `miss`.

## Where things are

| | |
|---|---|
| [gate](gate) | the check and the table, in Rattle |
| [nest](nest) | the two entries for `g`, from its start and from the pause; [NestPost.antt](NestPost.antt) has their theorems |
| [World.antt](World.antt), [Foot.antt](Foot.antt), [walk.ts](walk.ts) | the programs, what `<` and `-` do, and the steps of the loop at any age |
| [Decision.antt](Decision.antt), [Register.antt](Register.antt), [Ledger.antt](Ledger.antt) | slots, the theorem about `guarded`, the table |
| [Examples.antt](Examples.antt) | 7 and 99, by running the specification |

**Left out:** four small Julia programs about other ways to change a function (rebinding, `import`,
`invokelatest`), where the Verne of this commit mostly stops.
