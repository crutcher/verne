# bench: benchmarks of Rattle code

`bench` times Rattle code, in the spirit of criterion. It runs each benchmark for long enough to time, 41
times over, and reports the median with an interval around it. It compares a run with a saved report, and says
which differences are real. What to run and what the times mean is proved, with no clock in it. The
clock is read in one place, `host`. Its first user is [`nat_bench`](../../math/nat/bench), `Nat`'s
operations by size.

**Use it when** you want to know how long a Rattle function takes, whether a change made it faster (#122),
or from what size one algorithm beats another.

**Not for** checking results, which is [`check`](../check)'s and [`expect`](../expect)'s work, or as a
test that fails when something is slow: times depend on the machine, and a test must not. It doesn't
time programs of another language.

## Using it

A benchmark program is a `rattle_binary` with `o3 = True` that implements `Suite`:

```rattle
use bench::{main_of, repeat, Suite};
use core::hint::black_box;

struct Sums { xs: Vec<u64> }

impl Suite for Sums {
    fn count(&self) -> u32 { 1 }
    fn name(&self, _which: u32) -> Vec<u8> { b"sum/1000".to_vec() }
    fn run(&self, _which: u32, iterations: u64) {
        repeat(iterations, || sum(black_box(&self.xs)));
    }
}

#[partial]
#[unconfined]
fn main() -> u8 { main_of(&Sums { xs: .. }) }
```

```sh
bazel run //crates/math/nat/bench:nat_bench > old.tsv
# change something, then compare
bazel run //crates/math/nat/bench:nat_bench -- --against $PWD/old.tsv > new.tsv
```

The report goes to standard output, and a table for people to standard error. `bazel run` starts the
program in a folder of its own, so give `--against` a full path. The exit status is 0, or 1 if a file or the
clock can't be read or the output can't be written, or 2 for other arguments. A slower benchmark
is not an error.

## Modules

| Module | What it holds |
|---|---|
| `stats` | `estimate` (a median and its interval), `summarize` (one benchmark's 41 times), `judge` (`Same`, `Faster`, `Slower` or `Unsteady`), and the constants they use. Pure and proved. |
| `session` | `Session`: what to time next, as a machine with no clock. `ask` names a benchmark and a number of iterations, and `tell` takes how long they took. Pure and proved. |
| `report` | `write` and `read` a report, `table` for people, `spread`, and `lines`, a finished session's results by name. Every name reads back as `write` writes it: a space or control character, a leading `#` and an empty name each become `_` (#1097). Total, and tested. |
| `program` | What a benchmark program does besides timing, as values: `wanted_file`, `start`, and `finish`, whose `Ending` is all that it writes and its exit status. Total, and tested. |
| `host` | `Suite`, `repeat`, and `main_of`, the only code that reads the clock, the arguments and a file, and that writes. It performs what `session` and `program` say. |

## What it measures

- **Iterations.** Each benchmark is first run once, then twice, then 4 times, until two timings running of one
  size take 1 ms each, or it has doubled 40 times. That many iterations are one timing from then on. A timing
  that takes 1 ms is repeated at its size, so one that the machine interrupted can't end the doubling early
  (#1044): if the repeat is short, the doubling goes on. The first runs also warm up caches.
- **Taking turns.** Then every benchmark is timed once, in order, and that is repeated 41 times. If the
  machine is slow for a while, that falls on all the benchmarks and not on one.
- **The median and its interval.** Times are picoseconds for one iteration. The interval goes from the 12th to
  the 30th of the 41 times in order. If the times are independent, the true median is outside it less than
  once in 100 runs (`proofs/Laws.antt`: `misses-low` and `misses-high` say which outcomes those are, and `confidence` counts them). No shape of the noise is assumed.
- **Steady or not.** The first 20 times and the last 20 have an interval each. If one is above the other by more
  than 2%, the benchmark drifted during the run and is `unsteady`.
- **A change is real** if one run's whole interval is above the other's by more than 2%, and both runs were
  steady. If either wasn't, the answer is "can't tell".
- **The run's own noise.** Each line of the table has its spread, the width of the interval as a share of the median,
  and the last line counts the unsteady benchmarks and gives the widest spread. A wide spread means that only
  large changes can be seen.

## The report

```text
bench 1
nat/add/4	15	11020	11055	11102	steady
```

After the first line, each line has a name, the doublings (each timing was `2^15` iterations here), the low
end, the median and the high end in picoseconds, and `steady` or `unsteady`, with tabs between. `read` skips
blank lines and those that start with `#`, so a tool that keeps a report for each commit can put the commit and
the machine in it (#121). Anything else that isn't a report is refused, never read in part.

## How it is checked

- **Proofs:** everything but `host` is total and never panics.
  - `estimate` gives the numbers at three places of the sorted times, stated by counting how many are below
    and at most each (`specs.IsAt`), and `summarize` and `judge` are their specs.
  - A `Session` asks and answers as `specs.ask` and `specs.tell` say, and each answer brings its end nearer, so a
    run ends however long the timings take. `proofs/Sessions.antt`'s `one-timing-settles-nothing`: one timing alone
    never settles a benchmark below 40 doublings, so an interrupted one can't end the doubling early (#1044).
  - `proofs/Laws.antt`: when an interval misses the true median, and how often, that `low ≤ median ≤ high`, that swapping two
    runs swaps the verdict, and that a steady run is no change from itself.
- **Tests:** [`tests`](tests) runs the statistics on fixed times and a session on a made-up clock, and
  compares reports, tables and a program's messages with their exact text. They never read a clock.
- **The host's test:** [`tests/host`](tests/host) runs a real program by the real clock, with wrong arguments, with files
  that it can't read, and with output that it can't write. It checks only bounds on times that hold on a busy machine
  too.
- **Mutation runs:** the tests or the proofs refuse every one of the 240 mutants of `stats`, `session`, `report` and
  `program` that `bun tools/typescript/src/mutants.ts` makes and that compile. Of the 22 of `host`, they refuse
  20. The other two are about a `write` that takes nothing or one byte, which the test can't bring about.
- **Not proved:** `report` and `program` are proved only to end and never panic; what they write is tested. `host` is tested, and read by eye
  ([ADR 0002](../../../adr/0002-prove-to-a-proxy-at-the-boundary/0003-bench-clock.md)). Nothing shows that the
  optimizer kept the work; see the pitfalls.

## Pitfalls

- **Independent times are an assumption.** Two runs of the same code can differ by more than either's interval,
  because of memory layout, the processor's frequency or other programs. The 2% margin covers a little of
  that. Before you believe a small change, run both versions again.
- **A busy machine gives wide spreads and unsteady benchmarks.** Don't save a report from one to compare with.
- **Only compare reports from the same machine and build.** A report doesn't know either.
- **Pass inputs through `black_box`.** `repeat` keeps each result, but the optimizer may still compute it once,
  outside the loop, if it knows the inputs. A time that is the same at every size, or 40 doublings, shows that.
- **Return the result from `work`.** If the closure discards it (`let _ = f(x);`, or a trailing `;`), `repeat`
  keeps only `()`, and the optimizer may delete the work. The time is then tiny and the same at every size.
- **Make inputs when the suite is made.** All that `run` does is timed.
- **Freeing a result is timed too,** since `repeat` drops it.
- **Give each benchmark a name of its own.** `--against` compares with the first line of that name.
