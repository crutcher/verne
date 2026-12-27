# The small prelude (#2065)

Base's methods given as Julia source, which `verne` runs as Base's before a program's first statement.
These are the methods that must call code a program can change (docs/design/arrays.md §4, rule 2; the
maintainer's answer on #1996, A+C): a host builtin never calls back into the program, so a method that
must, such as the generic `first(itr)` that calls the program's `iterate`, is Julia's own text here.

**What is here.** `base/*.jl`, one file for each of rc1's files it draws on, run in path order. Every block
of text is rc1's (Julia 1.14.0-rc1, commit `31c5bbd047`), byte for byte, under a pin that names its lines:

```julia
#@ base/tuple.jl:163-172
function indexed_iterate(I, i)
    ...
```

**Checks.**
- `bun tools/typescript/src/prelude.ts --check` compares each block with the reference Julia's own
  `share/julia/base/` (a static presubmit step, where the reference Julia is installed).
- `bun tools/typescript/src/prelude.ts` writes `../src/prelude_text.rt`, the blocks' code as one constant (pins, and
  comments outside a block, left out: a constant that a spec names holds at most 10,000 bytes; it is 8,283 now);
  `generated.ts --check` fails while it is stale.

**How it runs.** `lower::base_source::base_process` (#2748; the command line's `cli::base_process` is it) parses the text and runs it with `lower::base_source::run_base`: each
statement expanded as Base's, a definition of Base's function renamed `Base.f`, run in Base so its code's
globals are Base's and a name it binds is Base's own, Base sealed after it (lower's README, "Base's own
source"). It is program code that eval runs: no
axiom and no trusted table, and the pin is about fidelity to rc1, not soundness. Its statements may add
methods to functions Base already binds, and bind Base's own helpers (`_findfirst_rec`), which Main sees
only where Base exports the name. Every block must run: `base_process` keeps whatever process the run
leaves, so a statement Verne refuses or that throws would silently lose every block after it. lower's test
`the_prelude_runs_to_its_end` fails instead, naming what stopped it (#2832).

**When it is reached.** The host's builtins answer first. A builtin of Base's whose inner call meets a
method of the program's (`first` of a program's iterator calls the program's `iterate`) refuses with
R1507, and eval then runs the method dispatch finds for Base's function on those arguments
(`deferred`): the prelude's rc1 method, when it has one. A call the host can answer never reaches it.
A stand-in builtin also refuses with R1507 where rc1's method for its arguments is one the prelude gives
(`builtins::prelude_call`: `findfirst`/`findlast(f, ::Tuple)`, `reverse(::Tuple)`); any other refusal
stands. A name Base's source binds that Base exports (`isnothing`) is seen from Main, so the prelude binds
such a name only with every one of rc1's methods for it: a missing method would be a `MethodError` where
rc1 answers.

**Adding a method.** Copy rc1's lines with their pin into the file named after rc1's, rerun the generator,
and add a conformance program that reaches it. A block that can't be rc1's text verbatim doesn't go here
until Verne runs that text.

| Block | rc1 | Reached by |
|---|---|---|
| `getproperty(x::Module, f::Symbol)`, `getproperty(x::Type, f::Symbol)`, `getproperty(x::Tuple, f::Int)`, `getproperty(x, f::Symbol)` | `base/Base_compiler.jl:52-53`, `:56`, `:59` | every `a.x` and `getproperty(a, k)`: the builtin, a stand-in that still answers runs with no prelude, defers once Base's source is loaded (R1507, `reflect::defers_getproperty`, #2731). The methods call the primitive `getfield`, which reads a field by its name (`reflect::getfield_p`). A module's call is still the builtin's module path. Conformance `run/base_getproperty.jl`. Removing the row waits on #2748 |
| `first(itr)` | `base/abstractarray.jl:474-478` | `first` of a program's iterator: conformance `run/base_method_first.jl`, `run/base_method_first_more.jl` (the builtin defers, R1507) |
| `indexed_iterate(I, i)`, `indexed_iterate(I, i, state)` | `base/tuple.jl:163-172` | destructuring a program's iterator, and `Base.indexed_iterate` called on one: conformance `run/base_method_destructure.jl`, `run/base_method_destructure_more.jl` (the builtin's `iterate` meets the program's method and defers, R1507) |
| `findfirst(f::Function, t::Tuple)`, `findlast(f::Function, t::Tuple)`, with Base's helpers `_findfirst_rec`, `_findfirst_loop`, `_findlast_rec`, `_findlast_loop` | `base/tuple.jl:527-547` | `findfirst`/`findlast` of a predicate over a tuple: the builtin, a stand-in for strings' methods, defers (R1507, `builtins::prelude_call`). Conformance `run/base_find_tuple.jl`. A tuple of 32 or more needs `eachindex`, refused (R2500) |
| `revargs`, `reverse(t::Tuple)` | `base/tuple.jl:673-676` | `reverse` of a tuple: the builtin defers (R1507). Conformance `run/base_find_tuple.jl` |
| `Bottom` | `base/essentials.jl:7` | `import Base: Bottom` (test/subtype.jl's 320 programs, R4112 before) and `Base.Bottom`, `Union{}`. Conformance `run/base_bottom.jl`. rc1's `Callable` beside it (`:5`) waits on #1006: Verne prints `Union{Function, Type}` as `Union{Core.AnyType, Function}` |
| `argtail`, `tail(x::Tuple)`, `tail(::Tuple{})` | `base/essentials.jl:523`, `:541-542` | Base's own helper, which `_findfirst_rec` calls, and `Base.tail` |
| `Exception`, `ErrorException(msg)`, `ArgumentError(msg)` (types, with their inner constructors) | `base/boot.jl:464-468`, `:544-547` | Core's exception types as values (#2732): conformance `run/exception_values.jl`. `throw` of Base's own `ErrorException` or `ArgumentError` is base's exception, reported by its own `showerror` (`reflect::throw_p`; conformance `reports/throw_error_exception.jl`, `throw_argument_error.jl`); a program's own type of that name is thrown as it is (`throw_own_error_exception.jl`). `error(msg...)` (`base/error.jl:47-57`) can't come yet: its `Vararg{Any,N} where {N}` signature is refused, and a refused prelude statement fails `the_prelude_runs_to_its_end` (#2832) |
| `isnothing(x)` | `base/some.jl:67` | an export Verne didn't hold (R2500), now Base's own binding, which Main sees: rc1's only method |
| `module Checked`'s body: `checked_add`, `checked_sub`, `checked_mul` (with their promotion and multi-argument methods), `checked_neg`, `checked_abs`, `checked_div`, `checked_rem`, `checked_fld`, `checked_mod`, `checked_cld`, `checked_pow`, `checked_length`, `add_with_overflow`, `sub_with_overflow`, `mul_with_overflow`, the helpers `SignedInt`, `UnsignedInt`, `throw_overflowerr_negation`, `throw_overflowerr_binaryop`, `checked_power_by_squaring` | `base/checked.jl:26-33`, `:37`, `:39-40`, `:75-79`, `:92-101`, `:108-114`, `:123-149`, `:156-159`, `:168-173`, `:180-183`, `:200-215`, `:218-222`, `:232-252`, `:261`, `:270`, `:279`, `:288`, `:297`, `:306-310`, `:318` | `Base.checked_add` and kin, and `import Base: checked_add` (#2354), on the overflow-checking intrinsics `Core.Intrinsics.checked_sadd_int` and kin, eval's primitives (#2065). Conformance `run/base_checked.jl`. Bound in Base itself, not in a module `Base.Checked` (Verne holds no module of Base's): `Base.Checked` is refused. Left out: the `module`, `export` and `import` lines; `brokenSignedIntMul` and its `if` (`:54-61`), and the two `if` blocks that are false on a 64-bit machine (`:185-198`); of the two `if Int128 <: …` blocks, true there, their methods alone. Still refused where they need what Verne lacks: an overflow's `OverflowError` (`LazyString`), `checked_abs` of a signed integer (`ifelse`), `Int128`/`UInt128` products (`*%`), `checked_pow` (keywords), and a call that dispatch must choose between `checked_add(x::T, y::T) where T<:Integer` and `checked_add(x::Integer, y::Integer)` |
| `checked_abs` … `mul_with_overflow` and `checked_pow` of a `BigInt` | `base/gmp.jl:854-866`, `:869-871` | rc1's methods for `BigInt`, so that a `BigInt` never meets `checked.jl`'s generic fallbacks, which would answer otherwise |
