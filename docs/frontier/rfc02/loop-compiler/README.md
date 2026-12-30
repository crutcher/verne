# Compile a loop and keep every pause

The compiled loop runs on words. When it stops, Verne needs more than
the current variables. It still remembers which values earlier instructions
produced. Save the inputs of the last visit to **each path**. Replay just
those visits through the ordinary evaluator, oldest first. This restores
the saved values and the effects of dispatch. The evaluator can then pause
anywhere in the next lap.

For example, [toggle](cases/toggle.jl) alternates between adding and
subtracting one. After two laps of `f(3)` the accumulator is zero.
[Instruction 18](bench/ir/toggle.txt#L18) still holds the first sum, 1.
Replay only the last lap and that cell is empty, even though **all slots
and the fuel agree**. [Stale.witness](Stale.antt) checks both outcomes
and equality of the whole state after the two-path repair.

**Three parts.** This page is the compiler and its proof in terms of a
formula for each loop. [verified](verified/README.md) proves the Rattle code
that is built and run, for these twelve loops and a thirteenth with shifts,
[from the Julia source on](verified/Theorems.antt#L54).
[reuse](reuse/README.md) decides at run time whether the compiled gcd may
still be used after functions were replaced. The times below are those of
the first, unproved Rattle code.

## Results for the original prototype

One compiler accepted [12 loops](cases.tsv) with [17 paths](paths.tsv)
back to the head. Each loop costs **zero handwritten proof lines**.
The second has four paths and 499 generated lines. The tenth has a
Boolean variable and 272 generated lines. The shared rule,
listener adapter, primitive lemmas and induction occupy 530 lines of
AnTT including comments and blank lines. This excludes the earlier
loader and listener libraries, generated text and the 38-line regression.
The analysis and native compiler take 360 lines of TypeScript.
Generating the proof text takes another 456 in `certify.ts` and `emit.ts`.
The last column of `paths.tsv` counts each generated loop module,
excluding its source bytes and common loader template.

Here are medians of five warm calls on one shared Linux x86-64 machine.
Each row takes a million backedges. Rattle includes the guard, replay
and ordinary evaluation around the jump. Julia 1.14.0-rc2 ran at `-O1`.
All times are in milliseconds.

| Loop | Verne | Guarded Rattle | Julia | Julia `--compile=min` |
|---|---:|---:|---:|---:|
| Subtraction gcd | 3569 | 2.59 | 1.05 | 414 |
| Collatz steps | 6640 | 4.80 | 1.79 | 1162 |
| Trial division | 5637 | 2.71 | 1.78 | 1011 |
| Linear congruential generator | 4382 | 1.47 | 1.27 | 860 |
| Sum with `<` | 2409 | 0.65 | 0.47 | 387 |
| Previous sum with `>` | 4381 | 1.08 | 0.51 | 358 |

The [Collatz loop](cases/collatz.jl) took three of its four paths.
The jump charged 29,412,939 turns. It replayed 95 of them (36 + 29 + 30)
and skipped the rest. The previous sum charged 15 million fuel and
20 million listener turns inside the loop. It replayed just the last
20 turns. Both sums used addition and subtraction throughout.

The two listeners agreed at all **224,513** pauses and stops over
[139,620 pairs of budgets](bench/pauses.tsv). These include an infinite
loop, the first and last possible returns, signed wrap and a failing
division after three complete laps. See the [medians in nanoseconds](medians.tsv),
[Verne timing and state checks](bench/README.md) and
[Julia timing and inputs](julia/README.md). The guards assume a fixed
installation. The wall times exclude compilation and proof checking.

## Run it

Use a checkout with local Git object
`92cd401b1784fbfc40c6932d00aa5e62f86c83c1`. That is the Verne crate
revision for both the proofs and measurements. Set `RATTLE_ROOT` to
a Rattle checkout at `3237c1496bb7566637d2bacf51c67d8c984d4e56`
and `ANTT` to its AnTT executable. Install Bun, Git and tar. For timings
use Linux x86-64 with prlimit, the built Rattle compiler and
`JULIA` set to Julia 1.14.0-rc2. From the root run

```sh
d=docs/frontier/rfc02/loop-compiler
nice -n 19 bun "$d/run.ts" --cold --measure
```

Allow about 13 minutes on a shared Ryzen 9 5950X. The final check
without the AnTT cache took 162 seconds and peaked at 6.1 GiB resident.
The measurements took another nine minutes in a separate run with
byte-for-byte identical Rattle output. Omit `--measure` for proofs
alone. Omit `--cold` to allow the AnTT
cache. [run.ts](run.ts) prints the scratch directory under `EVAL_WORK`
or the system temporary directory. It leaves `src/Words.antt`, `src/Loop*.antt`,
`All.log`, `paths.tsv` and the native proposal `generated.rt` there.
[measure.ts](measure.ts) adds pause counts, individual samples and
`medians.tsv`. No checkout files change.

For a new input, use a single plain ASCII definition of `function f(n)`
in this subset of Julia. The lowering command prints the installed code
with one instruction per line. Supply that listing with the original file.

```sh
listing=$(mktemp)
nice -n 19 bun "$d/bench/run.ts" --listing "$d/cases/trap.jl" > "$listing"
nice -n 19 bun "$d/run.ts" --one "$d/cases/trap.jl" "$listing"
```

Look for `step` and `theorem` in `src/Loopchosen.antt` under the printed
directory. In this example slots 2 and 3 hold `n` and `x`. At the head
there are three cases.

* If `n ≤ 0`, forecast the normal exit at instruction 22.
* Otherwise form `m = n - 1`. If signed division of `x | m` by `m`
  would fail, forecast a division error at instruction 19.
* Otherwise set `n` to `m`, set `x` to the quotient and charge 18 units
  from each budget. Only do this when both budgets suffice.

Starting at the head with input 4, the first three laps cost 54 turns.
The next divisor is zero. A listener with exactly 54 turns gets the
state at the head. The forecast belongs to the compiler. The exception
will reach the caller only if ordinary evaluation gets that far.

## What acceptance means

The shortcut uses the ahead-of-time option in [RFC 10](../../rfcs/10-performance-runway.md#rules-to-keep-the-later-stages-possible).
It keeps the existing statement costs and type store. Every successful
jump must exhibit [an ordinary segment](../loop-by-result/Rule.antt#L144)
with the very same end state. A miss costs no simulated time.

1. [Analyse](native/compile.ts) the lowered instructions. Cut one backedge,
   follow both sides of branches and retain the paths back to the head.
   A slot read before assignment is a live input. Each such slot has an
   Int64 or Bool tag preserved on every path. An instruction value used
   by the loop must have been produced earlier on that path in this lap.
   Only scalar operations, copies, tests, jumps and local writes may
   occur on a retained path.
2. [Emit](certify.ts) a word function `step`, a frame template `head`
   and an update `paint` of the other cells. AnTT models an Int64 by a
   natural number holding its bits. It applies Verne's word operations.
   There is no call to the evaluator in the iteration over words.
   [Engine.run](Engine.antt) takes a lap cap, locals, saved visits, fuel
   and listener budget. It returns locals at the last whole backedge,
   remaining fuel, turns charged to the listener, number of laps, retained
   visits and an optional exit forecast (instruction and kind).
3. **Accept only after AnTT checks** the generated program against the
   installed Julia code. For the original prototype,
   [the project builder](../base-methods/project.ts) exports the pinned
   crates privately and opens `head_at` in that copy.
   [Tie](../base-methods/Tie.antt) checks the prelude against its computed
   image. [The checked compiler](verified/Tie.antt) proves the load using
   the public interface alone. [The loader](emit.ts) checks parsing,
   installation and dispatch. The generated `entry` checks the caller and
   all instructions before the head. These checks use the actual source
   bytes. The printed listing proposes a translation and has no authority
   to define the meaning of a turn.
4. [Compiler.accepted](Compiler.antt) takes two certificates. `Static`
   establishes tag equality and [two overwrite laws](Replay.antt).
   `World` checks a quiet head and **one** visit at that installation.
   For a backedge it must show the precise successor and costs, for all
   stale cells, spare fuel, external bindings and their states. With
   sufficient fuel an exit must reach the forecast instruction and then
   end the isolated activation in a return or a `DivideError` as forecast.
   A failing arithmetic guard names the call itself. No exit instruction
   or partial lap is charged. Verne does that entire lap, including
   returning to a caller, unwinding or pausing before it gets that far.
5. [Engine.correct](Engine.antt) composes the visits by induction.
   Their costs vary, so it uses [Rule.compose](../loop-by-result/Rule.antt)
   in place of the fixed-length induction in `Rule.repeat`. At every step
   the recorded visits restore exactly the ordinary state. No tag occurs
   twice. `Plays` shows each retained visit can be replayed by Verne's
   listener in that order. `Maximal` gives the stop condition. Use a
   lap cap of one more than the listener budget to make the cap irrelevant.
   `Compiler.pause` proves equality at every budget under arbitrary
   suspended callers, with room for at least one more call.

The two laws explain why erasing an older visit works. A path overwrites
its own earlier writes. Inserting a copy of the newest write just
before any intervening path also makes no difference once the newest
write runs again. Induction moves this copy back to the older visit and
erases it. Overlapping writes are fine. Reading a stale cell to decide
what to write generally breaks the argument. The laws are checked for
each path and each ordered pair of paths.

## Where the checks end

* [The generator](certify.ts) also checks 11 standalone rows in
  `Words.antt`. Nine give the route and result of a call from Main on
  the loaded prelude. The two partial operations check the builtin
  call directly. [Primitive](Primitive.antt) handles both branches of
  `div` and `%`. Each path still checks the actual turns in its own
  installation. For this Base, `+`, `-`, `*`, `&`, `|`, `<`,
  `==`, `div` and `%` use builtins. Bool equality is included.
  [The original sum](cases/oldsum.jl) uses `>`, running five instructions
  of Julia body 128. One lap costs 15 fuel and 20 listener turns because
  the caller recovers its saved fuel. The proof generator declines calls
  needing more peak fuel than the lap charges. It handles the initial and
  warmed comparison stores in these examples. It expects a straight
  setup before the loop, branch tests on saved instruction values and
  a straight path from each normal exit to a return.
* [Dispatch.Recognizes](Dispatch.antt) is the named obligation on the
  world guard. On a hit, identify the exact state and context and supply
  the one-lap facts in this installation. On a miss the evaluator runs.
  [Driver](../loop-by-result/Driver.antt) then preserves both listener
  results and backtraces for repeated hits. These examples prove the
  facts at a fresh installation per file. They assume no reuse across
  histories. Arbitrary current handlers, pending requests, changed
  bindings and arbitrary heap contents are outside these templates.
* In the original build the proof ends at the **mathematical word program**. The
  [Rattle prototype](native) shares its path analysis. The printer,
  Rattle compilation, runtime recognizer and native dispatch cache
  comparison are tested. The theorem does not certify that binary.
  `--measure` checks the Rattle text against the one emitted after
  certification. Compiling listings directly for experiments skips
  proof checking.
* No Float64, nested loops, allocation or requests in compiled paths.
  Path enumeration can grow exponentially. Proofs about writes grow
  quadratically in the path count. No claim that these Julia programs
  implement their intended mathematical algorithms on all inputs.
  The guarantee is agreement with Verne, including wrap and failure.
