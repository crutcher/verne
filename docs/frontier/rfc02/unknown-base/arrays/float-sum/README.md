# How wrong can `sum(A)` be, if the compiler chooses the order?

`sum(A)` of a `Vector{Float64}` depends on the order of the additions, because each one is rounded. Julia leaves part of the order to the compiler, so the answer can change with `-O2` or with the CPU. **What was found:** a bound that holds for all these answers at once, and hardly grows with the length.

**For every length below 2^63, and every order in which a block of at most 1,024 numbers is added up: a finite answer is within `h · M / (2^53 − 1076)` of the exact sum.** `M` is the sum of the absolute values. `h` is how many additions stand one after the other, at most 1,023 and one more for each time that Julia cuts the vector in halves. For a million numbers that's 1,033, not 999,999.

**Does the compiler stay within these orders? That's proved for two pieces of machine code only,** in [native-sum](../native-sum): what Julia 1.14.0-rc1 makes at `-O2` for `-C x86-64` and for one processor. The theorem here is about every order that `Allowed` describes: each number once, and no number in another block. LLVM's flag `reassoc`, which Julia sets here, permits more on paper. For all other code there are only [measurements](#what-native-julia-does), on one machine.

## Why the order matters

```julia
a = zeros(66)
a[3], a[4], a[35] = 0x1p54, 1.0, -0x1p54
sum(a)          # 0.0 with -O1, 1.0 with -O2
```

With `-O2` it can also be 0.0: [the first caller decides](../native-sum).

From the left to the right, the 1 is lost in 2^54 + 1. With `-O2` the two large numbers meet first, so elements have changed places. That Julia does this is known (`59657` in Julia's tracker), and `reduce(+, a)` does it too, though its help says that it doesn't (crutcher/verne#3393).
Both answers are allowed ones here (`first` and `second` in [Choice.antt](Choice.antt)).

## The theorem

`bound` in [Sum.antt](Sum.antt). `Allowed a n x` says that the bits `x` come out of one of these orders:

- Up to 1,024 numbers are added in **any** order: with any parentheses, and with elements changed round. Each is used exactly once.
- More are cut in the middle, the left half with one more if the number is odd, until each part has at most 1,024. The two results of a cut are added.
- No numbers give `+0.0`.

That's more than Julia needs: it adds the first two numbers of a block before the loop, and below length 16 it goes from the left to the right.

**The height `h`** can be `n − 1`, or `1023 + d` for any `d` up to 53 with `n ≤ 1024 · 2^d`, or the real height of the tree if that's known (`specific`). 1,076 is enough for every length.

**Nothing may overflow,** and either of two things is enough for that:

- **The answer is finite.** Then all sums on the way were, and the bound holds. Nothing else is asked.
- **`Guard`,** which is only about the numbers, not about the order: each is finite, and `M · 2^53 / (2^53 − 1076)` is at most `floatmax()`. Then every allowed answer is finite, and within the bound.

Without `Guard` one order can give a number and another `Inf` or `NaN`. Very small numbers need no exception: a sum of two `Float64` that is subnormal is exact.

## It can't be much better

**For every allowed tree there are numbers that nearly reach the bound for the height of this tree** (`Sharp.tight`): 2^53, a 1 beside each addition on a longest path, and zeros. Each 1 is lost, so the error is exactly `h`, and `M` is 2^53 + h. That is the bound times (2^53 − 1076) / (2^53 + h).

For the height taken from the length it depends on the length:

- **Up to 1,024 numbers it's nearly sharp,** too: some allowed order loses n − 1 on 2^53 and n − 1 ones (`Choice.full`).
- **Just above 1,024 it can be twice too large.** 1,025 numbers are cut into 513 and 512, so no tree is higher than 513, and the rule says 1,024.

## The tie to Julia's code

- **`Execute.runs`: the definition's own answer.** It starts at the call `sum(A)` in an [image](image.jl) of Julia's code. For every length below 2^63 and all bits, `NaN` and infinities included, it ends with the sum in the order of the source, and with the heap as before and one new type variable in it (no value of the program has it). That order is `ordered`, the same function as for [`Int64`](../blocks).
- **`Same.same_sum`: one NaN or another.** The theorems about orders and bounds use the library's addition, which has one NaN for all. The definition's gives an operand's own, as Julia does. In the order of the source the two sums have the same bits, or both are a NaN.
- **`Member.member`: this order is an allowed one.**
- **`Execute.compare`:** under `Guard`, the definition's answer and any other allowed one are at most twice the bound apart.

The definition keeps [its decision](../../../definition/DECISIONS.md) to add in order.

339 answers of the theorem are compared with those of `sum(A)` and `reduce(+, A)` in Julia at `-O1`, bit by bit, at lengths from 0 to 2,049: 0, 1 and 2 among them, `-0.0` alone and mixed with `0.0`, infinities, `NaN`, overflow and subnormals. All agree, also in the bits of a `NaN`.

## What native Julia does

**This is measured, not proved.** For the two rows with `-O2`, [native-sum](../native-sum) has a proof about the machine code. The measurements are with Julia 1.14.0-rc1 on one x86-64 machine with AVX2, for its own CPU and for plain `x86-64`.

If two large numbers cancel and a 1 survives, the two have met first. So three numbers and zeros tell which of three positions meet first, and enough such questions give the whole tree, provided that there's one tree for each length. [recover.jl](native/recover.jl) works it out for 1,028 lengths, 1 to 1,024 among them, in six settings. For 1,024 numbers:

| | Height | Lost on the worst numbers for this tree |
|---|---:|---:|
| `-O0` and `-O1`, both CPU targets | 1,023 | 1,023 |
| `-O2 -C x86-64` | 260 | 260 |
| `-O2 -C native` | 76 | 76 |

- The trees predicted `sum(A)` on 18,504 other vectors, bit for bit. In all 6,168 constructed cases the loss was exactly the height.
- Each tree has every position once, and longer vectors are cut in the middle, so all of them are allowed ones.
- On two ordinary sums of 100,000 numbers the error was below 0.24% of the bound for the length.

This is no proof for other numbers, lengths, CPUs or versions: code that chooses its order by the values could pass all of it.

## What the theorem doesn't say

- **Anything about `sum(f, A)`, other types, or `reduce(+, A)`.** For the last one only the comparisons speak. With `-O2 -C native`, `sum(abs2, A)` puts a product and a sum into one rounding, which isn't an addition of rounded numbers.
- **Zeros that the compiler adds.** The vector code starts its partial sums with `-0.0`, which changes no finite sum. A tree here has no such leaves. [native-sum](../native-sum) shows that the bits stay the same.
- **Another rounding mode, or subnormals set to zero.**
- **The sign of zero:** an error of 0 doesn't tell `0.0` from `-0.0`.
- **What you have to trust:** AnTT; that the definition does what Julia does; and that the image holds Julia's code. The vector is a fresh one, on one thread.

## Run it

The settings are those of [the folder above](../README.md#run-it). It takes a minute or two on two cores.

```sh
docs/frontier/rfc02/unknown-base/arrays/float-sum/run.sh --mistakes
docs/frontier/rfc02/unknown-base/arrays/float-sum/run.sh --native      # measures this machine, too
```

3,845 declarations are admitted, without holes. `--mistakes` has AnTT refuse five: 1,022 in place of 1,023 for a full block; 2^54 in place of 2^53; an order that takes one number twice; that the two answers above are equal; and blocks of 1,025.

| File | What it has |
|---|---|
| [Shape.antt](Shape.antt), [Once.antt](Once.antt) | the allowed orders, their height, and that each number is used once |
| [Step.antt](Step.antt), [Account.antt](Account.antt), [Error.antt](Error.antt) | one addition, the account of the errors, and one tree. The rounding of an addition comes from Rattle's library for floats |
| [Sum.antt](Sum.antt) | **the theorem** |
| [Sharp.antt](Sharp.antt), [Choice.antt](Choice.antt) | the worst numbers for each tree, and the examples |
| [Member.antt](Member.antt), [Execute.antt](Execute.antt) | the order of the source is allowed, and the definition's run |
| [image.jl](image.jl), [specialize.ts](specialize.ts), [trials.jl](trials.jl) | the image, the proofs of [blocks](../blocks) rewritten for `Float64`, which AnTT checks again, and the comparisons |
| [native](native) | the measurements |
