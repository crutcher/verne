# How far are Julia's `exp` and `exp2` from the true value?

**`exp(x)` for `Float64` is within 0.54 of the last place of eˣ where the result is a normal number, and within 0.77 of the smallest step, 2⁻¹⁰⁷⁴, where it is subnormal. This is proved from the machine code that Julia loads, for three builds. `exp2` has the same kind of theorem, with 0.5385 and 0.76925, and most of its proof was made from the first one by a program.**

For normal results, in one formula:

$$x \in [-708.3964185322641,\ 709.782712893384] \quad\Longrightarrow\quad \left|\,\texttt{exp}(x) - e^x\,\right| \;\le\; 0.54\,u(x)$$

In words: there the result is finite, and never much worse than the nearest `Float64`, which can be off by 0.5. **The 0.54 doesn't hold near zero.** Below −708.396 results are rounded twice, and one input is proved to miss by more than 0.75 · 2⁻¹⁰⁷⁴.

- **u(x) is the last place of the true value eˣ**, not of the result: the smallest 2ⁱ · 2⁻¹⁰⁷⁴ (i ≥ 0) with eˣ ≤ 2⁵³ · 2ⁱ · 2⁻¹⁰⁷⁴.
- **eˣ is the sum of xᵏ/k! over the real numbers** in the proof checker's library, and not another program.
- **All finite inputs are covered,** without gaps. The ends are neighbouring `Float64`s:

| x | What is proved |
|---|---|
| −708.3964185322641 to 709.782712893384 | finite, and within **0.54 u(x)** |
| −745.1332191019411 to −708.3964185322642 | finite, and within **0.77 · 2⁻¹⁰⁷⁴**. These results are subnormal and rounded twice |
| at or below −745.1332191019412 | `0.0`, and eˣ is at most half of 2⁻¹⁰⁷⁴ |
| at or above 709.7827128933841 | `Inf`, and eˣ is at least 2¹⁰²⁴ |
| `NaN`, `Inf`, `-Inf` | that same `NaN`, `Inf`, `0.0` |

**Seven places, 128 ways.** Julia leaves it to the compiler, at seven `muladd`s in this function, whether to round once or twice. The table holds for all 128 combinations. The three builds use two of them:

| Build, Linux on x86-64 | Bytes | At the seven places |
|---|---|---|
| 1.14.0-rc1 with `-C x86-64` | 352 | rounds twice |
| 1.14.0-rc2 with `-C x86-64` | 352 | rounds twice |
| 1.14.0-rc2 as it starts by default on our machine (Zen 3) | 320 | rounds once |

As far as we know, this is the first such theorem about Julia's own math code. The method isn't new: John Harrison proved [a bound for a binary32 `exp`](https://www.cl.cam.ac.uk/techreports/UCAM-CL-TR-428.html) in 1997, and Rattle's library has a proof for its own.

## Attempts to break it

[sweep.jl](sweep.jl) compares with BigFloat at 160 bits: 22.5 million inputs for each build. They lie anywhere in the range, around the points where the table index changes, in the rows of the table where the error before the last rounding is largest, and among subnormal results.

| Largest distance found | rc1 and rc2, `-C x86-64` | rc2, default | Any of the 128 | Proved |
|---|---|---|---|---|
| normal results | 0.5265 | 0.5265 | 0.5265 | 0.54 |
| subnormal results, in 2⁻¹⁰⁷⁴ | 0.7607 | 0.7606 | 0.7607 | 0.77 |

The worst normal result is at `exp(-304.31733452444354)`. No input was beyond its bound. At all these inputs the loaded method also gave the bits of the formula that the theorem is about.

The checker refuses the proof after each of these changes, tried once each by hand: 0.53 for 0.54, another byte in the code of rc1, another constant, another word in the table, and a range that is one `Float64` longer.

## A way to get such theorems: `exp2`

[second](second/README.md) takes the proof for `exp` to a second function. A program computes the error budget from the constants, the polynomial and the table, writes the new proof, and AnTT checks it. 2,009 of the 2,295 lines stay as they were.

| Proved | Normal results, in last places | Subnormal results, in 2⁻¹⁰⁷⁴ |
|---|---|---|
| `exp2` | 0.53850 | 0.76925 |
| `exp`, with the budget that the program computes | 0.53935 | 0.76968 |

This covers rc2 with `-C x86-64` and by default, and all 128 combinations. The largest distances found for `exp2`, with the same number of inputs, are 0.5247 and 0.7612. One input is proved to miss by more than 0.7606 · 2⁻¹⁰⁷⁴, so its second bound can't be made much smaller.

## Two things that this found

- **Two settings of one Julia give different bits.** `exp(0.3668358146773585)` is `1.4431609538157724` with `-C x86-64` and `1.4431609538157721` by default. Among the 27,892 inputs of Julia's own accuracy test, seven differ, and both settings pass. For each of the seven it's proved that the last of the seven places alone decides, and which answer is closer: five times that of rounding twice ([Certificate.antt](src/Certificate.antt), [Score.antt](src/Score.antt)).
- **Nobody can promise the nearest `Float64` for this code.** `exp(reinterpret(Float64, 0xc086232bdd7e3708))` misses by more than 0.75 · 2⁻¹⁰⁷⁴ with `-C x86-64`. Rounding once at the first place only gives a normal result that misses by 0.501 ([Witness.antt](src/Witness.antt)). The comment in `base/special/exp.jl` says that the remainder is at most log(2)/512; it can be a little larger. The proof doesn't use the comment.

## What it means for Verne

A numeric function can have two promises. **Exactly which bits it gives for a named build** stays Verne's target ([#1541](https://github.com/crutcher/verne/issues/1541)). **How far it is from the true value, whatever the compiler chooses,** is a second promise, independent of the first. The distance alone would accept both answers in each of the seven cases above, so it can't replace the bits.

For the map of rounding choices in #1541, `exp` for `Float64` is known for certain in these three builds.

## What the theorem doesn't say

- Nothing about `Float32`, `Float16` or `BigFloat`, about `exp_fast`, or about functions other than `exp` and `exp2`.
- Nothing about a build in which the compiler joins operations across the function's border, or reorders them. ARM processors and other versions aren't covered by the byte part. The part for all 128 choices starts from the typed code, which is the same in the three builds.
- Nothing about the floating-point status flags, other rounding modes, or a processor set to flush subnormal numbers to zero.
- Nothing about speed.

## What has to be trusted

- **That these are the bytes that run.** [snapshot.jl](bytes/snapshot.jl) reads the one compiled instance of `exp(::Float64)` from the memory of the Julia process. That a call goes to this method isn't proved.
- **The meaning of the instructions.** [Bytes.antt](src/Bytes.antt), about 140 lines, runs the bytes with the input left unknown and follows both sides of each branch. It knows only the instruction forms that occur here. Anything else stops the run, and then there is no theorem.
- **What surrounds the code:** the calling convention, a working stack, Julia's check for the garbage collector at the entry, constants that don't change.
- **Rattle's model of floating-point numbers:** that an x86-64 processor adds, multiplies and fuses as this model of IEEE 754 does, to nearest, ties to even, with subnormal numbers and without traps. The runs above agree with it. They don't prove it.
- **AnTT,** the proof checker, with its built-in arithmetic on natural numbers. There are no axioms and no holes.
- **For the 128 choices only:** [extract.ts](extract.ts), which translates Julia's typed code. For the three builds the proof from the bytes doesn't need it: it is proved that both give the same value.

## How to check

It needs Linux on x86-64, [Rattle's checkout with its AnTT](../../../TOOLCHAIN.md), Bun and GNU diff, and the official builds of Julia 1.14.0-rc1 and rc2.

```sh
export RATTLE=$HOME/src/rattle    # Rattle's checkout
export ANTT=$RATTLE/rattle/build/cargo/x86_64-unknown-linux-musl/release/antt  # its proof checker
export JULIA=$HOME/julia-1.14.0-rc1/bin/julia
export JULIA_RC2=$HOME/julia-1.14.0-rc2/bin/julia
bun docs/frontier/research/exp-distance/run.ts
```

That takes about seven minutes. [results/run.txt](results/run.txt) is its output. **`run.ts proof` alone takes ten seconds and needs only `RATTLE` and `ANTT`:** 308 declarations in 27 modules, nothing from a cache. The parts:

| Part | What it does |
|---|---|
| `typed` | translates the typed code again and compares with [Typed.antt](src/Typed.antt) and [Words.antt](src/Words.antt) |
| `disassembly` | the first extractor: reads the disassembly and compares with [Machine.antt](src/Machine.antt), which the proof uses only as a step in between; then calls `exp` at the two witnesses and the cutoffs |
| `bytes` | reads the three methods again, compares with [Image.antt](src/Image.antt), and runs Julia's own accuracy test |
| `proof` | checks everything from nothing |
| `sweep` | the 22.5 million inputs for each build; `MILLIONS=1` makes it ten times shorter |
| `second` | captures `exp2`, writes its proof, checks it from nothing, and runs the same number of inputs |

`bytes` compares with stored bytes, so its third build needs a processor for which Julia picks the same code. Here `-C haswell` and `-C znver3` give it and `-C x86-64-v3` doesn't. `extract.ts`, `native.ts` and `bytes/run.ts` write the generated files again with `--write`.

## Where to read

Start with [Statement.antt](src/Statement.antt), 70 lines: `loaded_code` is the first row of the table for the three builds, `every_choice` for the 128 combinations, `not_finite` the last row. The other rows are `Result` in [All.antt](src/All.antt), joined to the bytes by `from_bytes` in [Certificate.antt](src/Certificate.antt).

The argument: x = (256k + j) · log(2)/256 + r, with a table for 2^(j/256) and a short polynomial for eʳ. The sum before the last rounding is within 4.4 · 10⁻¹⁸ of eˣ, relatively. That's less than 0.04 u(x), and the last rounding adds at most 0.5.

| Step | Files |
|---|---|
| j, k and the remainder r | [Index](src/Index.antt), [LogStep](src/LogStep.antt), [Reduce](src/Reduce.antt) |
| The table against 2^(j/256), in whole numbers | [Table](src/Table.antt) |
| The polynomial, exact and with its roundings | [Kernel](src/Kernel.antt), [Round](src/Round.antt), [Combine](src/Combine.antt) |
| Table and polynomial together, and the shift by k | [Restore](src/Restore.antt), [Scale](src/Scale.antt), [Exp](src/Exp.antt) |
| From a relative error to the last place; subnormal results | [Ulp](src/Ulp.antt), [Gradual](src/Gradual.antt) |
| All finite inputs, without gaps | [Range](src/Range.antt), [Source](src/Source.antt), [All](src/All.antt) |
| From the bytes to the typed code | [Bytes](src/Bytes.antt), [Link](src/Link.antt), [Certificate](src/Certificate.antt) |

[notes](notes) holds the author's reports as they were written, apart from paths and a few words: [round 1](notes/round-1.md) from the typed code, [round 2](notes/round-2.md) from the bytes, [round 3](notes/round-3.md) on `exp2`, the [predictions](notes/predictions-2.md) made [before](notes/predictions-3.md) two of them, and the [proposals](notes/proposals.md). Counts and times in them are of that day.

## Next

1. **`exp10`, then `log`.** [exp2](second/README.md) kept 2,009 of 2,295 lines, but by a script that edits proof text. First state one theorem that takes the reduction, the polynomial and the table as data, and freeze it before the third function. If that one needs changes to the shared argument, the general theorem isn't worth more work.
2. **The seven inputs as conformance tests** for a named build, with the subnormal range added. Julia's accuracy test for `exp2` on `Float64` starts at −1022 and so misses all subnormal results.
3. **Decide what may be seen after a function is replaced.** `exp2(1024.0)` and `exp2(floatmax())` both return `Inf` but leave different status flags, which a C function can read.
