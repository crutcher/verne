# One floating-point sum with several implementations

Use stock Julia 1.14.0-rc2. This directory is self-contained for the
demo. Including `fixed_sum.jl` defines `fixed_sum` and `plain_sum`
without running the demo or changing Base.

```sh
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
for cpu in x86-64 native; do
  nice -n 19 "$RC2" -O2 --startup-file=no --threads=1 -C "$cpu" fixed_sum.jl
done
nice -n 19 "$RC2" -O2 --startup-file=no --threads=1 --compile=min fixed_sum.jl
```

Compare the two lines of hex words and the #3436 witness in each run.
The last run uses a scalar implementation because the interpreter
cannot execute the packed LLVM intrinsic. No package installation is
needed. The program expects the usual Julia floating-point environment.

## Replay

Run `./run.sh` here with the variables in the [overview](README.md).
Use `--warm` to skip the final uncached check. Each run builds a new
project. Add `--keep` to retain it. Set `PROJECT` to the `openbase` subdirectory of the printed path for individual checks. It checks both reference
exports, regenerates the instruction tables, inspects the installed
functions in fresh processes and compares the live tables with the
checked ones. For both orders of compiling direct and dynamic callers
it checks the input buffers, returned words and installed bytes before
and after testing. It also matches the entire direct caller stub,
including its call target. It compares all result files and runs the three
standalone demos. The final command checks the whole rc2 project with
`--no-cache`. The new tree is defined in [Fixed](Fixed.antt).

## What to read

* [Fixed](Fixed.antt) and [PlainBits](plain/PlainBits.antt) specify
  the tree and the empty case. [Plain](plain/) and Fusion connect
  an ordinary bank of scalar accumulators and a finite word stream.
* [FastSum.exact](FastSum.antt) is the complete result. The decoded
  [header](inline/ShortHead.antt) sends lengths 16 through 1,024 to
  an inline [SSE](fastsse/) or [AVX](inline/) row loop, followed by
  the [serial tail](tail/). The tail tests bits 8, 4, 2 and 1 of the
  addition count. They choose runs in the same dependency chain.
  Other lengths enter [General](pair/General.antt). [Both](pair/Both.antt)
  runs the native paired recursion. [United](united/United.antt)
  returns two banks reduced separately. Each gets its own [tail](ends/)
  before the join. The baseline uses the general one-block kernel,
  also used by a native child whose sibling must split again.
* [Rows.fixed](Rows.antt) instantiates [the linking theorem](program/)
  for the unpaired path with decoded [entry and scalar paths](scalar/), [dispatcher](node/),
  [baseline](sse/) and native vector loops. Each live byte string has an
  instruction meaning. `rows/decode.ts` partitions the pinned listings
  at transfers and targets. `RowFrame` executes those blocks with fuel.
  `NativeLanes` proves the register expressions after each pass, then
  `NativeLoop` proves the eight-row loop and the residual single rows.
  Every packed load checks its entire span. A proof-only cursor begins
  at zero, checks the byte address including the signed displacement,
  and advances by the width in words. Any gap or overlap loses the
  cursor permanently. The row result requires exactly 16q words.
  Only an active lane can supply an input to the arithmetic proof.
  Both passes use the actual compares and jumps. Baseline reversals are
  handled by commutativity. No reassociation or padding is assumed.
* [Consequence](Consequence.antt) applies [both error bounds](bound/)
  directly to observed machine outputs. [Narrow](single/) provides the
  binary32 operations and the arithmetic NaN contract.

The public input is a stable, contiguous `Vector{Float32}` or
`Vector{Float64}` shorter than 2⁶³. The theorem is over an instruction
model. It trusts capture, decoding, register and address projections,
the meanings of the instructions, actual entry into these bodies,
valid memory, a private stack, ABI and normal runtime returns. It
models no writes to the caller heap. The FP contract is round to
nearest with ties to even, masked exceptions, gradual underflow and
unobserved flags. Any change of target, Julia build, options, bytes,
relocations or specialization requires rechecking. Forced inlining
can bypass this entry. The demo itself needs no certificate at runtime.

For `fixed_sum(f,a)` and `fixed_sum(f(x) for x in a)` use a stable pure
map producing one floating type, inferable on empty input. These paths
fuse the map for vectors. Other generator shapes collect first. The
proof covers the sequence of mapped words. The mapped Julia bodies
and the interpreter are tested separately. A change of scalar math can
change the sequence. In `verify.jl`, the input just above one lets
`muladd` return zero or the squared spacing at one depending on fusion.

## Timing

From this directory, with `RC2` set, repeat [results](results.txt)
and [the exploratory sweep](sweep.txt) with

```sh
nice -n 19 bun times.ts
nice -n 19 "$RC2" -O2 --startup-file=no --threads=1 -C x86-64 sweep.jl 2
nice -n 19 "$RC2" -O2 --startup-file=no --threads=1 -C native sweep.jl 4
```

The demo warms Base by dynamic call, then times the ordinary direct
sum against the complete fixed call. It shuffles seven batches, at
least one call and about 2¹⁸ words per batch for small arrays. A
checksum consumes every return. The clock is Linux thread CPU time.
`times.ts` reports separate medians for time and ratio across five fresh
processes, plus the ratio range. These reflect one shared machine.
The `abs` rows compare the same API on 16,384 words.

The sweep compares candidate cores before final NaN repair. Its first
column after length is Base ns/word. The next nine are ratios to Base
for widths 8, 16, 32, then 16 and 32 with explicit double unroll, 16
and 32 with 4,096-word blocks, and 16 and 32 adding each leftover
word directly to the completed join. The default uses 1,024 words,
one source iteration per row and a separate tail.
### Lengths near a split

Run `nice -n 19 bun neighbors.ts` with `RC2` set to repeat
[the denser test](neighbors.txt). Group 1 is every length 16–127.
Group 2 contains all 32 lengths after each of 1,024 and 2,048 and
fourteen other lengths listed in [neighbors.jl](neighbors.jl).
Each size gets the same five-process comparison as above. The file
reports the upper middle ratio, worst ratio, and count over 1.05.
The last column compares batches of 1,024 vectors of random lengths
from the group, with eleven shuffled batches per process. The two
groups have different size distributions. A mixed batch measures
aggregate throughput.

[general.txt](general.txt) preserves the first version, where every
block entered through separate calls. [inline.txt](inline.txt) adds
only the short path. [results.txt](results.txt) includes both that
path and native pairing. These are measurements of successive
builds on a shared host. The scripts reproduce the last version.
The first length sweep retained only the group summaries. The
[repeat](repeat.txt) records the median ratio across five runs
as target, type, group, length, and time relative to Base, followed
by the group summary. Run `bun neighbors.ts` for both targets.
