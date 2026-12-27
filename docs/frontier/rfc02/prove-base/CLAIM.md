# The claim

**Twenty-two functions of Julia 1.14.0-rc1's `Base` do what is written in the statements below, for every argument that they name.** Each theorem speaks of a run of the code that rc1 itself lowers, step by step, on the kernel in `antt/src/Kernel.antt` (with `Heap.antt` for the last two): what it returns, and for which arguments it throws an error of which type.

| Functions | Statements |
|---|---|
| on `Int64`s: `mod`, `ispow2`, `invmod`, `ndigits`, `gcd`, `fld`, `lcm`, `isqrt`, `Base.power_by_squaring`, `binomial` | `antt/src/Statements.antt` |
| on `Int64`s: `cld`, `mod1`, `fldmod`, `gcdx`, `clamp`, `bitrotate`, `Base.Checked.checked_mul`; `factorial` up to 20 and below 0; `nextpow` for powers of 2; `powermod` for powers that aren't negative | `antt/src/Statements2.antt` |
| on a `Vector{Int64}`: `reverse!`, and `searchsortedfirst` for a vector in increasing order | `antt/src/MemStatements.antt`, the last two |

The words in the statements are ours. `antt/src/Image.antt` and `MemImage.antt` hold the lowered code, written by `export/run.sh`; the proofs are beside them, a file for each function. `fast/` is a Rattle `gcd` whose contract is stated with a run of `Base`'s own.

Check everything from nothing: `antt/run.sh check --no-cache src` (5 to 20 s). Compare the kernel with rc1: `export/run.sh`, then `antt/edges.sh`. Compare the Rattle function with rc1: `fast/compare.sh`.

**What is trusted:** AnTT with its native numbers; the exporter and its tables of methods and types, taken from one world of a fresh session; that `step` and the 60 primitives of `Kernel.antt` are Julia's.

## The patched `nextpow`

`patched/` is about rc1 with one method changed, the `nextpow` of `patched/nextpow.jl` (JuliaLang/julia issue 45880: above 2^62, rc1's own gives a negative number). **For every `x::Int64`, `nextpow(2, x)` throws a `DomainError` if x ≤ 0, returns the least power of two that is at least x if 0 < x ≤ 2^62, and throws an `OverflowError` if x > 2^62. Whenever it returns, the number is right.** These are `Nextpow_patched` and `Never_wrong` in `patched/src/Statement.antt`, proved in `patched/src/Nextpow.antt`.

`bun patched/run.ts check` checks it from nothing (3 s); the head of `run.ts` lists the other commands. The image comes from the same exporter, which first evaluates the method into rc1's `Base`, with the front end that built `Base`. `run.ts same` tests this way of patching: with rc1's own text it gives the image of `antt/src` again. `run.ts mutants` plants four mistakes; each time the proof fails, and AnTT proves that the claim is false there.

Trusted: the same as above. Not claimed: other bases than 2, other types than `Int64`, and what the exceptions hold.

**What isn't claimed of the twenty-two:** what an exception holds, only its type. `factorial` above 20, `powermod` with a negative power. Which of the many coefficients `gcdx` gives. A vector whose size says more than its memory holds, or whose bytes another memory shares (`unsafe_wrap`). That Julia's compiler, or a processor, keeps the meaning of the lowered code.
