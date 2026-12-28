# The machine code of `sum(A)` keeps to the bound

[float-sum](../float-sum) bounds the error of `sum(A)` for a `Vector{Float64}` in every order that a block allows. It left open whether the compiler stays within these orders. **Here that's proved for two pieces of machine code:** those that Julia 1.14.0-rc1 makes at `-O2`, once for `-C x86-64` and once for `-C native` on a `znver3` (an AMD Ryzen 9 5950X). For every length below 2^63, and all numbers that meet [`Guard`](../float-sum#the-theorem), the code ends, its answer comes out of an allowed order, and it is within the bound.

**The catch: the same `sum(A)` can get other machine code, and that isn't covered.** Who calls it first decides, once for the whole process:

```julia
module Level1
Base.Experimental.@optlevel 1                   # InteractiveUtils and REPL have this line, too
@noinline touch() = Base.donotdelete(0)
end
a = zeros(66); a[3], a[4], a[35] = 0x1p54, 1.0, -0x1p54
f(v) = (Level1.touch(); sum(v))
f(a), sum(a)          # (0.0, 0.0) with -O2, and (1.0, 1.0) without the call of touch
```

The first caller is compiled together with the kernel, the function that adds up a block. If the caller also uses code from a module at level 1, the kernel is a plain loop of 240 bytes, and it stays. The proofs are about the other one, with 368 bytes for `x86-64` and 464 for `znver3`. This is what we measured. Julia promises nothing about it.

**What it's good for:** [fast-comparison](../fast-comparison) answers `sum(a) > t` with this code, and falls back on the other kernel where the bound doesn't settle it. That one is proved for all numbers, not only those that meet `Guard`.

## What you have to trust

**AnTT checks the proofs. It can't check these four things:**

- **The capture:** [capture.jl](capture/capture.jl) reads the bytes out of the memory of a running Julia. It compares them with Julia's own listing, and the addresses in them with what stands there.
- **The decoder:** [decode.ts](capture/decode.ts) turns the listings in [captured](captured) into the table [Live.antt](captured/Live.antt), which the theorem is about. The table names each instruction by its bytes. That these bytes stand for the instruction in the comment above its meaning isn't checked by AnTT.
- **The meaning of 45 instructions in 205 encodings,** in [meaning](meaning). It's written for these two programs, not taken from a model of the processor.
- **That this code is what runs** when you call `sum(A)`. See the catch.

**The meaning was compared with the processor, and that's a test, not a proof.** [replay.jl](capture/replay.jl) is a second interpreter for the same listings. Its answers agree with those of the processor on 41,180 calls, 20,590 for each target, at 1,030 lengths from 0 to 4,097, with infinities, `NaN`, signed zeros and subnormals among the numbers. All `NaN`s count as one there. The calls are of whole functions, not of single instructions. Each instruction that can be reached was used. For 20 lengths up to 2,049 and both targets, AnTT then checks that the meaning in the proofs gives the same tree of additions, number for number.

What the meaning leaves out:

- **Integers don't wrap round,** except where it says so, and a difference never goes below 0. That it's enough for these programs comes from reading them, and isn't a theorem.
- **The stack, the saved registers, and the poll for the garbage collector** are taken to do no harm. So are the parts of a register that nobody reads again.
- **Addresses count numbers, not bytes.** That each read is inside the vector is part of the proof.
- **The usual state of the processor:** round to nearest, subnormals kept, and no trap for a float. Nobody else writes to the vector.

## The theorem

[Machine.antt](Machine.antt), for both targets, every length `n` below 2^63 and every vector:

| | Says |
|---|---|
| `theorem` | **there is** a run that ends, with an answer that is allowed and within the bound for the height `h` |
| `every` | the same for **every** answer that the code can give. There is only one, because two runs that end give the same (`Unique.unique`) |
| `always` | the same with a much smaller height, that of the machine's own tree |
| `together` | this answer and that of the definition are at most twice the bound apart |
| `ends` | without `Guard`: whatever the numbers are, there is a run that ends |

**`Guard` leaves out infinities, `NaN`, and numbers so large that a sum could overflow.** Signed zeros and subnormals are inside. For all others only `ends` speaks: nothing here says what the answer is then.

**The answer is given bit by bit,** and so are the allowed orders. The bound alone doesn't tell `0.0` from `-0.0`.

**The code adds `-0.0` to its partial sums** at the start of a vector loop, which no allowed order does. For finite numbers that changes no bit (`Padding.antt`), so the answer is that of the tree without them.

## How high the tree gets

The bound is `h · M / (2^53 − 1076)`, with `M` the sum of the absolute values. The machine's tree is lower than those of the source:

| | `-C x86-64` | `-C native` (`znver3`) | From the length alone |
|---|---:|---:|---:|
| Up to 1,024 numbers, at most | 260 | 76 | 1,023 |
| **Every length, at most** | **313** | **129** | 1,076 |
| 1,024 numbers, exactly | 260 | 76 | |
| 1,025 numbers, exactly | 134 | 46 | |

- **The upper rows are ceilings,** and can be higher than the tree. Up to 1,024 · 2^d numbers it's 260 + d or 76 + d.
- **Exact heights are proved for 1,024 and 1,025 only** ([Cliffs.antt](Cliffs.antt)). The tree gets lower there, because 1,025 numbers are cut into 513 and 512.
- **An exact height is reached:** for these two lengths there are numbers with which the code loses exactly as much. On this processor, 2^53 and 260 ones give 2^53 with `-C x86-64`. For the other lengths [Worst.antt](Worst.antt) says that such a height exists, not which.

## What isn't covered

- **The other kernel** from the example above, and Julia at `-O0` and `-O1`.
- **A function that calls `sum(A)`.** Julia copies the outer part of `sum` into it, with the code for up to 15 numbers. This copy isn't read. From 16 on it calls the kernel.
- **Another processor, version of Julia, or type.** `-C native` means the `znver3` here. Elsewhere `run.sh` stops, unless you ask for the listings as they are.
- **`sum(f, A)`, `reduce(+, A)`** and other functions, and code that is compiled with other options.

## Run it

The settings are those of [the folder above](../README.md#run-it). It takes about five minutes on two cores.

```sh
docs/frontier/rfc02/unknown-base/arrays/native-sum/run.sh --mistakes
docs/frontier/rfc02/unknown-base/arrays/native-sum/run.sh --captured      # on another processor: the proofs alone
```

4,114 declarations in 73 modules are admitted, without holes, 3,635 of them those of float-sum. Before that the script tries both callers, and reads the code of this machine and compares it with [captured](captured). `--mistakes` has AnTT refuse five: a short length that reads a wrong number; a table without one addition of the vector loop; a cut that forgets its left half; and the heights 259 and 133 in place of 260 and 134.

| File | What it has |
|---|---|
| [Machine.antt](Machine.antt) | **the theorem** |
| [Worst.antt](Worst.antt), [Cliffs.antt](Cliffs.antt) | the worst numbers, and the exact heights |
| [meaning](meaning) | **what you have to trust.** [Frame.antt](meaning/Frame.antt) has the registers, calls and runs, [Intel.antt](meaning/Intel.antt) one line for each instruction, [Cells.antt](meaning/Cells.antt) the vector registers, [Fetch.antt](meaning/Fetch.antt) the way from row to row, and [Trace.antt](meaning/Trace.antt) the additions |
| [captured](captured) | the four listings (address, bytes, instruction), and the table that is made from them. Not for reading |
| [capture](capture) | how they are read, compared and turned into the table, and the example with two callers |
| [proof](proof) | the steps between: the three vector loops ([Packed.antt](proof/Packed.antt), [Turns.antt](proof/Turns.antt), [Foot.antt](proof/Foot.antt)), a block ([LeafCode.antt](proof/LeafCode.antt)), the cuts ([Calls.antt](proof/Calls.antt)), the height ([Height.antt](proof/Height.antt)), and the way to an allowed order ([Native.antt](proof/Native.antt)) |
