# `sum(a) > t` faster, with exactly the answer of the slow way

**Adding numbers in another order is faster, and can change the result.** The usual choice is between the two: fast, or the same answer every time. For a yes-or-no question one can have both. `sum(a) > t` needs the exact last digit of the sum only if the sum comes very close to `t`. So add up fast, look how close it was, and add up again slowly only if it was too close.

**Here that's proved for real machine code.** For every `Vector{Float64}` shorter than 2^63 and every threshold, with infinities, `NaN` and overflow among them, the fast program ends and says what [our definition of Julia](../../../definition) says, which adds in a fixed order. No accuracy is assumed of the user's numbers: where the shortcut isn't safe the program finds that out by itself.

**It's about two installed programs,** those that Julia 1.14.0-rc1 makes at `-O2` for `-C x86-64` and for `-C native` on one processor, an AMD Ryzen 9 5950X (`znver3`). And it's a function that you call in place of `sum(a) > t`. Julia doesn't make it by itself.

## How fast

Nanoseconds for each number, when the sum isn't close to `t`:

| Numbers | Target | In order | **This program** | | Julia's own `sum` |
|---:|---|---:|---:|---|---:|
| 1,024 | `x86-64` | 0.77 | 0.61 | **1.3 times as fast** | 0.29 |
| 16,384 | `x86-64` | 0.77 | 0.57 | **1.3 times** | 0.29 |
| 16,777,216 | `x86-64` | 1.05 | 1.52 | 0.7 times, so slower | 0.78 |
| 1,024 | `native` | 0.77 | 0.19 | **4.1 times** | 0.09 |
| 16,384 | `native` | 0.77 | 0.19 | **4.1 times** | 0.10 |
| 16,777,216 | `native` | 1.15 | 1.35 | 0.9 times, so slower | 0.67 |

- **In order** is a plain loop of rc1 that adds as the definition does. Without the shortcut this is what the definition's answer costs. **Julia's own `sum`** is faster than both, and that's the one whose answer can be on the wrong side.
- **For a vector that no longer fits the caches it doesn't pay** with these numbers: the program reads the vector twice, once to look at the numbers and once to add.
- **If the sum is too close to `t`, it's slower than adding in order,** since then it does both: 1.4 ns for `x86-64` and 1.0 ns for `native` at the two shorter lengths, against 0.77.
- **There's another way to be fast at some lengths.** Eight blocks can be added side by side without changing the order. At 16,384 numbers that took 0.22 ns for a number with `x86-64`, much less than this program, and 0.20 ns with `native`, about the same. It's tested, not proved, and written for this one length.
- **The times come from a shared machine** with a load of about 90 on 32 cores. The table has the median of four runs, each the median of nine batches, in time of the thread. At the two shorter lengths each run gave between 1.2 and 1.4 times for `x86-64` and between 3.9 and 4.4 for `native`; at the longest, 0.6 to 0.7 and 0.8 to 1.0. On a quieter machine they can be others.

## How it decides

1. **Are all numbers below 16 in magnitude,** and is the length at most 2^32? A quick pass over the bits says so. If not, add in order.
2. **Add up fast:** `x`, by Julia's own `sum`. [native-sum](../native-sum) proves how far that can be from the exact sum.
3. **Compare** `x - t` with a radius: 2^-25 up to 4,096 numbers, 2^-17 up to about a million, 2^-5 up to 2^32. Above it the answer is yes, below its negative no.
4. **Otherwise,** also if `t` or `x - t` isn't finite, add in order and compare.

The radius has to be larger than the errors of both sums and of the subtraction together. These three are the smallest powers of two that this bound allows: with half of one the proof doesn't go through.

An example where it matters, with 66 numbers: 1, 2^-54 and −1, at places 3, 4 and 35, and zeros. Added in order it's 0. The fast sum gives 2^-54, so "is it above 0?" would be answered with yes. The program sees that it's close, adds again, and says no.

## The theorem

`substitute` in [Substitute.antt](Substitute.antt), for both programs, every vector of a length `n` below 2^63, all its 64-bit patterns, and every pattern of `t`. There is one Boolean `v` with:

- the machine code has a run that ends with `v`,
- **every** run of it that ends, ends with `v`,
- the definition's run of `f(a, t) = sum(a) > t`, with the statements of rc1, ends with `v` and leaves the heap as it was, but for one new type variable that no value of the program has. Its sum may be another NaN than the library's; no number is below a NaN, so `v` is the same.

## What you have to trust

AnTT checks the proofs. It can't check these:

- **All that [native-sum](../native-sum#what-you-have-to-trust) asks for:** the capture, the decoder, and the meaning of the instructions of `sum`.
- **The meaning of the instructions that are new here,** in [meaning](meaning): 54 for the comparison, 39 for the program around it, 123 for the pass over the numbers, and 29 more for the plain loop, each counted once for each way it's encoded. They're written for these programs, and not taken from a model of the processor.
- **That this code is what runs.** [install.jl](capture/install.jl) reads it out of the running Julia and compares every byte with [captured](captured), and each address in it with what stands there. At each call it checks that nothing was defined since, and that the processor rounds as usual. This wrapper is Julia code and isn't part of the theorem.
- **The surroundings:** enough stack, the poll for the garbage collector does no harm, the code stays where it is, and nobody else writes to the vector. How long it takes, and the processor's flags for inexact results, aren't compared.
- **That the definition does what Julia does,** and the exporter that brings in the statements of `sum(a) > t`.

**Tested, not proved:** 65,856 comparisons for each of the two programs agree with a loop of our own, with lengths up to 1,048,577 and infinities, `NaN`, subnormals and random bits among the numbers. With `t` equal to the sum in order, Julia's own `sum` would have been on the wrong side for 239 of 512 random vectors of 16,384 numbers on this processor. The program was right each time.

## What isn't covered

- Other processors, versions of Julia and options, `Float32`, and views.
- `sum(abs2, a) > t` and other functions of the elements. Products and `fma` round, too, and that needs another bound.
- `>=`, `<`, and a threshold that isn't a `Float64`.
- Whether a larger bound than 16, or another radius, would be faster on real data. Numbers of 16 and more always take the slow way.

## Run it

The settings are those of [the folder above](../README.md#run-it). It takes about five minutes on two cores.

```sh
docs/frontier/rfc02/unknown-base/arrays/fast-comparison/run.sh --mistakes
docs/frontier/rfc02/unknown-base/arrays/fast-comparison/run.sh --times         # measures, too
docs/frontier/rfc02/unknown-base/arrays/fast-comparison/run.sh --captured      # on another processor: the proofs alone
```

6,056 declarations in 108 modules are admitted, without holes, 4,114 of them those of native-sum and float-sum. With `--captured` it's 6,016 in 107, without the comparison with this processor.

`--mistakes` makes nine changes, and AnTT refuses each: a radius of 2^-26 in place of 2^-25; a pass that lets numbers up to 32 through; one that stops one number early; `t - x` in place of `x - t`; a yes at the very edge of the radius; the fast way for up to 2^33 numbers; a second question that goes to the fast sum again; one that is answered with `>=`; and a definition that compares the other way round. The first, second, fifth and sixth might still give right answers, since the radii have some room. They aren't the programs that were proved.

| File | What it has |
|---|---|
| [Substitute.antt](Substitute.antt) | **the theorem** |
| [Range.antt](Range.antt), [Radius.antt](Radius.antt), [Decide.antt](Decide.antt) | what the pass over the bits says, the three radii, and why the comparison is right outside them |
| [meaning](meaning) | **what you have to trust:** [Judge.antt](meaning/Judge.antt) for the comparison, [Dispatch.antt](meaning/Dispatch.antt) for the program around it, [ScanIntel.antt](meaning/ScanIntel.antt) for the pass, [ScalarIntel.antt](meaning/ScalarIntel.antt) for the plain loop, and the frames they work on |
| [caller](caller) | the definition's side: the image of `f(a, t)`, and [Observe.antt](caller/Observe.antt), its run |
| [captured](captured) | the listings (address, bytes, instruction), and the tables that are made from them. Not for reading |
| [capture](capture) | the Julia source ([core.jl](capture/core.jl)), how it's installed and compared, the tests and the times ([bench.jl](capture/bench.jl)) |
| [proof](proof) | the steps between: the pass over the numbers (`Scan…`), the plain loop (`Direct…`), and the comparison ([Branch.antt](proof/Branch.antt)) |
