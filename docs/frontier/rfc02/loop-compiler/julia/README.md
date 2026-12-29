# One warm call in stock Julia

Each timed [case](../cases.tsv) supplies two `Int64` inputs to the same function.
The small input is for comparing pauses. The first five large inputs
each take exactly a million backedges in the source. A backedge goes
from the end of the loop body to the next test. An early return skips it.

| Case | Large input | Result | Default (ns) | `--compile=min` (ns) |
|---|---:|---:|---:|---:|
| gcd | 20999856 | 3 | 1047805 | 414332735 |
| collatz | 1000000 | 11596 | 1790880 | 1161659209 |
| prime | 1000002000007 | 1 | 1781753 | 1010839583 |
| lcg | 1000000 | 366300225 | 1268449 | 860492572 |
| sum | 1000000 | 500000500000 | 472904 | 387025950 |
| first | 1000000 | 1 | 80 | 2550 |
| last | 1000000 | 1000000 | 484625 | 358948978 |
| countdown | 1000000 | 2000000 | 485924 | 361500984 |
| toggle | 1000000 | 0 | 654168 | 428556541 |
| oldsum | 1000000 | 500000500000 | 511004 | 358203652 |

These are medians on a shared Linux x86-64 machine with an AMD Ryzen
9 5950X. See all five samples per case in [default.tsv](default.tsv)
and [min.tsv](min.tsv). Wall time includes scheduling delays. For example,
the five gcd calls with minimal compilation took 391 to 427 ms.
The very short `first` calls include substantial timer and dispatch costs.
`--compile=min` still has access to compiled methods.

## Reproduce

From the repository root, set `JULIA` to the stock Julia 1.14.0-rc2 binary.
The two runs use one Julia thread and the same optimization level.

```sh
script=docs/frontier/rfc02/loop-compiler/julia/measure.jl
export OPENBLAS_NUM_THREADS=1
nice -n 19 tools/shell/probe.sh --mem 1G "$JULIA" -O1 --startup-file=no --threads=1 "$script" default
nice -n 19 tools/shell/probe.sh --mem 1G "$JULIA" -O1 --startup-file=no --threads=1 --compile=min "$script" min
```

Append case names to select a subset. [The script](measure.jl) skips
`infinite` before loading any of its code. Both modes check that
[trap](../cases/trap.jl) throws `DivideError` on input 4, without timing it.
For each timed case the script checks both answers and
backedge counts with a separate copy that increments a counter at the end
of the body. This works for these single loops without `continue`. The
count concerns the source, even if the compiler removes part of the work.

For timing, the script loads the original file into its own module and
warms it once on the small input and once on the large input. Each of five
samples then brackets one call on the large input with `time_ns()`.
`Base.inferencebarrier` keeps dispatch at runtime. The script checks every
answer outside the timed interval and takes the middle of the five times.

## Why these inputs

- [gcd](../cases/gcd.jl) subtracts 21 from 20999856 exactly 999993 times
  to reach 3. Seven more subtractions, exchanging operands when needed,
  leave the gcd in `b`.
- [collatz](../cases/collatz.jl) spends one transition per backedge.
  It starts at 2, advances to the next seed whenever it reaches 1 and
  returns the number of completed trajectories.
- [prime](../cases/prime.jl) tries divisors from 2 through 1000001.
  None divides the input. The next square exceeds it. This test assumes
  an input of at least 2 with room for the square and `n + 1` in `Int64`.
- [lcg](../cases/lcg.jl) advances a linear congruential generator from
  seed 1, keeping the low 32 bits. [sum](../cases/sum.jl) adds down to 1.
- [first](../cases/first.jl) and [last](../cases/last.jl) return from
  body 1 and body 1000000, taking 0 and 999999 backedges.
  [infinite](../cases/infinite.jl) leaves its positive guard unchanged.
- [countdown](../cases/countdown.jl) uses a `>` test and adds two per turn.
  [toggle](../cases/toggle.jl) branches on a Boolean local and flips
  it by testing equality with `false`. [oldsum](../cases/oldsum.jl)
  is the previous experiment's sum with its `>` test and `+=` and `-=` updates.
