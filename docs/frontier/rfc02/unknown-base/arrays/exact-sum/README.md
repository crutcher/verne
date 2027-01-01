# Sum eight leaves at once and preserve the exact bits

The [definition of Julia](../../../definition) splits a long vector near the middle until at most 1,024 words remain in each leaf, then adds each leaf from the left. A chain of 1,023 additions is slow. But its first word need not wait for the last addition in the previous leaf. [This Julia program](capture/sum8.jl) runs up to eight chains at once and joins them in the original tree.

**Proved for installed code.** For every `Vector{Float64}` shorter than 2⁶³, [Interleave.substitute](Interleave.antt) gives a run, and every allowed outcome has exactly the bits returned by the definition, or both are a NaN. Both zero signs, subnormals, overflow, infinities and all NaN payloads in the input are included. There is no range test or retry. **A NaN is the one exception to "exactly":** this program always ends with `0x7ff8000000000000`, and the definition, like Julia, with a NaN that depends on the operands ([Same.antt](../float-sum/Same.antt)). Until 31 December 2026 the definition had one NaN for all, and the theorem said the same bits there too. The definition's run leaves one new type variable on the heap, the program nothing. [Packed.substitute](proof/Packed.antt) gives the same guarantee for a second entry point on the native target.

These are functions to call in place of `sum(a)`. The installed programs use Julia 1.14.0-rc2 at `-O2`, for `-C x86-64` and `-C native` on a Ryzen 9 5950X (`znver3`). Julia's own optimized `sum` may give a different answer. On 66 zeros with 2⁵⁴, 1 and −2⁵⁴ at positions 3, 4 and 35, its answer here depended on the first caller. A direct caller got 0. Installing `sum` separately gave 1. The definition and `sum8` give 0.

## How fast

Thread nanoseconds per Float64 on a shared machine, medians of nine shuffled batches on the same Gaussian input, in one run. The ordered comparison completes one leaf at a time. Base is Julia's own packed sum.

| Length | Ordered baseline | sum8 baseline | Base baseline | Ordered native | sum8 native | Base native |
|---:|---:|---:|---:|---:|---:|---:|
| 64 | .618 | .546 | .295 | .427 | .512 | .227 |
| 1,024 | .776 | .775 | .207 | .758 | .746 | .100 |
| 4,096 | .775 | .228 | .199 | .780 | .236 | .099 |
| 16,384 | .773 | .224 | .207 | .767 | .211 | .096 |
| 16,777,216 | .915 | .492 | .627 | .959 | .540 | .568 |

**The short case is still slow.** At 1,024 there is only one chain. At 2,049 the current schedule still runs leaves sequentially. At 2,050 there are four full chains to run together. At 16,385 one extra split raises native time from .211 to .346.

**Packing across leaves helps.** [packed16](capture/kernel.jl) transposes four consecutive words from each of four leaves inside registers. Two packed accumulators advance eight leaves. It uses two such groups at 16,384 and calls `sum8` elsewhere. In a separate thirteen-batch native comparison at this length the median was .110 against .098 for Base, .214 for `sum8` and .767 for ordered. [Rearranging the whole input first](capture/layout.jl) took 1.164 including the sum. Timings vary with machine load.

## Repeat

From this directory with Bun, the Rattle checkout in `RATTLE`, the checker in `ANTT`, and the two Julia executables in `JULIA` (rc1) and `RC2` (rc2), all absolute paths, run

```sh
./run.sh --times --mistakes
```

The [script](run.sh) builds the [float-sum](../float-sum) project with rc1, then exports the Float64 Base image again with rc2. It takes six modules from [native-sum](../native-sum). In fresh processes [verify.jl](capture/verify.jl) compares live bytes and targets with [the captured ones](captured) before and after the calls. The script rebuilds the instruction tables, compares them with the committed tables and checks the whole project without the proof cache. Eight changes to theorem statements in temporary copies must then fail in the indicated proofs.

* `--captured` skips live calls and times. Use it on a different CPU. With this option alone `RC2` may be omitted for a comparison against the rc1 definition instead.
* `--warm` allows cached proofs. `--keep` leaves the new project under `WORK` or the system temporary directory.
* For timings alone, run `"$RC2" -O2 --startup-file=no --threads=1 -C native capture/sum8.jl`. The Float32 comparisons are measurements only.

## Where the proof goes

1. [Schedule](Schedule.antt) derives the legal spans from the actual split. Use eight leaves from 4,100 to 8,192, four from 2,050 to 4,096, and recurse elsewhere above 1,024. Each lane folds the same number of words, then loads and adds one more only if its leaf is longer.
2. [Program](Program.antt) executes [the dispatcher](proof/Node.antt) and the [serial](proof/SerialCode.antt), [four](proof/Four.antt) and [eight](proof/Eight.antt) kernels on symbols. A load names a word. An addition records both operands in machine order. [Cover](Cover.antt) partitions the input by the loads in each result. [Lane](proof/Lane.antt) connects a prefix to the definition. The packed proof follows [the transposes](proof/TileLap.antt), [the last half-iteration](proof/TileExec.antt) and [the joins](proof/TileExact.antt).
3. The compiler exchanges some operands. Commutativity holds for the reference addition. [NaN](proof/NaN.antt) allows a different NaN at every hardware addition. A single final conversion to 0x7ff8000000000000 gives the library's one NaN. A singleton keeps its input word untouched. [Entry](proof/Entry.antt) and [PackedEntry](proof/PackedEntry.antt) check the wrappers.

## What is trusted

Trust the exporter, checker, decoder and [instruction meanings](meaning). The twelve listings cover 3,776 bytes and 46 mnemonics. The interpreter acts on live registers and private storage. Assume a valid stable vector, executable addresses and constants, a safe stack including the red zone, the Julia ABI, safe polling and no interference. Scalar and packed additions require nearest-even, gradual underflow and masked exceptions. FP flags and timing are unobserved. The RFC run uses a fresh vector. A general frame rule for arbitrary surrounding heaps remains open.

[The capture](capture/live.jl) resolves fifteen relocations against live addresses or the read-only NaN literal. A different world, mode, CPU, caller or code installation needs a new check. Trust entry at the inspected address. [A separate test](capture/effects.ts) checks stack writes and the consumption of live lanes on both successors of every branch. These inspections are outside the theorem.
