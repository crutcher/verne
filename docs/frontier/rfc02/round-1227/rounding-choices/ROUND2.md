# Give me any 75 bits. All ten tests will pass.

*Proved.* Start each of [ten Julia assertions](./round2/panel.jl) afresh on the exported rc1 image. At every direct Float64 `muladd_float`, take the next bit. Zero rounds the product before adding. One fuses and rounds once. Even an adversary choosing bits after seeing earlier results cannot make a single assertion fail.

*Read.* I committed the [rejection criteria](./round2/KILL.md#L5) in `33bd2d26e`. A helper who had never seen the argument selected difficult cases from Julia’s tests. I froze the predicates and tolerances in `153444ce5` before running them.

*Ran.* Reference Julia 1.14.0-rc1 with `-C x86-64` and a separate native rc2 run here each gave ten passes. All ten reference answers matched. The exporter included all ten calls and borrowed `return_type` answers from rc1.

**Drop my proposal to use these tests to pick library edits.** Ten checked answers cleared the bar of five. Four reached no choice. None let a choice reverse the verdict. That fails criterion two.

## A change that exposes another change

*Proved.* Take the exact power check at rc1 `test/math.jl:1684`.

```julia
8.758520413376658e-5^70.55863059215994 == 5.052076767078296e-287
```

[Power.antt](./round2/Power.antt#L27) follows the definition to call 9 in `pow_body`, takes each edge, then reaches call 17 in `exp_impl`. With all other products rounded separately, call 17 produces these Float64 encodings.

| Call 9 | Call 17 separate | Call 17 fused |
|---|---:|---:|
| Separate | 4412017273180360248 | 4412017273180360248 |
| Fused | 4412017273188426758 | 4412017273188426759 |

Flipping 17 alone leaves its bits unchanged. Fuse 9 first and 17 chooses between adjacent floats. **The exact power still passes under all 131,072 histories.** *Read.* The correction goes from rc1 `base/special/pow.jl:106–110` into `base/special/exp.jl:243–245`.

## How much did the tests settle?

*Proved.* [All.antt](./round2/All.antt#L20) and [ten generated theorems](./round2/run.ts#L46) establish these counts on every path.

| Assertion | Choices each | Histories each |
|---|---:|---:|
| Scaled `hypot` | 4 | 16 |
| Sine of Float64 π | 6 | 64 |
| Subnormal `sech` | 7 | 128 |
| Two forms of `atan` | 24 | 16,777,216 |
| Two exact powers | 17 | 131,072 |
| Two explicit `fma` tests, `sqrt`, `div` | 0 | 1 |

*Proved.* [The checker](./round2/All.antt#L72) can share a continuation only after establishing equality of the **whole successor states**. All 24 pairs in `atan` agree. Elsewhere it can follow both branches and share again later. It ignores stored answers and requires a true Bool at every leaf. [Fork.antt](./src/Fork.antt#L65) keeps thread zero, quiet input and hardware feature answers fixed. Separate rounding recovers the definition’s ending. Export correctness, other compiler freedoms and mathematical accuracy remain open.

*Ran.* Outside the panel, two tests of `prevfloat(1.0)^(-2^62)` have targets **51,893 Float64 steps apart**. Both pass. *Read.* One allows two spacings, the other the default relative tolerance (rc1 `test/math.jl:1695–1703`, `base/floatfuncs.jl:230–236,325–338`).

## Make the nightly job try to reverse the answer

*Read.* The [plan] targets 280 passes in 400 tests. The [fusion map](../../../../design/fidelity.md#L267) flips one site at a time on sampled outputs. Neither measure tells a lab whether its decision survives every combination. Call 17 shows the danger of inferring internal independence even when the public answer is stable.

*Guess.* Let a lab publish a Julia assertion alongside a paper and give the next lab freedom to choose the hardware. Start with those 400 tests. For each, publish a proof covering the allowed choices, two histories reversing the verdict, or “unknown”. Demand a separate check that a new engine stays within those freedoms. I’d fund that before expanding the map.

*Ran.* The [full replay](./round2/README.md) took 212 seconds on one core with no proof cache and no holes. Run from the root.

```sh
nice -n 19 taskset -c 17 timeout 290s bun docs/frontier/rfc02/round-1227/rounding-choices/round2/run.ts
```
