# Julia's annotations: claim, meaning, or hint

For #3949. **No annotation needs a region of its own semantics on `XCode`.** What `@fastmath` changes is a set of
operations with names of their own, what `@simd` allows is a freedom that Verne may leave unused, and `@inbounds` is a
claim. One choice for the whole run is enough, and a host makes it ([below](#scoped-semantics)).

Everything about Julia here was read in 1.14.0-rc2's sources or run on rc2, on x86-64. The probes are in
[probes/annotations](probes/annotations/). What Verne does was read in `crates/verne/lower/README.md` and tried with a
`verne` built from `main` on 30 December.

## The table

Three classes. A **claim** can be false, and Julia relies on it without a check. A **meaning** is part of what the
program says: leaving it out can change an answer. A **hint** can be left out, and only a program that asks the
compiler sees it. The counts are calls of the macro in Base, the Compiler and the standard library (`count.jl`).

### Claims

| Annotation | Count | What is claimed | Where Julia uses it | Verne today | Verne should |
|---|---|---|---|---|---|
| `@assume_effects` | 70 / 0 / 2 | its settings, for every argument that the signature admits | `Compiler/src/abstractinterpretation.jl:4016` (a method), `:4059` (an expression); `override_effects`, `:4080` | keeps the definition, or the expression at a call; drops the claim | keep it as a note (#3932), give it a verdict (#3920), use it only when proved |
| `@_total_meta`, `@_foldable_meta` and the other nine `@_…_meta` with effects | 31, 38, 42 in Base only | the same, written in a body | `base/essentials.jl:196-376`, `base/boot.jl:328-357` | dropped: nothing in Base, `false` in `Main` | the same |
| `Base.@pure` | 0 | `:foldable` | `base/deprecated.jl:556`, one line | refused | expand it as Julia does; then it is the row above |
| `@inbounds` | 454 / 19 / 764 | no `@boundscheck` that it turns off would fail | `Compiler/src/ssair/inlining.jl:340`, `:354` (when a call is inlined); `src/cgutils.cpp:2408` | the expression; every check is made | keep the check until it is proved never to fail |
| `Base.@_safeindex` | 9 in Base | the same, for `getindex` and `setindex!` in one loop | `base/array.jl:132` | not tried | the same |
| `@simd ivdep` | no use found | no iteration depends on memory that another one writes | `base/simdloop.jl:131`, `src/llvm-simdloop.cpp:278` | refused | run the loop in order; the claim is then not used |
| `Base.Experimental.Const`, `@aliasscope` | 0 | nobody writes the array inside the scope | `base/experimental.jl:32`, `:52` | refused | an ordinary read; the claim is not used |
| `@ccall gc_safe = true` | see `@ccall` | the C function doesn't touch Julia's heap | the foreign call's flag | not tried | the binding states it (#3920: *trusted*) |

### Meanings

| Annotation | Count | What it says | Where Julia decides it | Verne today | Verne should |
|---|---|---|---|---|---|
| `@fastmath` | 4 in Base | `+` in the text becomes `add_fast`, `isnan` becomes `isnan_fast`, which is `false`, and so on. A function that is called keeps its own operations | `base/fastmath.jl:156` rewrites the text; `src/intrinsics.cpp:1258` lets LLVM change `*_float_fast` | refused | expand it as Julia does; each `*_float_fast` is the plain operation, as under `--math-mode=ieee` |
| `@simd` | 12 / 0 / 79 | another loop: it asks for a length and an index, so an iterator without a length throws a `MethodError`. And its float sums may be added in another order | `base/simdloop.jl:57`; `src/llvm-simdloop.cpp:196` | refused | expand it as Julia does, drop the mark `loopinfo`, add in order |
| `muladd` (a function, found on the way) | | one rounding or two, as the compiler likes | `src/intrinsics.cpp:1725` | refused in a program; the copied `^` rounds at each place as rc2 does (#1541) | one rounding, as rc2 compiles a call that stands alone |
| `@boundscheck` | 121 / 0 / 68 | this block may be left out where a caller claims `@inbounds` | `inlining.jl:384`, `:423` | always runs | stay (#2077) |
| `@propagate_inbounds`, `@_propagate_inbounds_meta` | 113 / 0 / 82, 37 | the caller's `@inbounds` reaches one call further. It claims nothing alone | `base/expr.jl:1107`; `inlining.jl:343` | keeps the definition | keep it as a note, so that an obligation finds its caller (#3932) |
| `GC.@preserve` | 78 / 0 / 98 | the objects live as long as the block | `base/gcutils.jl:237` | refused in all four programs that were tried | keep it once raw pointers exist; without them it says nothing |
| `@atomic` and its kin | 128 / 24 / 59 | an order of memory operations | `base/expr.jl:1456` | reads and writes of a field, in one order for all | stay until there are threads |
| `@generated` | 8 / 0 / 4 | the body makes the code. It has to be pure, which nobody checks: that half is a claim | `base/expr.jl:1326` | refused | its own work; note the claim |

### Hints

| Annotation | Count | How a program can see it on rc2 (`seen.jl`) | Where Julia reads it | Verne today | Verne should |
|---|---|---|---|---|---|
| `@inline`, `@noinline` | 582 / 40 / 370, 138 / 9 / 50 | a frame says `inlined`. And a `@boundscheck` under `@inbounds` runs if its function isn't inlined | `Compiler/src/optimize.jl:119-145`, `:333` | dropped | stay |
| `@nospecialize`, `@specialize`, `@nospecs` | 549 / 694 / 119, 1 / 14 / 0, 0 / 138 / 0 | not found | `src/gf.c:1223` | the parameter | stay |
| `@nospecializeinfer` | 7 / 90 / 0 | `map(f, Int[])` is a `Vector{Any}` instead of a `Vector{Int64}` | `abstractinterpretation.jl:680` | keeps the definition | note it once inference answers a program (#3914) |
| `@constprop` | 30 / 0 / 61 | the same | `abstractinterpretation.jl:1020`, `:1305` | keeps the definition | the same |
| `Base.Experimental.@max_methods` | 0 / 0 / 1 | the same | `Compiler/src/inferencestate.jl:1473` | refused | keep the definition, then the same |
| `@compiler_options` | 0 / 0 / 1 | `infer = no`: the same | `src/toplevel.c:772` | refused | `nothing`, then the same |
| `@optlevel` | 0 / 0 / 1 | not run; with the flag `-O0`, `@simd` no longer changes a sum | `base/experimental.jl:133` | `nothing` | stay |
| `@force_compile` | 0 | not looked at | `base/experimental.jl:243` | refused | `nothing` |

**A hint isn't quite without meaning.** The element type of an empty result is what inference found, so four of the
hints change an answer, and so does a false claim: with a false `:nothrow`, `eltype(map(f, Int[]))` was `Union{}`. As
long as Verne refuses that question there is nothing to do. When inference answers it, these hints are part of its
input.

### Flags for the whole run

| Flag | Beside the annotation |
|---|---|
| `--check-bounds=yes` | overrides `@inbounds`: every `@boundscheck` runs. Verne's answers are those of this flag |
| `--check-bounds=no` | overrides the other way: also a `@boundscheck` that no `@inbounds` stands above was left out |
| `--math-mode=ieee` | overrides `@fastmath`: `add_float_fast` is `add_float`. The rewriting of the text stays, so `isnan` under `@fastmath` is still `false`. `muladd` rounds twice. `@simd` still reordered the sum |
| `--inline=no` | overrides `@inline`; with it `@inbounds` no longer reaches a called function, and `@simd` and `@fastmath` changed nothing in `seen.jl` |

So an annotation *allows* the compiler something, and a flag for the run may take that back or widen it.

## Are the claims in Base true?

rc2's Base makes 198 of them outside `@inbounds`. The table of #3933 had 68 as false. **17 more are false**, so that 85
are, 5 are proved, and 108 are open. [`tests/effects`](../../../tests/effects/README.md) has all of them.

```
bun probes/annotations/run.ts JULIA      # all of it: 5 minutes on 4 cores; the output is in out/
```

- **`fuzz.jl`** calls each of the 184 methods that carry a claim with 393 values: edge numbers, malformed
  characters and strings, pieces of characters, odd types, modules. It interprets, so that no claim hides what a body
  does. 162 methods got through 444,690 calls; 5 crashed or didn't come back; 8 have a signature that no value here
  fits; 9 aren't called, because a wrong pointer or index is undefined. It looks for a throw (`nothrow`), another answer (`consistent`), a changed
  argument (`effect_free`) and a call that doesn't come back (`terminates_*`).
- **`attacks.jl`** has a program for each claim that such calls don't reach.
- **`bounds.jl`** does the same for Base's own `@inbounds`.

The fuzzer finds all 8 methods that #3933 lists as throwing with nothing added, without being told, and two more.

| Setting | Function | What breaks it | What follows on rc2 |
|---|---|---|---|
| `nothrow` | `KeyValue.set(dict, key, val)`, `dict.jl:911` | two keys with one `objectid`, such as `1` and `0x790c60f8cda0750c` | new: the error is lost, and "stored" is reported for a key that isn't there |
| `nothrow` | `in(::Char, s)`, `textwidth(s)` for a piece of a character | `Base.raw_substring("é", 2, 1)` | the error is lost, or passes a `try` (#4079) |
| `effect_free` | `Partr.rand_ptls` | any call | the random state isn't stepped if the number isn't used (internal) |
| `noub` | `ht_keyindex`, `dict.jl:250` | a key whose `isequal` empties the dictionary | reads behind the new, shorter table |
| `noub` | `codeunit(::String, ::Int)` | `@inbounds` with an index outside: the setting would be `:noub_if_noinbounds` | the byte that is there |
| `noub` | `Math.paynehanek` | numbers below 2^-11, which no caller in Base passes | a wrong number |
| `terminates_locally` | `_prepend!`, `array.jl:1526` | `prepend!(v, (x for x in v))` | never ends, with or without the claim |
| `terminates_locally` | `_gcd` | `_gcd(1, 0)`, which `gcd` avoids (#3200) | |
| `terminates_locally` | `<(::AbstractIrrational, ::Rational{BigInt})` | an "irrational" type of the program's own that equals the fraction | never ends |
| `terminates_globally` | `memcpy`, `memmove`, `memset`, `memcmp`, `_growat!`, `hash_bytes` of an array | an integer or array of the program's own, whose conversion or `getindex` never ends | never ends |
| `effect_free`, `terminates_globally` | `Rational{T}(π)` | a `T` of the program's own (#4080) | its effects are dropped |

The last four rows and `ht_keyindex` need a type of the program's own, except `_prepend!` and `_gcd`.

Not a finding: `rem_internal(-0.0, 1e300)` and `power_by_squaring` of a string to the power `typemax(Int)` didn't
come back within 20 seconds, but both would end: one after some 10^18 steps, the other when memory runs out.

**`@inbounds`.** In 33 of 70 programs a `BoundsError` that `--check-bounds=yes` gives is lost as a program normally
runs. None of the 70 writes `@inbounds` itself. In 19 of them a function given to `sum`, `map!`, `sort!`, a broadcast and
others shrinks the array that is being read. In 5 a key's `isequal` empties the dictionary. In 8 there is no function at
all: `w = view(v, 1:1000)`, then `v` is made shorter, then `w[1000]`, which reads or writes outside `v`. The last is
`deleteat!` by a generator, which reports another error. Making an array shorter while something reads it is a mistake of
the program, but Julia's answer to it is memory that isn't the array's. Verne's is the `BoundsError`.

**What it says about verdicts (#3920):** 85 false claims of 198, among code that was written with care, is why a claim
is used only when it is proved. "Nobody has broken it" isn't a verdict: the calls that broke `KeyValue.set` had to be
computed.

One more bug came out of reading `_insert!`, which claims `:noub`: `insert!(v, true, x)` throws after it has made room,
so `v` keeps an element that nobody wrote.

## Scoped semantics

**Recommendation: don't record a region's semantics on `XCode`, for any annotation.** Give the run one choice,
`Semantics.math`, with `ieee` as the only value for now, and leave a freedom, if one is ever used, on the operation
that has it.

**Why no regions**
- **`@fastmath` has no region when the code runs.** The macro replaces names in the text, and what is left is a
  different operation at each place. A function called from there keeps its own (`seen.jl`: the called sum stays
  `0.0`). A region on `XCode` would say less than the code already does.
- **`@simd` marks one loop and allows, it doesn't demand.** Adding in order is one of the allowed answers, and the one
  that Julia gives itself with `-O0`.
- **A region doesn't survive inlining.** Code from inside moves out and the other way. Julia's `@inbounds` shows the
  cost: whether a check runs depends on what was inlined. A mark on an operation moves with it.
- **`@inbounds` is a claim,** so it belongs to #3920's verdicts, and changes no meaning.

**The law of each**
- **`@fastmath`, `ieee`:** a `*_float_fast` gives what the plain operation gives. The run then answers as rc2 with
  `--math-mode=ieee` does. What may differ from rc2 without the flag: the value of a fast operation, and all that is
  computed from it. rc2 leaves that value open, even for a NaN or an infinity.
- **`@simd`:** without its mark a loop does the same iterations in the same order. What may differ from rc2: the last
  digits of a float that the loop adds up or multiplies.
- **A pass that wants to use such a freedom** (reorder a sum, fuse a product) needs an operation whose specification
  allows more than one answer, and a proof that its answer is one of them. That is a statement about an operation and
  is made where that pass is, not here.

**The host.** `Semantics.math` stands beside `platform`: chosen before the run, and no program can read it. It is to
`@fastmath` what `--math-mode` is in Julia, an upper bound for what the text allows. A second value comes with the first
pass that uses it, not before, since a switch that changes nothing has no law.

**#3945's strictness map isn't the same mechanism.** It chooses, for a definition named by module, path or method, what
to do with a claim that isn't proved, and it changes only whether a definition is refused. A region would choose what an
operation computes. They share two rules: the host chooses, and no program sees the choice. So the map is a field of
`Semantics` with its own law, and needs nothing on `XCode` either.

**What is left to build**, each small: the expansion of `@fastmath` with the plain operations; of `@simd` without its
mark; `Base.@pure` as `@assume_effects :foldable`; `@max_methods`, `@compiler_options`, `@force_compile` as hints.

## Not checked

- The 108 open claims are open: fuzzing proves nothing.
- `fuzz.jl` sees a changed argument only if it is an array, a memory or the trie, and no other effect. Claims on an
  expression or a foreign call (`lowercase`'s `ccall`, `array_new_memory`) are reached only through the function
  around them, or not at all.
- `@inbounds` in the standard library, threads, and other processors than x86-64.
- That the plain operation is one of the answers that LLVM allows for each fast one was read in `intrinsics.cpp` for the
  binary operations, not proved.
