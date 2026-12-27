# Verne's own front end before Julia's `Base`

**The question.** Verne has a parser and a lowerer of its own, both proved. The [kernel](../kernel) runs Julia's own `Base`, as Julia lowered it. If a program goes through
*our* front end and then runs on *Julia's* `Base`, how often does it print what Julia prints?

**The answer.** Of the 1,008 examples in `Base`'s documentation, our front end refuses 541 and takes 467. Of those 467, 380 print what Julia prints, 44 differ, and 43 stop
because the kernel lacks something. 41 of the 44 have one cause, known before: a keyword call loses the keywords' names.

**But the examples are kind to us.** 542 small programs written to break the claim found seven more causes, five of them with a wrong answer and no error. So two things stand
between our code and Julia's: coverage first, and then ten mistakes in `lower` and in how Verne defines types. Nothing here is proved: the kernel isn't, and neither is the translation.

## The counts

Julia 1.14.0-rc1 is the reference; both sides ran. *Refused*: our `lower` says that it doesn't support a statement. *Stops in the kernel*: the kernel lacks something
that `Base` asked for, whoever lowered the program.

| | Programs | Refused by ours | Agree with rc1 | Differ | Stop in the kernel |
|---|---:|---:|---:|---:|---:|
| Test programs, our front end | 233 | 32 | 201 | 0 | 0 |
| The same, Julia's lowerer | 233 | | 231 | 1 | 1 |
| Documentation examples, our front end | 1,008 | 541 | 380 | 44 | 43 |
| The same, Julia's lowerer | 1,008 | | 926 | 2 | 80 (4 of them out of time) |

- **The documentation is the measurement.** The test programs were chosen from what Verne's own evaluator runs, so our front end takes them almost by construction.
- The first refusal ends an example, so what comes after it is never tried. A second count ("mixed") gives each refused statement to Julia's lowerer and keeps ours for the
  rest: of the 1,008, 836 agree, 14 differ, and 158 don't finish (72 stop in the kernel, 81 made a keyword call and were still printing its error after 60 seconds, 5 are slow for
  another reason). In the 850 that finished, ours lowered 1,761 statements and refused 903.
- The kernel, the image and the programs, by the first 16 digits of their SHA-256: `47f5ff069775cfff`, `a0c86e0d56d6e845`; test programs `0748b5c89923c2f6`,
  examples `bf729c01f2468123`. With the expected answer of one program altered, each script, run on that
  program, reported it as different.

## What it refuses

By the first refusal of each of the 541 examples, and by all 1,012 refused statements of the mixed count. The fourth column takes the features from the top down: how many of the
541 examples with a refusal would have none left. The reason is found by a search for the smallest part without which the rest is accepted, since `lower` itself gives none; I
sorted the reasons into features by their shape. The attack found a few that name the wrong part (a captured variable's function, a whole `for`), so rows can be off by a few.

| Feature | First refusals | Refused statements | Free after it, of 541 | Issue in crutcher/verne |
|---|---:|---:|---:|---|
| array literals `[1, 2]`, `[1 2; 3 4]` | 256 | 443 | 228 | #1996 |
| macro calls | 62 | 144 | 291 | #1448, #2077 |
| a name in a module, `Base.f(x)` | 62 | 163 | 353 | #2081 |
| a parametric type, `Vector{Int}(…)` or in a signature | 35 | 50 | 384 | #2088, #2089 |
| comprehensions and generators | 12 | 23 | 401 | #2071 |
| a method of another module's function, `Base.f(x) = …` | 14 | 23 | 418 | #2082 |
| `do` blocks | 11 | 19 | 433 | #1660 |
| `module`, `using`, `import` | 21 | 24 | 449 | #1998 |
| indexed assignment `a[i] = x`, typed literals `T[…]` | 5 | 15 | 461 | #2090, #1996 |
| broadcast calls `f.(x)` | 8 | 15 | 471 | #2093 |
| named tuples | 7 | 19 | 480 | #2044 |
| adjoint `x'` | 8 | 9 | 489 |  |
| everything else (`const`, `Float32` literals, `try`, `where`, quoted code, …) | 40 | 65 | 541 |  |

**Array literals alone free 228 of the 541, and the first four features 384.** That is another order than the one for `Base`'s own source (`docs/design/base-inventory.md`).

## Why programs differ

Found by the counts:

| Cause | Smallest program | rc1 | Ours | Known as |
|---|---|---|---|---|
| A keyword call has the values and not the names: `Core.kwcall((1,), round, 1.55)` | `println(round(1.55, digits = 1))` | `1.6` | `MethodError: no method matching kwcall(::Tuple{Int64}, …)` | crutcher/verne#2046, as work to come |
| `x .+ y`, `.!x` and `x .+= y` call a global named `.+`, which doesn't exist; Julia writes `Base.materialize(Base.broadcasted(+, x, y))` | `println(1 .+ 2)` | `3` | ``UndefVarError: `.+` not defined in `Main` `` | crutcher/verne#2093 says "`x .+ 1` alone lowers". It lowers to this |
| An error that lowering finds comes without the place and the source | `i = 0; for outer i = 1:3; end` | the message, `@ REPL:2`, the lines | the message | not filed |
| `@inbounds` is dropped (mixed count only) | `@inbounds` around a call that would throw | the call's value | `BoundsError` | on purpose, in `lower`'s README; Julia promises nothing for such a program |

Found by the attack, and each run again by me on rc1, on the kernel with Julia's lowerer (which agrees with rc1 every time), on the kernel with ours, and in `verne` itself:

| Cause | Smallest program | rc1 | Ours | `verne` | Known as |
|---|---|---|---|---|---|
| **A chain of comparisons calls `Base`'s operator, not the program's** | `<(a, b) = false; println(1 < 2 < 3)` | `false` | **`true`** | **`true`** | crutcher/verne#2265 |
| **Reading `_`** isn't an error | `f(_) = _; println(f(3))` | a syntax error | **`3`** | **`3`** | crutcher/verne#2266 |
| **A local function with two methods** gets a type for each | `f() = (g(x) = 1; a = g(0); g(x) = 2; (a, g(0))); println(f())` | `(2, 2)` | **`(1, 2)`** | **`(1, 2)`** | crutcher/verne#1732 |
| **A local with an argument's name** is accepted | `f(x) = (local x = 1; x); println(f(3))` | a syntax error | **`1`** | **`1`** | crutcher/verne#1054 |
| The constructor of a redefined struct builds the new type | `struct P; x; end; Old = P; struct P; x; y; end; println(Old(1))` | `@world(P, …)(1)` | **`P(1, #undef)`** | refused | crutcher/verne#1051 |
| A type can't be named in its own definition | `struct L; n::Union{L, Nothing}; end` | works | `UndefVarError` | `UndefVarError` | crutcher/verne#1008 |
| Two parameters named `_` | `f(_, _) = 1` | works | a syntax error | a syntax error | crutcher/verne#1055 |

In bold: a wrong answer with no error. The attack ran 542 programs: 390 agree, 29 differ, 120 are refused, 3 ran out of steps. They were written to break things, so 29 of 542 isn't
a rate. That none of these seven came up in 1,008 examples says how little the examples define and redefine.

**The translation's own faults** (not `lower`'s): it drops the warnings that `lower` gives, and the scripts compare standard output and the exception, so no count sees it (the
attack found 3 of the 201 agreeing test programs where rc1 warns and ours doesn't); and it leaves out the text of a parse error, which Verne has.

## Where the two forms of code differ in kind

What the translation (`crates/verne/kernel/src/front.rt`, 913 lines, of which about 180 only find the reason of a refusal) has to do. The first six are a renaming or a wrapping. In the others our code says less than Julia's, or
something else, and the translation leaves it so.

| Our code | Julia's |
|---|---|
| `Main.x = v` | declares the global, asks for the binding's type, converts, then `setglobal!`; a global that a body assigns is declared where the method is defined |
| `declare_function f`, `define_method f(types…) body` | `Core.define_method(Main, :f)`; `Core.define_method(Main, f, svec(svec(TypeEqOf(f), types…), svec(), line), code)` |
| a flag on the body for `xs...` | `Core.apply_type(Core.Vararg, T)` as the last type |
| one statement for an abstract type, one for a struct, and its default constructors as methods | `_abstracttype`, `_setsuper!`, `_typebody!`, `declare_const`, and more; `Base._defaultctors` |
| an anonymous function's type, named by our naming state | `JuliaLowering.eval_closure_type` |
| `Core.Intrinsics.f` as one name at top level, `Core.f` in a body | the module's binding |
| no names in a keyword call | `Core.apply_type(NamedTuple, names)` |
| no `@inbounds`, `@inline` or `@boundscheck` | `inbounds` and `meta` statements |
| `Base.<` in a chain of comparisons | `Main.<` |
| `Main.L` for the type inside its own definition | a `TypeVar` that stands for it |
| `new(Main.P, x)` in a constructor | `new(#ctor-self#, x)` |
| a type for each method of a local function | one type for the function |
| `Main.^(x, 2)` for `x^2`; `Base.!` for a loop's test | `Base.literal_pow(Main.^, x, Val(2))`; `Base.not_int` (no program differed by these two) |
| no lines, only the byte where a method begins | a line table for each statement |

`Unreachable` stands for everything that isn't supported, with no reason.

**A name of the program needs nothing**, chains of comparisons aside. Ours is `Main.x` also where the name is `Base`'s, and Julia's lowerer writes it so too: `Main` finds it through
its `using Base`.

## What this says about option B of crutcher/verne#2241

Option B is to lower `Base` itself with our lowerer.

- **The forms are no obstacle** (*ran*): 913 lines join them, and 3,455 statements of the test programs and 1,066 of the agreeing examples went
  through ours and ran on Julia's `Base`.
- **What we lower is right for plain programs** (*ran*): 380 of the 424 examples that ran to an end agree, and 41 of the 44 others are the lost keyword names. It isn't yet right for programs that
  define operators, local functions or types that name themselves, and I expect `Base` to have many of those (*guess*).
- **Coverage is the whole distance.** On programs *for* `Base`, ours refuses 54 of 100 examples. On `Base`'s own source the inventory at `40a7b86f` accepted 25% of its 13,273 statements
  (`docs/design/base-inventory.md`, *read*), and the most frequent gaps there (docstrings, `where`, parametric types, annotation macros) are not the ones here (array literals,
  names in a module, macro calls).
- **Outside this survey.** Here `Base` was Julia's code throughout. [A later survey](../own-lowering/README.md) compared methods of `Base` lowered by us with Julia's versions (C36). The mistakes above would be in it, and a mistake there
  is harder to see: `Base` would run, with another meaning.

## How to run it

Run from the repository root. First create the image with `crates/verne/kernel/export/export.sh JULIA base.img`. Use paths to the rc1 executable for `JULIA`, the kernel binary for `KERNEL` and this image for `IMAGE`.

```
bazel build //crates/verne/kernel:kernel_unproved
bazel-bin/crates/verne/kernel/kernel_unproved base.img run FILE.jl --ours --show     # --show prints our code
crates/verne/kernel/check.py KERNEL IMAGE JULIA --ours --native FOLDER tests/conformance/run tests/conformance/unsupported
crates/verne/kernel/tests/docs/docs.py KERNEL IMAGE JULIA OUT --ours --native FOLDER
```

`--mixed` instead of `--ours` gives the second count. The [log](LOG.md) has the forecast and the mistakes.
