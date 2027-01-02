# The small prelude (#2065)

Base's methods given as Julia source, which `verne` runs as Base's before a program's first statement.
These are the methods that must call code a program can change (docs/design/arrays.md §4, rule 2; the
maintainer's answer on #1996, A+C): a host builtin never calls back into the program, so a method that
must, such as the generic `first(itr)` that calls the program's `iterate`, is Julia's own text here.

**What is here.** `base/*.jl`, one file for each of the reference Julia's files it draws on, run in path order.
Every block of text is the reference's (Julia 1.14.0-rc2, commit `ca0c5c992f`), byte for byte, under a
pin that names its lines:

```julia
#@ base/tuple.jl:163-172
function indexed_iterate(I, i)
    ...
```

**Base's submodules (#3152).** `Sys/*.jl` run in `Base.Sys`, after Base's files, as rc1's `Base.jl:149` runs
`osinfo.jl` there (`Core.eval(Sys, :(include("osinfo.jl")))`). Their text starts at `SYS_FROM` in the
prelude's (`prelude_text.rt`); `base_source::run_prelude` runs every top-level statement from there on in
`Base.Sys` (its code `Sys`'s, its sites Base's source's), once Base's submodules are made
(`eval::modules::sys_modules`). Their foreign calls go to the reference platform's binding
(`platform::Reference`, ADR 0010): `const KERNEL = ccall(:jl_get_UNAME, Any, ())::Symbol` is `:Linux`, as
rc1 builds it on the reference platform. No host stand-in answers them.

**Expanded blocks.** Where rc1's text is an `@eval` loop that Verne can't run yet (M12: #1447, #1448), a
block may give its expansion on the reference platform under an `expanded` pin,
`#@ base/osinfo.jl:171-171 expanded`: each line `NAME() = VALUE`, the method rc1's loop defines, its value
computed at build time (`isunix() = true`). `prelude.ts --check` asks the reference Julia that the module's
`NAME()` is `VALUE` and that its method of no arguments is defined at a line in the pin's range, so the value
is the reference's, recorded, not written by hand. Such a block goes away when Verne runs rc1's loop.
`osinfo.jl`'s ten predicates of no arguments are the only ones (#3152's decision comment).

**Blocks without keywords (#4641).** A method of Base that only passes its keywords on,
`(c::ComposedFunction)(x...; kw...) = call_composed(unwrap_composed(c), x, kw)`, goes in under a `positional`
pin: Base's text, but for `; kw...` in the signature, and with `()` where the body passes `kw`; a method given `kw` from there calls without keywords where it is `()`. `prelude.ts --check`
makes that text from Base's own and compares. A call with keywords is refused, so nothing runs that Base would do
otherwise. Such a pin goes away when a method can collect keywords (#2045).

**Whole files (#4424).** `files.jl` holds what goes in of whole files of Base, in the order in which Base loads
them: a line `#@@ 001_essentials.jl` opens each piece, and nothing else tells them apart. A piece ends
before the block that would bring it over 5,000 bytes (`tools/typescript/src/base_files.ts`, whose `FILES` names
them). The tool gives each top-level statement to Verne after the small prelude and the statements before it. What
runs goes in, its text unchanged; what Verne refuses is left out, that statement alone, and `--list FILE` writes its
reason. Don't edit `files.jl`, and don't merge it by hand: change `FILES` or what Verne takes, then run
`bun tools/typescript/src/renew.ts --grow`, which writes it again and then everything that is made from it.

**Blocks that a loop makes (#4424).** Verne has no `@eval` yet. So a definition that one of Base's `@eval`
statements makes stands under a pin `#@ base/FILE.jl:A-B made L` (`made L in Math` for one of `Base.Math`): A to B are
the statement's lines, L the line where Julia puts the method. The text is what the reference makes of the
statement (`tools/julia/base_loops.jl`), and `--check` asks the reference again.

**Equal blocks (#4424).** The machine holds some of what Base's lines define as a value of its own. Running those
lines would make a second one that isn't the first: `struct Colon` and `const (:) = Colon()` gave a `Colon()` that
wasn't the program's `:`. Such lines stand under an `equal` pin, `#@ base/essentials.jl:1169-1172 equal`, as equations:
`const Colon = typeof(:)` and `Colon() = (:)`. `--check` asks the reference Julia that the two sides of each are `===` in
Base. `EQUAL` in `base_files.ts` lists them.

**Checks.**
- `bun tools/typescript/src/prelude.ts --check` compares each block with the reference Julia's own
  `share/julia/base/`. It also checks that parsing each file gives the same statements and byte
  positions as parsing the joined source. Static presubmit runs it where Julia is installed.
- `bun tools/typescript/src/prelude.ts` writes `../src/prelude_text.rt`, a constant for each file and
  its offset in `prelude()`, their concatenation. It writes the spec in `../specs/PreludeText.antt`
  and the proof in `../proofs/PreludeText.antt`. The table in `cli/src/prelude_pins.rt` records each
  pin's file by index (`file_name` gives the rc1 file).
  The proof that a file parses costs more than twice as much for twice the bytes, so the generator refuses a
  file of more than 5,000 bytes (#4608). Only a file of a single block may be longer, up to the 10,000 bytes that a
  constant may have if a spec names it (#2988). Split a longer file into
  pieces (`boot_2.jl` beside `boot.jl`) whose pins name the same rc1 file. All of one file's pins must name one
  rc1 file; `renew.ts --check` fails while it is stale.

**How it runs.** `lower::base_source::base_process` (#2748) parses the files one by one, with positions
relative to the joined source. It assembles the statements and runs them with `lower::base_source::run_prelude`
(Base's files first, then `Sys/`'s). A definition of Base's function is renamed `Base.f` and run
in Base so its globals and bindings are Base's. Base is sealed afterward (lower's README, "Base's own
source"). It is program code that eval runs: no
axiom and no trusted table, and the pin is about fidelity to rc1, not soundness. Its statements may add
methods to functions Base already binds, and bind Base's own helpers (`_findfirst_rec`), which Main sees
only where Base exports the name. Every block must run: `base_process` keeps whatever process the run
leaves, so a statement Verne refuses or that throws would silently lose every block after it. lower's test
`the_prelude_runs_to_its_end` fails instead, naming what stopped it (#2832).

**Where its methods are defined.** A `MethodError` lists a method of the prelude at rc1's own file and line,
`@ Base some.jl:67`, by the pin of its block (#2911, `cli::places`). A block added here has that at once.

**When it is reached.** The host's builtins answer first. A builtin of Base's whose inner call meets a
method of the program's (`first` of a program's iterator calls the program's `iterate`) refuses with
R1507, and eval then runs the method dispatch finds for Base's function on those arguments
(`deferred`): the prelude's rc1 method, when it has one. A call the host can answer never reaches it.
A stand-in builtin also refuses with R1507 where rc1's method for its arguments is one the prelude gives
(`builtins::prelude_call`: `findfirst`/`findlast(f, ::Tuple)`, `reverse(::Tuple)`). Any other refusal of a
builtin is deferred in the same way (`eval_ir::defers`, #4424), and stands where dispatch finds no method of
the prelude's that runs. For an export with missing methods the generated table in
`eval/src/prelude_methods.rt` keeps calls that may need them refused (#3031).
Regenerate that table with the prelude after changing its pins.

**Adding a method.** Copy rc1's lines with their pin into the file named after rc1's, rerun the generator,
and add a conformance program that reaches it. The Float64 specialization
below also checks its kernel inputs against their pins (#1541).

| Block | rc1 | Reached by |
|---|---|---|
| `getproperty(x::Module, f::Symbol)`, `getproperty(x::Type, f::Symbol)`, `getproperty(x::Tuple, f::Int)`, `getproperty(x, f::Symbol)` | `base/Base_compiler.jl:52-53`, `:56`, `:59` | every `a.x` and `getproperty(a, k)`: no builtin since #2748 (decision B), so a call by name is Base's binding (`eval_ir::s_base`); the tree evaluators, with no method bodies, refuse it (R2500). The methods call the primitives `getfield`, which reads a field by its name (`reflect::getfield_p`), and `getglobal`, a module's global (`modules::getglobal_m`). Conformance `run/base_getproperty.jl` |
| `struct IncludeInto <: Function` | `base/Base_compiler.jl:32-35` | each module's `include`: `new` of it, given the module, bound as a constant of Main once Base's source has run and of every `module` but a `baremodule` (`eval::modules::standard_imports`, as 1.14's `jl_add_standard_imports`, #2355). It prints `Main.include` (`builtins::into_name`, rc1's `show(io, ::IncludeInto)`), but Base's and Core's as the struct, `Base.IncludeInto(Base)`, since neither module's `include` is it; `new` of a `baremodule`'s is refused (R1520, #3116); a call through it is refused (R5), and a top-level `include(path)` is the session's. Conformance `run/main_include.jl` |
| `first(itr)` | `base/abstractarray.jl:474-478` | `first` of a program's iterator: conformance `run/base_method_first.jl`, `run/base_method_first_more.jl` (the builtin defers, R1507) |
| `indexed_iterate(I, i)`, `indexed_iterate(I, i, state)` | `base/tuple.jl:163-172` | destructuring a program's iterator, and `Base.indexed_iterate` called on one: conformance `run/base_method_destructure.jl`, `run/base_method_destructure_more.jl` (the builtin's `iterate` meets the program's method and defers, R1507) |
| `findfirst(f::Function, t::Tuple)`, `findlast(f::Function, t::Tuple)`, with Base's helpers `_findfirst_rec`, `_findfirst_loop`, `_findlast_rec`, `_findlast_loop` | `base/tuple.jl:527-547` | `findfirst`/`findlast` of a predicate over a tuple: the builtin, a stand-in for strings' methods, defers (R1507, `builtins::prelude_call`). Conformance `run/base_find_tuple.jl`. A tuple of 32 or more needs `eachindex`, refused (R2500) |
| `revargs`, `reverse(t::Tuple)` | `base/tuple.jl:673-676` | `reverse` of a tuple: the builtin defers (R1507). Conformance `run/base_find_tuple.jl` |
| `Bottom` | `base/essentials.jl:7` | `import Base: Bottom` (test/subtype.jl's 320 programs, R4112 before) and `Base.Bottom`, `Union{}`. Conformance `run/base_bottom.jl`. rc1's `Callable` beside it (`:5`) waits on #1006: Verne prints `Union{Function, Type}` as `Union{Core.AnyType, Function}` |
| Base's C type aliases: `Cuchar`, `Cshort`, `Cushort`, `Cint`, `Cuint`, `Cptrdiff_t`, `Csize_t`, `Cssize_t`, `Cintmax_t`, `Cuintmax_t`, `Clonglong`, `Culonglong`, `Cfloat`, `Cdouble`; `Cchar`; `Clong`, `Culong`, `Cwchar_t`; Core's `Cvoid` | `base/ctypes.jl:11`, `:19`, …, `:115` (each `const`; the docstrings between left out); `base/c.jl:67-71`, `:104-112`; `base/boot.jl:608` | Base's and programs' `ccall`s spell their types so (`Clong` in `sysinfo.jl:173`, `:176`; #2479). `c.jl`'s `if`s ask the reference binding (Base's source runs through `platform::Reference`, as `Sys`'s does): `Cchar` by `jl_is_char_signed` (`Int8`), `Clong` by `jl_get_UNAME` (not `:NT`, so `Int`). Every `ccall` with an argument calls `cconvert` and `unsafe_convert` (the row below). Conformance `run/foreign_c_types.jl`, `run/foreign_pagesize.jl`, `run/foreign_clk_tck.jl`, `unsupported/foreign_call_bits.jl` |
| `argtail`, `tail(x::Tuple)`, `tail(::Tuple{})` | `base/essentials.jl:523`, `:541-542` | Base's own helper, which `_findfirst_rec` calls, and `Base.tail` |
| `ifelse(condition::Bool, x, y)` | `base/essentials.jl:894` | Base's own function (#4424), which calls the builtin `Core.ifelse`: two functions, as `Core.ifelse === ifelse` is `false`. Conformance `run/ifelse_two_functions.jl` |
| `cconvert` (its `function` line, `cconvert(::Type{T}, x) where {T}`, `cconvert(::Type{Union{}}, x...)`), `unsafe_convert(::Type{T}, x::T) where {T}` | `base/essentials.jl:737-740`, `:742` | What rc2's lowering of every `ccall` with an argument calls on each argument (#2479). A bits argument passes them to the binding: rc2's unheld `cconvert(::Type{<:Ptr}, x)` doesn't take `Int32`, since a `Type{X}` position is looked up by `X`'s names (#3455). Needed #3398: a call with a type among its arguments, or a type called, gave up (R1580) beside these open `::Type{T}` signatures. Not here: `cconvert(::Type{<:Ptr}, x)` (`:741`) and the `Ptr` methods (`:743-746`), since with them dispatch can't decide a call of either (R1580), as `base/pointer.jl:13` says (a `Ptr` value and its type are Core's since #3380). Conformance `unsupported/foreign_call_bits.jl` (refused by the binding at `jl_gc_enable`, #2483) |
| `Exception`, `ErrorException(msg)`, `DivideError()`, `DomainError(val, msg)`, `OverflowError(msg)`, `ArgumentError(msg)` (types, with their inner constructors) | `base/boot.jl:464-468`, `:477-479`, `:513-518`, `:539-542`, `:544-547` | Core's exception types as values (#2732): conformance `run/exception_values.jl`. `throw` of Base's own `ErrorException` or `ArgumentError` is base's exception, reported by its own `showerror` (`reflect::throw_p`; conformance `reports/throw_error_exception.jl`, `throw_argument_error.jl`); a program's own type of that name is thrown as it is (`throw_own_error_exception.jl`). `error(msg...)` is the row below |
| `>:` | `base/boot.jl:1314` | Julia's binary supertype method (#2521), loaded in Base here. It calls `<:` with the arguments reversed. See `run/supertype_operator.jl`. |
| `abstract type AbstractLock end` | `base/condition.jl:18` | `Base.AbstractLock`, and a program's lock declared under it (`import Base: AbstractLock`), the first of rc2's lock types (#2720). Base makes it public without exporting it, so it prints `Base.AbstractLock`, and Main doesn't see it bare (R2518, #3302). Conformance `run/base_abstract_lock.jl`. The rest of rc2's `lock.jl` waits: `struct Lockable{T, L <: AbstractLock}` is a parametric struct outside `Main` (R1596, #1236), and `OncePerProcess` also needs `@atomic` fields (#3307) and `ReentrantLock` (#3023). `lock`, `unlock` and `trylock` stay unbound until the prelude can hold all of rc2's methods for them |
| `error(s::Vararg{Any,N}) where {N}` | `base/error.jl:47-57` | every `error(…)` (#2978): an export Verne didn't hold (R2500), now Base's own binding, rc1's only method. Its signature lowers as `s::Any...`: lowering drops a `Vararg`'s count that nothing else names (`ds.va_strip`), since `Tuple{…, Vararg{T,N}} where N` is `Tuple{…, Vararg{T}}`. It throws Base's `ErrorException` of `Main.Base.string(s...)`. Conformance `reports/error_call.jl`, `error_message_parts.jl`, `error_no_message.jl`; a `catch` waits for the try line (#1637) |
| `!=(x, y)`, `const ≠ = !=`, `>(x, y)`, `>=(x, y)`, `const ≥ = >=`, and the curried `!=(x)`, `>=(x)`, `>(x)` | `base/operators.jl:323`, `:325`, `:428`, `:484`, `:486`, `:1268`, `:1281`, `:1307` | every `a != b`, `a > b`, `a >= b`, `≠`, `≥`: the first stand-ins retired (#2730, #2748 decision B), their builtin rows gone, so these are Base's own bindings, which Main sees. They call `!`, `==`, `<` and `<=`, which are still builtins. The curried methods call `Fix2`, which Verne doesn't hold: refused (R2500), as before. The tree evaluators (`e.run`, `reval`) run no method bodies, so there these names refuse (R2500). Conformance `run/base_derived_cmp.jl` |
| `<(x, y)`, `<=(x, y)` | `base/operators.jl:402`, `:452` | a comparison on the program's own values (#2082): Base's generic chain, `<` is `isless`, `<=` is `(x < y) \| (x == y)`, and `>`, `>=` (the row above) call them, so a comparison reaches the methods the program gives `<` or `isless` (`run/base_methods_chain.jl`). `<` and `<=` are still builtins, so these run only where rc1 picks them, every argument of the program's types under `Any` (`EvalIr`'s `prelude_fits`); for others (`R <: Real`, tuples) the builtin answers or refuses, and a deferral to them stands refused |
| `==(x, y)`, `isequal(x, y)` | `base/Base_compiler.jl:321`, `base/operators.jl:181` | `==` and `isequal` on the program's own values (#2992): rc1's generic `x === y` and `(x == y)::Bool`, so `isequal` and `!=` reach a method the program gives `==`. Both are still builtins, so these run only where `prelude_fits` (every argument of the program's types under `Any`); a tuple or named tuple that holds a value of a program's type under `Any` is refused (R1517, `eq_inside`); one that holds a value of a type under one of Base's (`R <: Real`) goes to Base's tuple methods, which compare the elements by `==` again, and a missing method counts only if its signature could take the arguments (#4638): `_eq` of two `Any32` only for 32 elements and more, and there only where the program gives `==` a method. Conformance `run/base_eq_methods.jl`, `run/own_values_in_tuples.jl`, `unsupported/base_eq_inside.jl`, `unsupported/long_tuple_own_equal.jl` |
| `ComposedFunction` with its constructors and its call, `unwrap_composed`, `call_composed`, `Constructor`, `maybeconstructor`, `∘`, `!(f::Function)`, `!(f::ComposedFunction{typeof(!)})` | `base/operators.jl:1070`, `:1103-1123`, `:1167-1168` | `!f`, `f ∘ g` and `∘(f, g, h...)` of any callable values (#4641), the first of Base's own structs with parameters. `:1110`, `:1114` and `:1117` are `positional`: a call with keywords is refused, as a method can't collect them yet (#2045). A composed function's own text (`show_composed`, `:1125-1143`) is `named_tuples.rt`'s |
| `struct Missing end`, `const missing = Missing()`, `ismissing(x) = x === missing` | `base/essentials.jl:1531`, `:1540`, `:1549` | `missing` and its type (#3194), Base's exports, so Main sees them. `print` writes it as `missing` (eval's `print_value`, by its type's name, as rc1's `show(io::IO, x::Missing)` at `base/missing.jl:5` writes it; that line isn't here, since a `show` binding of Base's would need all of rc1's methods); `new` of a program's own type named `Missing` is refused (R1519). Its methods of `+`, `-`, `!` and the rest, which `missing.jl` makes by `@eval` loops, are in `files` (#4424). Conformance `run/base_missing.jl`, `unsupported/base_missing_own.jl`, `run/base_missing_ops.jl` |
| `==`, `isequal`, `<` and `isless` of `Missing` (three-valued `==`), but the `WeakRef` ambiguity fixes | `base/missing.jl:74-76`, `:80-88` | `missing == 1` and the rest (#3194): with a value of a type Base's source declared among the arguments, the method dispatch finds among the prelude's is rc1's (`prelude_fits`, `meets_base`), so `1 == missing` reaches `==(::Any, ::Missing)`; `<=`, `>`, `>=` and `!=` are rc1's generic ones over these. A tuple holding `missing` compared by `==` goes to Base's methods too (`bases_in`, #4424, #4638). Conformance `run/base_missing_compare.jl`, `run/base_missing_inside.jl` |
| `coalesce()`, `coalesce(x::Missing, y...)`, `coalesce(x::Any, y...)` | `base/missing.jl:420-422` | every `coalesce` (#3194), Base's export, all of rc1's methods. Conformance `run/base_missing_compare.jl` |
| `isnothing(x)` | `base/some.jl:67` | an export Verne didn't hold (R2500), now Base's own binding, which Main sees: rc1's only method |
| `module Checked`'s body: `checked_add`, `checked_sub`, `checked_mul` (with their promotion and multi-argument methods), `checked_neg`, `checked_abs`, `checked_div`, `checked_rem`, `checked_fld`, `checked_mod`, `checked_cld`, `checked_pow`, `checked_length`, `add_with_overflow`, `sub_with_overflow`, `mul_with_overflow`, the helpers `SignedInt`, `UnsignedInt`, `throw_overflowerr_negation`, `throw_overflowerr_binaryop`, `checked_power_by_squaring` | `base/checked.jl:26-33`, `:37`, `:39-40`, `:75-79`, `:92-101`, `:108-114`, `:123-149`, `:156-159`, `:168-173`, `:180-183`, `:200-215`, `:218-222`, `:232-252`, `:261`, `:270`, `:279`, `:288`, `:297`, `:306-310`, `:318` | `Base.checked_add` and kin, and `import Base: checked_add` (#2354), on the overflow-checking intrinsics `Core.Intrinsics.checked_sadd_int` and kin, eval's primitives (#2065). Conformance `run/base_checked.jl`. Bound in Base itself, not in a module `Base.Checked` (Verne holds no module of Base's): `Base.Checked` is refused. Left out: the `module`, `export` and `import` lines; `brokenSignedIntMul` and its `if` (`:54-61`), and the two `if` blocks that are false on a 64-bit machine (`:185-198`); of the two `if Int128 <: …` blocks, true there, their methods alone. Still refused where they need what Verne lacks: an overflow's `OverflowError` (`LazyString`), `checked_abs` of a signed integer (`ifelse`), `Int128`/`UInt128` products (`*%`), `checked_pow` (keywords), and a call that dispatch must choose between `checked_add(x::T, y::T) where T<:Integer` and `checked_add(x::Integer, y::Integer)` |
| `checked_abs` … `mul_with_overflow` and `checked_pow` of a `BigInt` | `base/gmp.jl:854-866`, `:869-871` | rc1's methods for `BigInt`, so that a `BigInt` never meets `checked.jl`'s generic fallbacks, which would answer otherwise |
| `struct IOError <: Exception` (its message, a `String`, and its `code::Int32`; Base doesn't export it) | `base/libuv.jl:86-90` | `Base.IOError(msg, code)` (#2416), the exception a failed write raises. `throw` of Base's instance is base's `Exception::IOError` (`reflect::base_exception`), a catch sees Base's instance again (`reflect::io_instance`), and the cli writes it uncaught as rc2's `showerror` does (`base/libuv.jl:92-98`: `IOError: ` and the message, and for `UV_ENOENT` with a `~` in the message the hint about shells). Conformance `run/base_ioerror.jl`, `reports/ioerror_uncaught.jl`, `ioerror_tilde_hint.jl`, `ioerror_tilde_other_code.jl` |
| `Base.Sys`: `const ARCH` (`base/sysinfo.jl:92`, by the reference binding's `jl_get_ARCH`); `const WORD_SIZE = Core.sizeof(Int) * 8` (`base/sysinfo.jl:107`, eval's `Core.sizeof`: 64); `export KERNEL, …`, `const KERNEL`, `isunix(os::Symbol)`, `islinux`, `isbsd`, `isfreebsd`, `isopenbsd`, `isnetbsd`, `isdragonfly`, `iswindows`, `isapple`, `isjsvm` of a `Symbol`; and each predicate of no arguments, expanded | `base/osinfo.jl:4-15`, `:22`, `:29-43`, `:51`, `:64`, `:78`, `:92`, `:106`, `:120`, `:128`, `:136`, `:147`; `:171` expanded | `Sys.iswindows()`, `Sys.isapple()`, `Sys.KERNEL`, … (#3152): the jll packages' first statements, R4119 before. `KERNEL` by the reference binding's `jl_get_UNAME`. A call of one no method applies to is refused (R1583): rc1's has BinaryPlatforms' methods too. `detectwsl` (it reads files) isn't here. Conformance `run/base_sys_predicates.jl`, `unsupported/base_sys_no_method.jl`; `WORD_SIZE` in `run/core_sizeof.jl` |

## Float64 sine and cosine (#4031)

`base/trig.jl` pins the public methods and coefficients of v1.14.0-rc2,
ca0c5c992f. `trig_kernels.jl` pins the four kernel bodies and the
two-constant reducer. Only the public methods bind names. For these two
methods `prelude_trig.ts` specializes the Float64 branches by hand, folds
the tiny cutoffs and inlines the pinned kernel expressions. It expands
each Horner call from the last coefficient using the map below (#1541).
The other numeric methods stay unheld. Replace this step when Math and
generated tuple evalpoly run. The pins check the input text. The sweep
checks the resulting arithmetic on samples.

Below Float64(pi)/4 the scalar kernels run. High words 0x3fe921fc through
0x3ff921fa of the magnitude take the two-constant reduction with n = ±1.
Outside these intervals NaNs pass through and the remaining calls reach
the missing Math binding. This excludes equality at the first cutoff.

Run from the root with a fresh directory D and the reference Julia.
```sh
p=crates/verne/lower/prelude
bun tools/typescript/src/prelude_trig.ts < "$p/base/trig.jl" > "$D/impl.jl"
tools/shell/probe.sh --mem 1G tools/shell/julia_probe.sh --threads=1 "$p/sweep.jl" "$D/impl.jl"
```

The map gives mismatch counts after changing one fused Horner step to two
roundings in a million samples of its range on x86-64 with FMA at -O1.
Zero means either in this sample. Sites run in emitted order. Each label
names the addend from special/trig.jl.

| Call | Line | Fused sites and mismatches |
|---|---|---|
| sine | 78 | DS3 0, DS5 0, DS2 1 |
| sine after reduction | 137 | DC2 0, DC5 0, DC1 39, DC4 0 |
| cosine | 145 | DC2 0, DC5 0, DC1 39, DC4 0 |
| cosine after reduction | 71 | DS3 1, DS5 0, DS2 4 |

At special/rem_pio2.jl:52–54 each multiplier is ±1. The products are exact,
so all three sites use subtraction and either rounding gives the same bits.
