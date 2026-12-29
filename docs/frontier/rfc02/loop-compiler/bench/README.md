# A guarded jump in Verne’s listener

[The driver](main.rt) starts each run at a caller that fetches
`Main.f`, calls it on one `Int64` and returns the result. One listener
is Verne’s [`s_listen`](../../../../../crates/verne/eval/src/eval_ir.rt).
The other checks for a [compiled loop](../native) before each ordinary
turn. Both run in the same executable.

## Reproduce

Use Linux x86-64 with Bun, Git, tar, prlimit and Rattle built at
`3237c1496bb7566637d2bacf51c67d8c984d4e56`. Set `RATTLE_ROOT` to that
checkout. From the repository root run

```sh
bench=docs/frontier/rfc02/loop-compiler/bench
nice -n 19 bun "$bench/run.ts" --check
nice -n 19 bun "$bench/run.ts" --time
```

Append case names to select a subset. The first command should give
[pauses.tsv](pauses.tsv). The second gives five wall times in nanoseconds
for each listener and their medians, as in [time.tsv](time.tsv).
It skips the infinite loop and the division error.

Three more commands show the inputs to the experiment.

```sh
nice -n 19 bun "$bench/run.ts" --trace
nice -n 19 bun "$bench/run.ts" --export
nice -n 19 bun "$bench/run.ts" --listing "$bench/../cases/trap.jl"
```

`--trace` writes a file per case with the turn number from zero, active
body, instruction, fuel and size of the type store before each turn on
the small input, starting with 500 fuel. `--export` **replaces** the
[listings](ir) from [the sources](../cases). `--listing` prints one
file's lowered instructions to standard output. [The exporter](export.rt)
uses Verne’s own `Show` implementation. Count instructions from one and
case numbers from zero, in [the table’s order](../cases.tsv).

[run.ts](run.ts) takes the same Verne revision as
[loop-by-result](../../loop-by-result/bench), commit
`92cd401b1784fbfc40c6932d00aa5e62f86c83c1` from local Git.
It prints the scratch directory under `EVAL_WORK` or the system temporary
directory. It adds fieldwise equality to data types in those copies.
The evaluator functions are unchanged. The two comparisons use Rattle
`-O3`, which reserves 9 GiB of virtual address space for sparse tables.
This prototype builds with `--unproved`. It is separate from the proofs
and from the shipped binary.

## What the guard assumes

[The loader](load.rt) parses one Julia definition and installs it on
Verne’s small Base. It checks that this gives version 217 with 167 bodies
and 280 type entries. Each call starts with a fresh copy of that process.
The two listeners share the immutable body table. Neither can change the
method history in these examples.

The fast listener compares the source bytes and the printed instructions
of body 167 with those selected by the case number. It does this even on
resumption. The printed form is useful for this fixed set of inputs. It
does not identify arbitrary code or protect against a changed Base.
At each attempt the generated code checks the frame, world, position,
input tags and room for a call. It tests both budgets. A failed guard
or a partial lap returns control to Verne. Replays use Verne and consume
listener turns too.

## Stops and resumptions

All **224,513** comparisons across **139,620** schedules agreed. That
includes 17,275 comparisons on the previous sum, 15,811 on the wrapping
input and 26,787 on the infinite loop.

For each small input, first count ordinary turns through the answer,
using the CLI’s fuel of 2⁶². For a run of T turns, try every pair of
initial fuel and first listener budget from 0 through T + 1 inclusive.
Resume both sides from their own states in windows of 67 turns until
they stop. A finite fuel cap replaces the CLI fuel and the upper bound
on initial fuel for the two deliberately unfinished calls. T then counts
the final query at zero fuel.

At **every** pause and stop the driver checks equality of both outcomes
and both states. That includes the code index, instruction, fuel,
pending request, active frame, suspended callers, slot and instruction
values, process, type store and dispatch cache. Verne’s `same` compares
function values by declaration number. The driver also compares
function name bytes in the slots, instruction values and static
parameters of every active and suspended frame. It checks the expected
answer and backedge count of each completed small call.

* `first` returns before taking any backedge. `last` returns on the
  last lap. `composite` calls the prime test on 49 and exits at divisor 7.
* `countdown` and `oldsum` enter body 128 for `>`. The sweep includes
  pauses inside this comparison. Its caller recovers the saved fuel on
  return. [oldsum](../cases/oldsum.jl) is the
  [previous sum](../../base-methods/sum.jl) with the function renamed.
* [trap](../cases/trap.jl) takes three backedges on input 4. The next
  lap reaches instruction 19 with a divisor of zero. The ordinary run
  must throw `DivideError`. The 8,981 comparisons include every earlier
  pause and the exception.
* `infinite` takes a positive input with fuel through 127.
* `wrap` calls the sum on the largest signed 64-bit integer with fuel
  through 99. A separate check at turn 34 requires the accumulator to
  be −3 after one skipped lap and one replayed lap.

A schedule is one pair of budgets. Each schedule has one or more
comparisons. A jump replays the last lap on each path it took. If a
single lap fits, the jump replays that lap and saves no turns.
The last column counts only the listener turns actually skipped.

## What the clocks include

Both listeners warm up on the small input and once on the full input.
For each of five pairs, the ordinary listener goes first. Each interval
starts after creating the initial state, immediately before a listener
call with the maximum listener budget. It ends at return to the driver.
The fast interval includes the source and instruction checks, the
generated guards, the unboxed loop, replays and ordinary turns. Neither
interval includes compilation, parsing, installation, copying the initial
state or comparing the final states. These samples used one logical CPU
on a shared AMD Ryzen 9 5950X. The times include scheduling delays.

Every pair must give the expected integer and equal final states. A
separate untimed pair compares the live states **at the last loop head**,
before the return discards the working frame. The driver requires the
compiled jump there to cover the expected number of backedges from
the first head. In the timing table, `skipped`, `replay` and `plain`
count disjoint parts of the same listener budget.

To inspect the machine code, set `work` to the scratch directory printed
by a timing run. With GNU binutils run

```sh
objdump -Cd --disassemble='measure::timing' "$work/measure"
objdump -Cd --disassemble='measure::listen' "$work/measure"
objdump -Cd --disassemble='measure::generated::jump' "$work/measure"
```

The timing function calls each listener between clock reads. The fast
listener calls `matches` and `jump`. In the jump, the linear congruential
generator’s multiplication and addition use `imul` and `add` with
constants 0x19660d and 0x3c6ef35f. Both sums still have a backward branch.
Rattle grouped four successive additions, decrementing the counter by
four and fuel by 60. The listener budget falls by 60 for `sum` and
by 80 for `oldsum`, which calls `>`.
