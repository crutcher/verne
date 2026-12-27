# Turn neighbouring integer tests into laws and counterexamples

Run from the checkout root. Use Bun, the pinned AnTT, a Rattle checkout,
Julia 1.14.0-rc1 and its matching source tree. Set `EVAL_WORK` to an
absolute scratch path outside the checkout. This machine has the other
paths set up by default. To move, set `JULIA` and `ANTT` to executables
and `JULIA_SRC` and `RATTLE` to the two source roots.

```sh
nice -n 19 bun docs/frontier/rfc02/round-1227/tests-to-laws/laws/run.ts --export
```

Omit `--export` to skip the new three-argument image and its concrete
checks. Add `--cold` to pass `--no-cache` to each AnTT check.
Use `--julia-only` alone for the tests and the Bun analysis without AnTT.
The driver runs one subprocess at a time. Each has 110 seconds.
The checker has two workers and 4 GiB. A timeout is inconclusive.

## What the command produces

The first line gives the scratch directory. Each run makes a fresh one.
Keep the console output for the candidate lists, input line numbers and
counts. Julia uses `-O1 --startup-file=no --threads=1 -C x86-64`.

* [seeds.jl](seeds.jl) parses `test/intfuncs.jl` without evaluating the
  file. It follows the signed machine branches of the first type loop,
  including the local square-root example. It replays only binary calls.
  In that loop the custom comparison means identity for these types
  (lines 7–8). `seeds.tsv` gives line, width, function, arguments and
  expected result or exception. The sample is specific to this source.
* [infer.ts](infer.ts) groups the Int64 rows by operation, fixed position
  and fixed value. Both positions count, so groups share tests. It prints
  fits before and after including throws. [challenge.jl](challenge.jl)
  tries each unique fit on 0, 1, −1 and the two limits. `challenge.tsv`
  gives candidate number, function, arguments, prediction, outcome and
  match. The probes can refute a law. Passing them supplies no proof.
* [check.ts](check.ts) emits the surviving statements and the first
  failing return for each rejected constant. It has proof support for
  0, 1 and checked magnitude in two functions. Other forms can remain
  open. [WordFacts.antt](WordFacts.antt) connects natural arithmetic
  to the existing binary image proofs. The simplifier handles the
  arithmetic equations. A checked refutation includes the actual
  return and inequality of the proposed and returned word values.
* [triples.jl](triples.jl) inserts each constant that works in both
  positions and equals the fixed argument. `calls.tsv` gives function,
  constant, width, seed line and pair. In `triples.tsv`, each `seed` row
  ends with three answers in insertion order. `grid` counts failures
  at each position for all ordered Int8 pairs. The last tuple minimizes
  maximum magnitude, then sum of magnitudes, then the pair. Its oracle
  uses trial division on machine Int. The `mix` rows vary the signed
  and unsigned widths independently. Order 1 puts the unsigned constant
  first. Here the comparison permits type changes. [run.ts](run.ts)
  checks the observed pattern of exceptions as a regression.
* [powers.jl](powers.jl) extracts the direct positive integer equations
  in the power test set. [powers.ts](powers.ts) tries the closest power
  in each direction with and without equality. The power hypothesis is
  supplied. Exact products use Bun BigInt. In `powers.tsv`, after the
  seeds come panel, type, function, base, input, result, Julia BigInt
  result, floor of the log and the corresponding machine power.
  The final two columns diagnose the initial estimate for prevpow only.
  [Square.antt](Square.antt) models the correction for exponent 2 at
  the UInt128 maximum, including the division test from
  `base/checked.jl:217–222`. It does not verify Julia's log or lowering.

## Where the image claims start

The driver copies `docs/frontier/rfc02/unknown-inputs/src` into scratch.
[Inferred.antt](checked/Inferred.antt) uses the stored `BaseImage`.
Its function numbers are at `BaseImage.antt:1932,1968`. See
`BaseGcd.antt:109–118`, `BaseLcm.antt:23–28,118–133` and
`Common.antt:67–78`. Inputs are raw words. The magnitude 2^63 selects
the uncaught OverflowError. Other magnitudes here return an Int64.
`Ends` gives completion after quiet moves and persistence of the ending.

The three-argument bodies in that image are absent
(`BaseImage.antt:3425–3430,3516–3521`). With `--export`,
[export.ts](export.ts) takes the first throwing Int64 pair for each
operation containing 0 or 1. It writes `batch-*/flat.jl` and uses
`definition/tools/export.jl` to get a fresh `FlatImage`.
[Contrast.antt](checked/Contrast.antt) calls the public functions directly
by their new numbers. It checks endings after 1,400 quiet moves. For
throws it checks the class, without checking message text.

The two linked generated files are reading copies. A run regenerates
them in the printed proof project. See its `src/` and matching
`Inferred.log`, `Square.log` and `Contrast.log`. The exporter, input
reader and link from numbers to function names are outside the proofs.
The checker tests the generated statements without holes. A theorem
about an image does not establish that Julia itself follows the model.
