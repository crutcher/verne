# How many statements does the formula save?

For `s(10000)`, the shortcut saves 199,980 evaluator steps. It saves **no
fuel**. Both runs need the same initial budget to finish. Both stop inside
the last call to `>` with one unit less.

| n | Result | Minimum fuel, both | Loop steps | Formula steps |
|---:|---:|---:|---:|---:|
| 10 | 55 | 162 | 218 | 38 |
| 100 | 5,050 | 1,512 | 2,018 | 38 |
| 1,000 | 500,500 | 15,012 | 20,018 | 38 |
| 10,000 | 50,005,000 | 150,012 | 200,018 | 38 |

[The measured rows](expected.tsv) include the four short runs. The
`caller`, `s` and `>` columns split the loop steps by the active body.
A step executes one lowered statement in Verne. A query at zero fuel
just observes the stop. The formula adds one calculation in Rattle,
outside the evaluator. The table measures neither elapsed time nor the
cost of finding a loop or checking that it qualifies.

## What ran

[main.rt](main.rt) parses and installs [sum.jl](../../base-methods/sum.jl)
on Verne's small Base. Counting starts at the three statements of
[the caller](../../base-methods/Call.antt). They fetch `Main.s`, call it
with an Int64 literal and return its result. Each run starts with a
fresh copy of the installed process and an empty dispatch cache.

For k = max(n, 0), a successful loop executes 3 caller statements,
10 + 15k in `s` and 5(k + 1) in `>`. That adds up to **18 + 20k**.
[A call](../../../../../crates/verne/eval/src/eval_ir.rt#L4039) saves
the caller's remaining fuel and gives the callee its own copy. That is
why the [minimum budget](../../base-methods/Conclusion.antt) is **12 + 15k**.
The last comparison needs five units after the two caller statements,
two opening statements in `s`, k taken turns and the three statements
that enter the comparison.

The harness owns one installation and never changes its definitions.
Four steps reach instruction 3 of body 167 with accumulator zero. Each
time it visits this head it can afford up to one iteration per 15 units
of fuel **and** 20 turns left before the requested pause. It declines
when fewer than two whole iterations fit. If j + 1 fit, the driver
advances the counter, accumulator and fuel by j iterations in private.
It uses the [partial sum](../Across.antt), with the product and division
in 128 bits before wrapping. Then it runs the last iteration in full.

For every successful table run, all k iterations fit at once. The private
calculation gives counter 1 and accumulator k(k + 1)/2 − 1 modulo 2⁶⁴.
The replay recreates the saved instruction values and performs the first
lookup of `>` (body 128). The type store grows from 281 to 282 entries.
Only then can the driver resume at instruction 3 with counter zero. The
prefix, this iteration and the ordinary exit take 4 + 20 + 14 = **38** steps.

The table uses [`s_listen(1, …)`](../../../../../crates/verne/eval/src/eval_ir.rt#L4160)
to count statements and checks that no request or event occurs. It compares
both machines before the shortcut, where the paths rejoin and at the stop.
Equality covers fuel, the active and suspended frames, all
instruction values, the process and its cache. Values use Verne's
[`same`](../../../../../crates/verne/base/src/values.rt#L292).
The driver also compares the result and restored process against
[`eval_ir_in`](../../../../../crates/verne/eval/src/eval_ir.rt#L4453),
the recursive evaluator.

## Pause and resume

`windows` compares one ordinary call to `s_listen` against the shortcut
driver at the same budget. Both then resume from their own paused state.
The comparison includes the entire state at every pause and at the end.

* For `s(10)`, request the first pause after each of 0 through 219 turns
  at fuels 153, 161 and 162. These 660 cases include stops in the loop
  body, inside the last comparison and after a successful return.
* Continue in windows of 67 turns. For `s(100)` at fuel 1,512, start with
  44 turns and require over 20 jumps across the resumed windows.
  At `typemax(Int64)` with fuel 160, require multiple jumps before
  fuel runs out.

## Reproduce

Use x86-64 Linux with Bun, Git, tar, prlimit and a built Rattle checkout
at `3237c1496bb7566637d2bacf51c67d8c984d4e56`. Set `RATTLE_ROOT` to that
checkout, which defaults to a sibling named `rattle`. From the repository
root run

```sh
nice -n 19 bun docs/frontier/rfc02/loop-by-result/bench/run.ts
```

[run.ts](run.ts) reads Verne commit
`92cd401b1784fbfc40c6932d00aa5e62f86c83c1` from the local Git objects,
the same revision as [base-methods](../../base-methods/README.md).
It prints its scratch directory under `EVAL_WORK` or the system temporary
directory. There it adds fieldwise equality to the copied data types
and leaves the evaluator functions unchanged. The standalone build
uses `--unproved`. These checks exercise a prototype. They do not
certify the Rattle shortcut or install it in Verne.

For each table input the program also checks both runs with the CLI
budget of 2⁶². It checks all budgets from 0 to 59 at the two Int64
extremes and at −1, 0, 1, 2 and 3. The final two output rows exercise
**only the shortcut** at the CLI budget. For 307,445,734,561,825,859
the result is 9,028,656,404,965,619,430. One larger stops at zero fuel
at the start of the final test. Bun checks the wrapped word independently
with unbounded integers. Dashes mark counts that were not measured.
