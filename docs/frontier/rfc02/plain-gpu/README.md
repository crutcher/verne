# Plain Julia functions on an RTX 4090

This folder runs three plain Julia functions as maps over arrays on an RTX 4090 and compares every result with Julia 1.14.0-rc1. All 50 trials of the latest run agreed, including a grid of 100,000,000 inputs. AnTT proves that each map gives the results of the individual Julia calls, if stated assumptions about the card and its compiler hold.

See [`programs.jl`](../unknown-inputs/programs.jl#L54) (lines 54–89) for the functions. [Raw trials](results.txt) keep the original measurements apart from the rerun after a fix to the comparison. The proof stops at local equations for each GPU thread (lane) and at the memory interface.

## Reproduce

Run from this directory. Set `EVAL_WORK` to a scratch directory with 3 GB free. You need Bun and CUDA on PATH, Julia 1.14.0-rc1, and the checkouts of Rattle and AnTT that `../unknown-inputs/antt.sh` finds. Override their locations with `JULIA` (executable), `RATTLE` (checkout) and `ANTT` (executable).

```sh
nice -n 19 ./run.sh            # regenerate in memory, compare source, check proof, build, run all
nice -n 19 ./run.sh small      # same cases at small sizes, no proof
nice -n 19 ./run.sh tails      # 2²⁰ calls with controlled imbalance
nice -n 19 ./run.sh memcheck   # CUDA memory checker on edge cases
nice -n 19 ./check.sh          # just AnTT, including dependencies without the cache
nice -n 19 bun generate.ts     # rewrite kernels.cuh after a change
```

[generate.ts](generate.ts#L6) (lines 6–94) writes the kernels with the [plain parser](../plain-rattle/tools/plain.ts#L60) from the CPU experiment. It reads the entry and positive-fuel clauses of the three checked AnTT modules. A loop head becomes a label. A tail call stages all arguments before updating slots and jumping. A successful return supplies the word. Fuel stays in the proof. Unsigned 64-bit operations wrap. Flipping the high bit orders words as signed. The emitter recognises the exact signed halving formula. Compare [kernels.cuh](kernels.cuh#L7) lines 7–100 with [`Common.antt`](../unknown-inputs/src/Common.antt#L23) lines 23–32 and [`Bits.antt`](../definition/src/Bits.antt#L28) line 28. This reader handles only the three outputs of `flatten.ts`. A byte comparison with regenerated code detects drift. It cannot certify the translation.

## What the proof covers

`nice -n 19 ./check.sh` checks [src/Map.antt](src/Map.antt#L15). A length-`n` array is represented by its values at offsets `k < n`. Paired inputs are two arrays read together. For `gcds`, given positive signed words, `Launch` and `Steps`, `gcds_map` concludes for every such offset, world remainder `w` and caller `g`

```antt
Back w g (i (ys k)) (calls w g (fn 189) [ i (xs k).0, i (xs k).1 ])
```

* [Scalar.antt](src/Scalar.antt#L15) lines 15–36 prove by induction that any fuel at least both inputs suffices. Both new inputs fit the preceding bound. The resulting word agrees with any lane satisfying equality and the two subtraction cases.
* [Loops.antt](src/Loops.antt#L16) lines 16–90 derive plain successes from the other two sets of local equations. Only positive signed exponents reach the shift. For the nested loop the inner proof takes a continuation for every possible accumulator at the next outer head. Both theorems accept all Int64 bit patterns.
* [Map.antt](src/Map.antt#L20) lines 20–82 prove unique addressing and coverage for 256 threads per block by quotient and remainder. `point` joins the three launch premises. Each map uses the corresponding scalar result and the existing `computed` theorem. For length zero the conclusion is vacuous.

A successful plain evaluation implies `Back` in the exported image ([Gcds:85](../unknown-inputs/src/Gcds.antt#L85), [Power:85](../unknown-inputs/src/Power.antt#L85) and [Pairs:104](../unknown-inputs/src/Pairs.antt#L104)). [Flat:12–13](../unknown-inputs/src/Flat.antt#L12), [Common:38–43](../unknown-inputs/src/Common.antt#L38) and [Local:96–113](../unknown-inputs/src/Local.antt#L96) make that an actual run of some number of quiet moves to the caller with the result. Each index gets its own call. There is no claim about Julia scheduling a parallel map. The exporter and the reference compiler are outside this argument ([image limits](../unknown-inputs/README.md#L18), lines 18–19).

## Assumptions and checks

The proof assumes this of the hardware. See [driver.cu](driver.cu#L18) (lines 18–83) and [bench.jl](bench.jl#L53) (lines 53–145). `./run.sh memcheck` on edge cases reported zero errors.

| Assumption | How to test it |
|---|---|
| Upload preserves length, order and Int64 bits in disjoint live buffers. | Compare signed extremes and index-varying data. A further test would round-trip unique tags without a kernel to isolate the copies. |
| Emission, compiler and integer instructions obey the step equations, including simultaneous updates and signed tests. | Regenerate, compare every word with rc1, cover negative exponents, overflow, parity and counter resets. Repeat after compiler changes. |
| The launch uses the stated grid, valid addresses, stable inputs and one visible store per live thread. Inactive threads do nothing. | Check 0, 1, 31–33, 255–257 and 513 elements. Inspect the 256-word guard and run memory checking. The largest launch has 390,625 blocks and 2.4 GB of live words. |
| The launch completes, errors are reported and download sees all stores in order. | Check launch, copy and synchronization status. Repeat maps of different lengths and compare all words after each return. Reject failures. |

The original equality check could accept an old answer if a write was skipped. The repaired harness fills the reference, download buffer and device output with byte `0xaa` before use, outside the timed intervals. A reference word with that pattern fails the check, even if the device agrees, so a surviving marker cannot pass ([bench.jl](bench.jl#L53) lines 53–70, 83–87 and 126–140, and [driver.cu](driver.cu#L42) lines 42–51). The marker suits these test sets only. A true result with that bit pattern would require another. Matching values still cannot certify the physical writer or the number of stores. All seven controlled inputs would also pass a plain copy of the second argument. The grid rules that out, for example at `gcds(1, 2) = 1`.

The guard catches changes to its sentinel. It cannot detect every stray store. These tests only sample the assumptions. Even a mathematically finite loop can outrun a practical launch budget, so restrict inputs before general use.

## Reading the timings

[bench.jl](bench.jl#L93) (lines 93–178) and [driver.cu](driver.cu#L42) (lines 42–68) define the measurements. The CPU is an AMD Ryzen 9 5950X. Julia 1.14.0-rc1 runs with `-O1 --startup-file=no --threads=1` in each process. One worker traverses the whole array. For two workers (CPU2) the parent and a persistent child split it in half, sharing file-backed vectors. Wall time includes the pipe request and reply. There is no core pinning. CPU1/32 is an assumption of perfect linear scaling with no bandwidth or imbalance cost, not a measurement. Two indivisible long calls alone defeat that model.

A warm pass precedes five trials. Each trial times one worker, the GPU and two workers. Each CPU result is compared for exact Int64 equality with the same GPU output. The median of five times is taken independently per column. CUDA events surround the kernel. The inclusive clock spans synchronous copies in both directions, launch and final synchronization, with pageable host memory. Both exclude allocation, startup, input generation, guards, output resets and validation. The kernel column prices a map whose data already reside on the card. The grid moves 1.6 GB in and 0.8 GB out per trial.

* **Grid** uses every ordered pair in {1,…,10,000}², second argument varying fastest. Equality is tested first ([Gcds:16–22](../unknown-inputs/src/Gcds.antt#L16)). Two zeros would return zero. One zero with a positive partner stalls.
* **Equal, grouped, mixed** use 2²⁴ pairs `(visits * s, s)`. Exactly `visits - 1` subtractions precede equality. Each case averages 32 head visits. Equal uses 32 throughout. Grouped and mixed transpose the same data within each CPU half. One call in 32 takes 993 visits, the rest one. Grouped fills whole warps with long calls. Mixed gives each warp one long call.
* **Uniform, long128, long32, outliers** keep 2²⁰ calls, the same outputs `s = k + 1`, and the same total visits. With `m` long calls spaced evenly, each takes `31 * (2²⁰ / m) + 1` visits. The other calls take one. Here `m` is 2²⁰, 128, 32 or 2. This also varies the number of busy warps.
* **Power, pairs** use 2²⁰ calls each. Base words are a wrapping odd-stride sequence, exponents cycle from −1 through 126 and pair counts from 0 through 64. See [Power:16–22](../unknown-inputs/src/Power.antt#L16) and [Pairs:15–26](../unknown-inputs/src/Pairs.antt#L15).

## Original timings and repeats

In the original run ([trials](results.txt#L12), lines 12–71), all 100,000,000 grid results agreed with both Julia traversals on every trial. The grid took 15.51 ms on device and 578.04 ms including transfers, against 7,655 ms on one worker and 4,064 ms on two. An earlier set of five had a median of 317.52 ms including transfers ([lines 73–84](results.txt#L73)) and 15.17 ms for the kernel. Host timing varied substantially.

A separate repeat, whose trials are not in results.txt, took 15.52 ms on device and 559 ms with transfers, against 4,110 ms on two workers. That is a 7.35× speedup, against 7.03× originally. Repeating the earlier version gave 539 ms, so the 318 ms figure did not reproduce. The table shows the original five-run medians.

| Same mean of 32 visits | Longest call in visits | Kernel ms | With transfers ms | CPU2 ms |
|---|---:|---:|---:|---:|
| 2²⁴ equal | 32 | 0.418 | 72.58 | 318.13 |
| 2²⁴ grouped | 993 | 0.591 | 75.38 | 341.50 |
| 2²⁴ mixed | 993 | 8.171 | 78.54 | 316.52 |
| 2²⁰ uniform | 32 | 0.025 | 6.06 | 20.21 |
| 2²⁰ with 128 long | 253,953 | 6.49 | 12.10 | 21.18 |
| 2²⁰ with 32 long | 1,015,809 | 20.14 | 25.98 | 21.49 |
| 2²⁰ with 2 long | 16,252,929 | 304.72 | 309.64 | 21.03 |

Mixing slowed the kernel by 13.8×. Each controlled pair is `(visits * s, s)`, so the result is always the second input ([bench.jl](bench.jl#L93) lines 93–111). The sweep reduces the number of warps containing long calls. Loop visits follow from the inputs. We did not measure stalls or warp activity. At two long calls the original kernel alone took longer than CPU2.

In the separate repeat, mixing cost 13.9×. At 32 long calls the GPU lost to CPU2 including copies in all five additional batches, and on kernel time alone in two of five. There is no stable kernel lead at that point. Five other medians moved by more than a third. They were CPU2 and GPU total for equal and power, and CPU2 for two long calls.

We expect batches that can reuse data on the card to be the way forward. A fast kernel alone says little about short maps. For example, `power` took 0.013 ms on device, 4.49 ms including transfers and 4.31 ms on two workers ([trials](results.txt#L36), lines 36–41). The observed ranges overlap. The GPU won on repeat, so the original `power` ranking is inconclusive.

The [repaired harness](results.txt#L94) was run with `nice -n 19 ./run.sh` and `nice -n 19 ./run.sh memcheck`. All 50 trials passed. The grid medians were 15.48 ms on device and 375.71 ms including transfers, against 4,198.85 ms on two workers. At 32 long calls the kernel lost to CPU2 (20.90 vs 18.09 ms). Keep these trials separate. Resetting outputs before timing can affect cache state.

## Which feature first?

None of this is tried yet.

1. **Read a vector.** Freeze an initialized, in-bounds `Vector{Int64}`. Relate each Julia index to a word in that snapshot, forbid output aliasing and reject 0 and length+1 even when capacity is larger. Test endpoints, reversed order and repeated indices. [flatten:3–5](../unknown-inputs/flatten.ts#L3) stops at unknown cells. [Vector:29–50,112–128](../unknown-inputs/src/Vector.antt#L29) already proves the indexing pattern by hand using the memory operations in [Memory:61–71,477–485](../definition/src/Memory.antt#L61).
2. **Reduce integers next.** Start with the explicit `total` loop. [Vector:190–193](../unknown-inputs/src/Vector.antt#L190) gives its sum modulo 2⁶⁴. Prove the tree covers each leaf once and combines by associative modular addition with zero padding. Specify visibility between stages. Test empty, odd and overflowing inputs across block boundaries. A claim about `Base.sum` would also need its own lowered dispatch and accumulator types.
3. **Floats last.** Choose rounding, contraction, NaNs and subnormals per profile before comparing bits. Test cancellation, signed zero, tiny values and infinities. The [definition](../definition/src/Floats.antt#L151) now rounds `muladd` twice and `fma` once for `-C x86-64`. [F60](../register/findings.md#L64) is fixed. The profile matters even before moving to the card.
