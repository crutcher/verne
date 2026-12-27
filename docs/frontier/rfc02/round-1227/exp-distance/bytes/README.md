# From three loaded methods to an error bound

Start at [round two](../ROUND2.md). From `docs/frontier/rfc02/round-1227/exp-distance` run

```sh
nice -n 19 taskset -c 17 bun bytes/run.ts
```

The command uses one allowed CPU on this machine. Change 17 if needed.
The replay requires Linux x86-64, Bun, both Julia release candidates and
the AnTT libraries in [the project file](../antt-project.json).
[run.ts](run.ts) contains the installed paths. The host snapshot depends
on this system image and CPU selection, including AVX, FMA and BMI2.
A changed snapshot is a failure. The stored proofs can also be checked
on their own with the AnTT command in [the first README](../README.md),
using `-j 1` for a single worker.

## What the command checks

1. [snapshot.jl](snapshot.jl) looks up the current Float64 method and
   requires a single cached code instance. It reads its entry point in
   this process's executable system image mapping. The offsets into
   read-only memory record where the literals and table were found.
   It compares the table against Julia and the full literal list in
   [Words.antt](../src/Words.antt).
2. The probe uses the input generator in the installed `test/math.jl`
   and repeats its Float64 exp tolerance test. A separate Julia process
   prints the sixth differing case. The driver compares the complete
   input and output bit streams between runs. It checks all three
   captures and the seven differences against [Image.antt](../src/Image.antt).
   Temporary arrays live under `EVAL_WORK`. Passing `--write` regenerates
   only that snapshot file. A new layout may need new offsets.
3. AnTT checks everything from scratch, including the original accuracy
   proof. [Bytes.antt](../src/Bytes.antt) names four integer registers
   `a c d s` for RAX, RCX, RDX and RSI. `x` maps each vector register
   number to its low lane. The interpreter relocates the entry to 2³².
   It decodes immediates, computes each relative address, and looks up
   each load. The indexed load requires the exact table base and checks
   its bound. The flags carry just the condition needed by a supported
   jump. Both successors must finish within the fuel allowance.
4. [Certificate.antt](../src/Certificate.antt) runs each image symbolically.
   The proof checks the result against the typed graph. The graph and
   earlier disassembly model appear on the proof side only. A second
   check enumerates seven independent Booleans for each differing case.
   [Score.antt](../src/Score.antt) uses exact bounds on log 2 and the
   exponential to decide which of the two results is closer.

## Limits

The instruction definitions are small enough to audit against the
snapshots. They only cover the forms needed here. Some adjacent operations
are interpreted together, including the sign mask and the bit extraction.
This is a statement about return values, with no trace or status flags.
It assumes the calling convention, stack, runtime poll and preservation
of live registers, supported instructions, stable memory, nearest-even
rounding without traps and gradual underflow. Selection of the method,
reading the bytes and execution by the CPU remain outside AnTT. The test
covers one grid. The numerical theorem covers all finite binary64 inputs.
