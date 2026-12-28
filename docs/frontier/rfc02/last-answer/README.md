# Two examples that we counted as right and aren't

In interactive Julia `ans` is the last answer:

```julia
julia> unsigned(Int8(2))
0x02

julia> typeof(ans)
UInt8
```

[The script](../yardstick/show_inputs.jl) that takes down what Julia 1.14.0-rc1 shows for the examples in `Base`'s documentation didn't set `ans` until 28 December 2026. There it stayed `nothing`, and the second answer was `Nothing`. [Our definition](../definition) ran the same script, said `Nothing` as well, and was counted as right. **The script sets `ans` now.** This page keeps what the old counts missed.

**It changes two verdicts.** 14 of the 1,008 examples use `ans`. For 11 the definition stops, for one it has no answer, and these two were counted as right:

| | From | Our script | Interactive Julia, and the documentation |
|---|---|---|---|
| D0331, `int-6` | `base/int.jl`, line 247 | `Nothing` | `UInt8` |
| D0856, `docs_basedocs-63` | `base/docs/basedocs.jl`, line 2598 | `false` | `true` |

[check.ts](check.ts) runs both on rc1 and rc2, in three ways: with a copy of the script as it was, with the script of today, and in interactive Julia. The last two agree with each other and with the documentation.

**The counts without them:**

| Count (C20) | Was | Is |
|---|---|---|
| before the repairs | 681 of 1,151, 59.2% | 679 of 1,149, 59.1% |
| after the repairs | 699 of 1,150, 60.8% | 697 of 1,148, 60.7% |
| on the definition of `b4167253b` | 716 of 1,163 | 714 of 1,161 |

The two are left out, and not counted as wrong: the definition did what the script asked. Whether it would be right with `ans` set hasn't been tried, since both images would have to be made anew. [The tables](../yardstick) still say `right` for the two rows, because they hold the comparison with the script.

**What isn't covered:** other ways in which our script differs from a session. It runs all inputs of an example in one process, as a session does, but what `ans` is after an error or after a line that ends with `;` wasn't compared.

## Run it

Set `JULIA` (1.14.0-rc1) and `JULIA_RC2` (1.14.0-rc2). It takes half a minute.

```sh
bun docs/frontier/rfc02/last-answer/check.ts
```
