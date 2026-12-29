# The Base inventory: how far Julia 1.14's `base/` gets through Verne

The issue is #1992, under M11 (#30). This page measures each of the 200 `.jl` files under `base/`
of the reference Julia, 1.14.0-rc2 (commit `ca0c5c992f`): does it parse, which of its top-level
statements lower, and what stops the rest. It feeds the horizon goal of loading upstream Base, and
the feature order review (#2019). It is a measurement, not a plan: it ranks the gaps by how much of
Base each one stops, and names the issue that would lift each. Its companion for the `stdlib/`
packages is [stdlib-inventory.md](stdlib-inventory.md), and the trajectory console's coverage map
shows both, file by file (#2541).

Measured on 2026-12-28 with Verne at `e469089d0` (#2519's lower driver, which lowers each statement
as `Base`'s own code), by `tools/typescript/src/inventory.ts`; every table on this page is from that
one run, regenerated for the move to rc2 (#3099). [Earlier measurements](#earlier-measurements)
has the history. The numbers change as lowering grows; the
[commands below](#regenerating-the-tables) regenerate every table.

## Summary

- **Parse.** All 200 files parse with no error, through Verne's syntax driver (`validate` of the
  whole file). No parse bug to file.
- **Lower.** Of the 14,341 top-level statements, 10,647 (74%) lower with no refused part (10,099 of
  14,335, 70%, at `7087fd688` with rc1). The other 3,694 stop in lowering. 6 files lower in full
  (`ctypes.jl`, `docs/intrinsicsdocs.jl`, `download.jl`, `special/rem2pi.jl`, `special/rem_pio2.jl`,
  `traits.jl`); 9 files lower nothing, and 165 lower half or more. 199 of the statements that lower
  are `include("…")` calls, which lower as calls but load nothing here. 475 more lower but hold a
  `ccall` (see the notes below the gap table), and count as stopped.
- **Run.** Not measured: running Base is outside #1992's scope. Each file's statements do run in
  order inside the driver, so that later statements see the globals earlier ones define, but their
  results aren't checked.
- **Where files stop.** A file's first stop is its first statement, in source order, that doesn't
  lower. Docstrings are the first stop of 49 files; `using`/`import` and modules are the first
  stop of 66 more.
- **Lifted.** Ten gaps of the first measurement now lower: calls of a parametric type and of a
  computed callee (#1659), unnamed parameters, calls through a module path, callable objects, inner
  constructors and `do` blocks, and since `7087fd688` annotation macros, `const` globals and return
  types. No statement stops on one of them alone, and hundreds that lower hold one ([earlier
  measurements](#earlier-measurements)). They are no longer charged to the statements that hold them.
- **Unclassified.** 13 statements are refused with no detected gap; the notes below the gap table
  name them.

### The ten gaps that stop the most files

A gap *stops* a file when some statement of the file needs it: the file can't load in full until
the gap is lifted. "Statements it stops first" counts the statements in which this gap is the first
one met in reading order. The full table is [below](#every-gap).

| # | Gap | Files it stops | Statements it stops | Statements it stops first | Files it stops first | Issue |
|---:|---|---:|---:|---:|---:|---|
| 1 | parametric types in a signature (`x::Vector{T}`) | 137 | 809 | 227 | 9 | #2088 |
| 2 | docstrings | 136 | 726 | 681 | 49 | #2076 |
| 3 | type assertions and typed declarations (`x::T`) | 132 | 654 | 63 | 3 | #2080 |
| 4 | other macro calls | 124 | 713 | 275 | 4 | #1448 |
| 5 | methods with `where` (static parameters) | 112 | 809 | 615 | 20 | #1519 |
| 6 | splatting in calls (`f(xs...)`) | 108 | 527 | 55 | 3 | #2084 |
| 7 | indexed assignment (`a[i] = x`) | 91 | 257 | 19 | 1 | #2090 |
| 8 | `using`, `import`, `export`, `public` | 83 | 285 | 235 | 34 | #1998 (survey) |
| 9 | closures that capture variables | 82 | 298 | 68 | 1 | #1658 |
| 10 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 81 | 690 | 326 | 9 | #2083 |

Lifting gaps greedily, each step taking the gap that makes the most statements lower in full
(every gap they hold lifted):

| Step | Gap lifted | Statements it frees | Statements that lower, of 14,341 | Files that lower in full, of 200 |
|---:|---|---:|---:|---:|
| 1 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 271 | 10,918 | 7 |
| 2 | `using`, `import`, `export`, `public` | 234 | 11,152 | 11 |
| 3 | other macro calls | 190 | 11,342 | 11 |
| 4 | docstrings | 134 | 11,476 | 12 |
| 5 | methods of another module's function (`Base.f(x) = …`) | 119 | 11,595 | 12 |

Five gaps take lowering from 74% to 81% of Base's statements, but whole files come much later: only
20 files load in full after ten gaps, and 190 after all 34 (the other 10 hold an unclassified
statement). Most files hold a long tail of rarer forms.

### The gaps that stop the most statements alone

A statement whose only gap is this one stops on it alone: lifting the gap frees it at once. "In all"
counts every stopped statement that holds the gap. Lifted gaps aren't counted.

| # | Gap | Statements it stops alone | Statements it stops in all | Issue |
|---:|---|---:|---:|---|
| 1 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 271 | 690 | #2083 |
| 2 | `using`, `import`, `export`, `public` | 234 | 285 | #1998 (survey) |
| 3 | other macro calls | 159 | 713 | #1448 |
| 4 | methods of another module's function (`Base.f(x) = …`) | 107 | 305 | #2082 |
| 5 | qualified types in a signature (`x::Base.T`) | 71 | 133 | #2081 |
| 6 | methods with `where` (static parameters) | 62 | 809 | #1519 |
| 7 | macro definitions | 51 | 216 | #1448 |
| 8 | `Float32` and `Float16` literals | 49 | 82 | #1523 |
| 9 | closures that capture variables | 45 | 298 | #1658 |
| 10 | splatting in calls (`f(xs...)`) | 40 | 527 | #2084 |
| 11 | parametric types (`struct S{T}`, `abstract type A{T}`) | 37 | 164 | #1702 |
| 12 | parametric types in a signature (`x::Vector{T}`) | 26 | 809 | #2088 |
| 13 | quoted code (`:(…)`, `quote`) | 25 | 318 | #1447 |
| 14 | string macros (`r"…"`, `big"…"`, …) | 22 | 131 | #1448 |
| 15 | comprehensions and generators | 21 | 169 | #1996 (survey) |
| 16 | computed types in a signature (`x::typeof(f)`) | 21 | 115 | #2088 |
| 17 | constructors with parameters (`T{S}(x) = …`) | 15 | 208 | #1237 |
| 18 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) | 14 | 57 | #2450 |
| 19 | type assertions and typed declarations (`x::T`) | 12 | 654 | #2080 |
| 20 | `primitive type` | 10 | 15 | #1445 |
| 21 | broadcast calls and assignments (`f.(x)`, `x .= y`) | 7 | 63 | #2093 |
| 22 | docstrings | 6 | 726 | #2076 |
| 23 | indexed assignment (`a[i] = x`) | 6 | 257 | #2090 |
| 24 | a Vararg of a curly in a signature (`f(xs::Union{…}...)`) | 5 | 59 | #1048 |
| 25 | modules | 5 | 58 | #1998 (survey) |
| 26 | array literals | 4 | 62 | #1996 (survey) |
| 27 | `@eval` (code generation) | 3 | 165 | #1447 |
| 28 | supertype tests (`a >: T`) | 3 | 9 | #2521 |
| 29 | `try` | 2 | 141 | #2091 |
| 30 | keyword methods | 0 | 343 | #1851 |
| 31 | other method names | 0 | 84 | #1447 |
| 32 | named tuples | 0 | 46 | #2044 |
| 33 | `@generated` functions | 0 | 22 | #2092 |
| 34 | destructuring parameters (`f((a, b)) = …`) | 0 | 7 | #2079 |

## Every gap

Ordered by the files each stops. "Files it stops first" counts the files whose first stop is this
gap. "(survey)" marks a needs-survey issue, which files the tasks for its area. The issues numbered
from #2076 up were filed by this inventory.

| # | Gap | Files it stops | Statements it stops | Statements it stops first | Files it stops first | Issue |
|---:|---|---:|---:|---:|---:|---|
| 1 | parametric types in a signature (`x::Vector{T}`) | 137 | 809 | 227 | 9 | #2088 |
| 2 | docstrings | 136 | 726 | 681 | 49 | #2076 |
| 3 | type assertions and typed declarations (`x::T`) | 132 | 654 | 63 | 3 | #2080 |
| 4 | other macro calls | 124 | 713 | 275 | 4 | #1448 |
| 5 | methods with `where` (static parameters) | 112 | 809 | 615 | 20 | #1519 |
| 6 | splatting in calls (`f(xs...)`) | 108 | 527 | 55 | 3 | #2084 |
| 7 | indexed assignment (`a[i] = x`) | 91 | 257 | 19 | 1 | #2090 |
| 8 | `using`, `import`, `export`, `public` | 83 | 285 | 235 | 34 | #1998 (survey) |
| 9 | closures that capture variables | 82 | 298 | 68 | 1 | #1658 |
| 10 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 81 | 690 | 326 | 9 | #2083 |
| 11 | quoted code (`:(…)`, `quote`) | 81 | 318 | 60 | 1 | #1447 |
| 12 | keyword methods | 77 | 343 | 136 | 1 | #1851 |
| 13 | comprehensions and generators | 61 | 169 | 32 | 2 | #1996 (survey) |
| 14 | parametric types (`struct S{T}`, `abstract type A{T}`) | 61 | 164 | 66 | 5 | #1702 |
| 15 | macro definitions | 55 | 216 | 81 | 0 | #1448 |
| 16 | methods of another module's function (`Base.f(x) = …`) | 52 | 305 | 206 | 4 | #2082 |
| 17 | constructors with parameters (`T{S}(x) = …`) | 51 | 208 | 17 | 0 | #1237 |
| 18 | modules | 51 | 58 | 44 | 32 | #1998 (survey) |
| 19 | `@eval` (code generation) | 48 | 165 | 136 | 2 | #1447 |
| 20 | computed types in a signature (`x::typeof(f)`) | 43 | 115 | 41 | 0 | #2088 |
| 21 | `try` | 42 | 141 | 30 | 1 | #2091 |
| 22 | array literals | 40 | 62 | 19 | 0 | #1996 (survey) |
| 23 | qualified types in a signature (`x::Base.T`) | 35 | 133 | 100 | 3 | #2081 |
| 24 | string macros (`r"…"`, `big"…"`, …) | 34 | 131 | 25 | 3 | #1448 |
| 25 | other method names | 29 | 84 | 0 | 0 | #1447 |
| 26 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) | 26 | 57 | 18 | 2 | #2450 |
| 27 | broadcast calls and assignments (`f.(x)`, `x .= y`) | 25 | 63 | 12 | 0 | #2093 |
| 28 | a Vararg of a curly in a signature (`f(xs::Union{…}...)`) | 19 | 59 | 17 | 0 | #1048 |
| 29 | named tuples | 17 | 46 | 3 | 0 | #2044 |
| 30 | unclassified | 10 | 13 | 13 | 1 | — |
| 31 | `Float32` and `Float16` literals | 8 | 82 | 50 | 3 | #1523 |
| 32 | `@generated` functions | 7 | 22 | 11 | 0 | #2092 |
| 33 | `primitive type` | 4 | 15 | 10 | 0 | #1445 |
| 34 | supertype tests (`a >: T`) | 4 | 9 | 3 | 1 | #2521 |
| 35 | destructuring parameters (`f((a, b)) = …`) | 4 | 7 | 0 | 0 | #2079 |

Notes on some rows:

- **Foreign calls.** `ccall(…)` lowers to Julia's `foreigncall` (#2511, in this measurement's
  driver), but such statements still count as stopped: 475 of them would lower otherwise. The count
  stands until the inventory decides how to count a foreign call that lowers but can't run
  portably (#2083).
- **Qualified types in a signature** (`x::Base.T`) are still #2081's, though calls through a module
  path (`Base.f(x)`) are lifted.
- **Other method names** are names written by interpolation inside `@eval` (`$f(x) = …`). The gap
  never stops a statement first: `@eval` always comes before it.
- **Unclassified.** 13 statements are refused but hold no form a detector names, or only lifted
  ones. Four have been unclassified since the three gaps lifted at `7087fd688`, each a lifted form
  in a context that is still refused: `@nospecialize` beside an unnamed parameter
  (`Base_compiler.jl:137`) and in an inner constructor (`boot.jl:470` and `:623`), and a `const`
  whose value is a `do` block (`ryu/utils.jl:234`). The other 9:
  `abstract type AbstractTerminal <: Base.AbstractPipe` (a supertype through a module path) and
  `broadcast.jl:110`, `struct ArrayConflict <: AbstractArrayStyle{Any} end` (a supertype that is a
  curly: `struct A <: AbstractVector{Any} end` is refused, `struct A <: B end` lowers; #2541 found
  it, once `broadcast.jl`'s module body was split; #2560 gives these forms detectors); three whose
  refused part this method doesn't find (`binaryplatforms.jl:222`, `gmp.jl:159`, `pair.jl:44`); and four
  that hold only lifted forms, so that something else in each is refused: `boot.jl:1195` and
  `:1196` (callable-object methods), `docs/core.jl:7` (an inner constructor) and `stat.jl:208`.
  `asyncmap.jl:325` and `errorshow.jl:1227`, unclassified at `7087fd688`, are no longer. Seven
  more were unclassified until #2532's detectors: the Vararg of a curly (`bitarray.jl:1878`, `multidimensional.jl:89`,
  `reshapedarray.jl:115`, `tuple.jl:428`), `>:` (`missing.jl:41`, `some.jl:27`) and `where` as an
  expression (`essentials.jl:513`).

### The greedy order in full

| Step | Gap lifted | Statements it frees | Statements that lower, of 14,341 | Files that lower in full, of 200 |
|---:|---|---:|---:|---:|
| 1 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 271 | 10,918 | 7 |
| 2 | `using`, `import`, `export`, `public` | 234 | 11,152 | 11 |
| 3 | other macro calls | 190 | 11,342 | 11 |
| 4 | docstrings | 134 | 11,476 | 12 |
| 5 | methods of another module's function (`Base.f(x) = …`) | 119 | 11,595 | 12 |
| 6 | parametric types in a signature (`x::Vector{T}`) | 130 | 11,725 | 14 |
| 7 | methods with `where` (static parameters) | 221 | 11,946 | 18 |
| 8 | type assertions and typed declarations (`x::T`) | 164 | 12,110 | 20 |
| 9 | closures that capture variables | 129 | 12,239 | 20 |
| 10 | splatting in calls (`f(xs...)`) | 139 | 12,378 | 20 |
| 11 | keyword methods | 234 | 12,612 | 24 |
| 12 | constructors with parameters (`T{S}(x) = …`) | 134 | 12,746 | 27 |
| 13 | indexed assignment (`a[i] = x`) | 138 | 12,884 | 31 |
| 14 | parametric types (`struct S{T}`, `abstract type A{T}`) | 132 | 13,016 | 39 |
| 15 | macro definitions | 119 | 13,135 | 41 |
| 16 | qualified types in a signature (`x::Base.T`) | 115 | 13,250 | 43 |
| 17 | quoted code (`:(…)`, `quote`) | 114 | 13,364 | 45 |
| 18 | string macros (`r"…"`, `big"…"`, …) | 108 | 13,472 | 46 |
| 19 | `try` | 106 | 13,578 | 52 |
| 20 | comprehensions and generators | 111 | 13,689 | 62 |
| 21 | computed types in a signature (`x::typeof(f)`) | 80 | 13,769 | 68 |
| 22 | `@eval` (code generation) | 79 | 13,848 | 73 |
| 23 | `Float32` and `Float16` literals | 79 | 13,927 | 77 |
| 24 | other method names | 67 | 13,994 | 85 |
| 25 | broadcast calls and assignments (`f.(x)`, `x .= y`) | 51 | 14,045 | 90 |
| 26 | a Vararg of a curly in a signature (`f(xs::Union{…}...)`) | 52 | 14,097 | 99 |
| 27 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) | 48 | 14,145 | 110 |
| 28 | array literals | 42 | 14,187 | 130 |
| 29 | modules | 46 | 14,233 | 160 |
| 30 | named tuples | 42 | 14,275 | 173 |
| 31 | `@generated` functions | 22 | 14,297 | 179 |
| 32 | `primitive type` | 15 | 14,312 | 182 |
| 33 | supertype tests (`a >: T`) | 9 | 14,321 | 186 |
| 34 | destructuring parameters (`f((a, b)) = …`) | 7 | 14,328 | 190 |

### Earlier measurements

**At `e469089d0` with Julia 1.14.0-rc2 (2026-12-28, #3099): 10,099 of 14,335 → 10,647 of 14,341
statements lower (70% → 74%).** Two things changed at once. The reference Julia moved from
1.14.0-rc1 (`31c5bbd047`) to rc2 (`ca0c5c992f`, #3133), which adds 6 top-level statements to Base
(`operators.jl` and `precompilation.jl` one each, `runtime_internals.jl` four). Verne's lowering and
eval took 159 commits since `7087fd688`, among them keyword methods (#1851), `try` (#2091),
parametric structs (#1702), `[a, b]` as `Base.vect` (#2060), named tuple literals (#2044) and
destructuring parameters (#2079). One detector changed (#2675): a default under `@nospecialize` is
no longer read as a destructuring parameter. The run was `tools/typescript/src/inventory.ts`'s; the
earlier ones were `tools/python/inventory.py`'s. The stopped statements fell from 4,236 to 3,694;
files that lower half or more rose from 152 to 165; files that lower nothing (9) and the files that
lower in full (the same 6) are unchanged. Keyword methods fell from 567 statements stopped to 343
(27 stopped alone to 0), `try` from 244 to 141 (55 to 2), docstrings from 904 to 726 (29 to 6),
parametric types (`struct S{T}`) from 246 to 164 (75 to 37), `x::T` from 827 to 654, array literals
from 113 to 62 (40 to 4), named tuples from 64 to 46 (8 to 0) and destructuring parameters from 35
to 7 (11 to 0; the detector change and the lowering together). Keyword methods, `try`, named tuples
and destructuring parameters now stop no statement alone, and 225, 103, 18 and 17 statements that
lower hold them; none is in `LIFTED` yet, so they are still charged. The greedy order's first ten
steps now leave 20 files that lower in full (22 before). Unclassified statements went from 15 to 13
(the notes below the gap table name them).

**At `7087fd688` (2026-12-26, #2678): 8,678 → 10,099 of 14,335 statements lower (61% → 70%).** The
same detectors as at `cef8551ab`, with main's lower driver after it gained static parameters and
methods with `where` (#1519 layers 1 and 2, #2583, #2619; TypeVar values, #2523, #2617, #2621),
indexed assignment (#2090 layers 1 to 5), declared return types (#2085), global declarations
(#2525), `ccall` as `foreigncall` (#2511, #2534) and user modules in eval (#2637). The stopped statements fell from 5,657 to 4,236; files that lower
half or more from 130 to 152, and files that lower nothing from 10 to 9; the files that lower in full
are the same 6. Methods with `where` fell from 2,008 statements stopped to 846, and from 414 stopped
alone to 62, so they are no longer the gap whose lifting frees the most (the greedy order's first
step is now foreign calls, then `using`). Parametric types in a signature fell from 1,574 to 869.
Three more gaps passed the lifted check and are in `LIFTED`: annotation macros (#2077: 0 stopped
statements hold them alone, 1,411 that lower hold them), `const` globals (#1867: 0, 696) and return
types (#2085: 0, 76). Three more pass its counts but are kept, because lifting each would leave
statements unclassified whose refused part is still that form in another context: `x::T` (#2080;
2 alone, 530 that lower; 6 more unclassified, `const` and typed fields of a struct and typed `for`
variables), indexed assignment (#2090; 1, 197; `@inbounds a[i] = x`) and computed types in a
signature (#2088; 2, 141; 20 more, `::typeof(f)` with no name). Unclassified statements went from 11
to 15 (the notes below the gap table name the four).

Before that, statements that lower, by measurement: 3,332 at `40a7b86f` (2026-12-25, lowered as `Main`), 6,318 at
`4c4a8de4` (2026-12-26, as `Main`), 7,823 as `Main` and 8,018 as `Base` with #2449's driver, all of
13,273 statements. Lowering as `Base` (`ir T base`, #2449) resolves Base's annotation macros written bare
(`@propagate_inbounds`, `@constprop`, `@assume_effects`, `@_*_meta`), and the effects' hints become `meta`
statements: at that measurement, gap 4 (annotation macros) fell from 1,023 statements stopped to 832.
The 8,678 of 14,335 at `cef8551ab` were the same driver's: the 1,062 more statements are
the bodies of the 14 modules written under a docstring (`"…" module M … end`: `broadcast.jl`,
`iterators.jl`, `meta.jl`, `docs/Docs.jl`, …), which the split took as one statement each until
#2541. Between the first two, the files that lower in full went from none
to 4. Seven gaps were lifted at that measurement (ten now, above), each
decided by `inventory.py analyze`'s lifted check: no stopped statement holds the gap alone (at most 2, each read
and listed as unclassified above), and many statements that lower hold it. A lifted gap is in
`LIFTED`, and is no longer charged to a statement that holds it.

| Gap lifted | Issue | Stopped statements holding it | ... holding nothing else | Statements that lower holding it |
|---|---|---:|---:|---:|
| unnamed parameters (`::Type{T}`) | #2078 | 1293 | 2 | 610 |
| calls of a parametric type (`Vector{T}(…)`) | #2089 | 686 | 0 | 187 |
| calls through a module path (`Base.f(x)`) | #2081 | 627 | 1 | 242 |
| calls of a computed callee (`typeof(x)(…)`) | #2086 | 237 | 0 | 53 |
| `do` blocks | #1660 | 138 | 0 | 8 |
| inner constructors | #1700 | 115 | 1 | 58 |
| callable objects (`(f::F)(x) = …`) | #2086 | 80 | 2 | 22 |
| annotation macros (`@inline`, `@inbounds`, `@_*_meta`, …), at `7087fd688` | #2077 | 647 | 0 | 1411 |
| `const` globals, at `7087fd688` | #1867 | 207 | 0 | 696 |
| return types (`f(x)::T`), at `7087fd688` | #2085 | 31 | 0 | 76 |

#1659 lowers any callee that isn't a name, a curly included, which lifts both kinds of call. #2081
and #2086 stay open for their other parts: signature types through a module path, and callable
objects' remaining forms. The first measurement's ten largest gaps by statements stopped:

| Gap | 2026-12-25 | 2026-12-26 | `cef8551ab` | `7087fd688` | `e469089d0` (rc2) |
|---|---:|---:|---:|---:|---:|
| parametric types in a signature (`x::Vector{T}`) | 2,192 | 2,192 | 1,574 | 869 | 809 |
| docstrings | 2,079 | 1,077 | 997 | 904 | 726 |
| unnamed parameters (`::Type{T}`) | 1,903 | lifted | lifted | lifted | lifted |
| annotation macros (`@inline`, `@inbounds`, `@_*_meta`, …) | 1,856 | 1,286 | 900 | lifted | lifted |
| methods with `where` (static parameters) | 1,836 | 1,836 | 2,008 | 846 | 809 |
| type assertions and typed declarations (`x::T`) | 1,381 | 1,312 | 963 | 827 | 654 |
| splatting in calls (`f(xs...)`) | 1,044 | 1,037 | 650 | 575 | 527 |
| calls of a parametric type (`Vector{T}(…)`) | 873 | lifted | lifted | lifted | lifted |
| calls through a module path (`Base.f(x)`) | 869 | lifted | lifted | lifted | lifted |
| `const` globals | 863 | 213 | 211 | lifted | lifted |

## How it was measured

Lowering doesn't say why it refuses. It replaces each form it doesn't support with an
`unreachable` statement, with no reason attached (`linearize.rt`'s `unsupported`, and desugar's
`bad`). So the measurement has two halves:

1. **What lowers.** Each file is split into its top-level statements, descending into `module`
   bodies, by Julia's own `JuliaSyntax` (`inventory_split.jl`). Each statement is sent, in source order,
   through one session of Verne's lower driver per file (`ir T base`, which expands a statement as
   `Base`'s own code, #2449, as Julia lowers `base/` inside `Base`, then lowers it with the globals
   defined so far and runs it). A statement *lowers* when neither its top-level code
   nor any method body it defines holds an `unreachable`. No statement gave a lowering error, an
   empty result or a timeout.
2. **Why the rest stop.** Each statement's syntax is scanned for forms that probes of the driver
   showed are refused. `inventory_split.jl` lists the forms in reading order, and `lib/inventory.ts`'s `gapOf` maps each to
   its gap. A stopped statement's gaps are the gaps of its forms; its *first* gap is the first one
   met. The detectors were refined until every refused statement but 10 has one. As a check from
   the other side, no detector fired on a statement that lowered, except `ccall` (counted on
   purpose, above) and three statements. A gap lowering has since lifted fires on many that lower:
   the lifted check (`inventory.ts analyze`) prints, for each gap, the stopped statements that hold it, those
   that hold it alone, and the statements that lower holding it, and a gap is lifted (`LIFTED`) when
   the second is near none and the third is large.

   Two detectors were added on 2026-12-26 (#2522), each checked by `inventory_split_test.jl`: a destructured
   parameter with a type, `(_, len, _)::Tuple{…}`, is a destructuring parameter (#2079), and a `:ref`
   among a tuple assignment's targets, `a[i], a[j] = a[j], a[i]`, is indexed assignment (#2090).
   Analyzed again over #2449's measurement (main at `0bdff4f1`, lowered both as `Main` and as
   `Base`, where both rows were as before, before this page's regeneration), destructuring parameters stop 32 statements (24 before)
   in 13 files (10), 8 of them first (6), and indexed assignment stops 458 (447); 3 of the 19 are
   `module` statements. Neither stops a new statement alone: each holds another gap too, an
   annotation macro in all but three. Lowering as `Base`, 7 of them had held annotation macros and
   nothing else that a detector saw (multidimensional.jl:712–713, combinatorics.jl:104 and 115, and
   sort.jl:1227, 2408 and 2434), so of the 10 statements that annotation macros stopped alone there (#2449), 3
   are left: multidimensional.jl:1641, promotion.jl:202 and toml/printer.jl:266. Neither detector fires on a statement that lowers. The gap tables' rows for the two gaps
   gave these counts then.

   Three more were added the same day (#2532), for those 3 statements' forms, each with an issue:
   a `...` parameter whose type is a curly, `i::Union{Integer, CartesianIndex}...`, is a Vararg of
   a curly (#1048; `plain` took the curly, and the `...` was dropped); `a >: T` is a supertype test
   (#2521; `inventory_split.jl` marked `head:>:` already, and `inventory.py` mapped it to no gap); and a curly
   with a bound, `AbstractArray{<:AbstractDict}`, or a `where`, met outside a signature, is a bounded
   curly or `where` as an expression (#2450). toml/printer.jl:266 was bisected with the driver to
   `f() = Vector{<:Integer}`, refused in the body; its closure and `@nospecialize` lower. A
   docstring of a bare signature, `"…" f(::Type{<:T})`, documents methods without evaluating the
   signature, so its forms are no longer marked; that removes a false hit of the new detector on
   float.jl:1053, which lowers, and 67 of `x::T`'s. Analyzed again over #2449's measurement, as
   `Main` and as `Base` alike: the Vararg of a curly stops 59 statements in 19 files, 11 of them
   first and 3 alone; supertype tests 9 in 4 files, 2 first and 2 alone; bounded curlies and `where`
   52 in 26 files, 2 first, none alone. Unclassified statements go from 17 to 10. Lowered as
   `Base`, no statement is now stopped with annotation macros as its only detected gap (3 before);
   as `Main`, 78 are (81). The other changes are small: `x::T` stops 945 statements as `Main`
   (949), splatting 629 (630) and quoted code 291 (292); of the 15 statements the new gaps stop
   first, 7 were unclassified and 8 had another gap first (splatting 3, parametric types in a
   signature 2, `x::T`, comprehensions and annotation macros 1 each). None of
   the three detectors fires on a statement that lowers. The gap tables have rows for the three
   gaps and the new unclassified count; the rest of the tables are as before.

What this method doesn't see:

- A statement can hold a refused form that no detector names, besides a named one. Then the greedy
  order frees it too early. The 13 unclassified statements bound how often the detectors miss
  entirely, not how often they miss a second gap.
- Some forms are refused only in some contexts. The detectors follow the probes, which test each
  form in the simplest context.
- A module statement counts once, as stopped by "modules". Its body's statements are measured as
  statements of their own.
- A file that lowers in full may still fail to run. This page doesn't measure running.

A possible follow-up would make this exact: lowering could attach its reason to each
`unreachable`. Then the gaps would be read from lowering itself, not inferred from the syntax.

## Every file

"Lower" counts the statements that lower. "First stop" is the line of the first statement that
doesn't, and "its gap" is that statement's first gap.

| File | Statements | Lower | First stop (line) | Its gap |
|---|---:|---:|---:|---|
| `base/Base.jl` | 180 | 139 | 10 | `@eval` (code generation) |
| `base/Base_compiler.jl` | 144 | 113 | 3 | modules |
| `base/Enums.jl` | 23 | 6 | 3 | modules |
| `base/Terminals.jl` | 65 | 50 | 3 | modules |
| `base/abstractarray.jl` | 492 | 419 | 246 | methods with `where` (static parameters) |
| `base/abstractarraymath.jl` | 55 | 49 | 48 | docstrings |
| `base/abstractdict.jl` | 78 | 67 | 48 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `base/abstractset.jl` | 75 | 73 | 3 | methods with `where` (static parameters) |
| `base/accumulate.jl` | 27 | 20 | 44 | docstrings |
| `base/anyall.jl` | 14 | 12 | 117 | `@eval` (code generation) |
| `base/array.jl` | 277 | 209 | 17 | docstrings |
| `base/arraymath.jl` | 23 | 15 | 14 | methods with `where` (static parameters) |
| `base/arrayshow.jl` | 35 | 27 | 36 | docstrings |
| `base/asyncevent.jl` | 27 | 12 | 5 | docstrings |
| `base/asyncmap.jl` | 28 | 19 | 3 | `using`, `import`, `export`, `public` |
| `base/atomics.jl` | 41 | 25 | 3 | `using`, `import`, `export`, `public` |
| `base/baseext.jl` | 18 | 5 | 17 | methods with `where` (static parameters) |
| `base/binaryplatforms.jl` | 88 | 60 | 3 | modules |
| `base/bitarray.jl` | 194 | 174 | 7 | docstrings |
| `base/bitset.jl` | 58 | 55 | 13 | type assertions and typed declarations (`x::T`) |
| `base/bool.jl` | 42 | 41 | 3 | `using`, `import`, `export`, `public` |
| `base/boot.jl` | 389 | 305 | 217 | `using`, `import`, `export`, `public` |
| `base/broadcast.jl` | 363 | 290 | 3 | docstrings |
| `base/c.jl` | 27 | 9 | 5 | docstrings |
| `base/cartesian.jl` | 35 | 18 | 3 | modules |
| `base/channels.jl` | 45 | 30 | 3 | docstrings |
| `base/char.jl` | 77 | 68 | 3 | `using`, `import`, `export`, `public` |
| `base/checked.jl` | 71 | 65 | 5 | docstrings |
| `base/client.jl` | 74 | 55 | 34 | `try` |
| `base/cmd.jl` | 96 | 82 | 13 | parametric types in a signature (`x::Vector{T}`) |
| `base/cmem.jl` | 4 | 0 | 3 | docstrings |
| `base/combinatorics.jl` | 31 | 21 | 21 | parametric types in a signature (`x::Vector{T}`) |
| `base/complex.jl` | 169 | 161 | 42 | methods with `where` (static parameters) |
| `base/condition.jl` | 36 | 34 | 57 | docstrings |
| `base/coreio.jl` | 23 | 22 | 29 | parametric types in a signature (`x::Vector{T}`) |
| `base/coreir.jl` | 10 | 5 | 3 | methods of another module's function (`Base.f(x) = …`) |
| `base/cpuid.jl` | 25 | 15 | 3 | modules |
| `base/ctypes.jl` | 14 | 14 | — | loads |
| `base/deepcopy.jl` | 14 | 9 | 37 | parametric types in a signature (`x::Vector{T}`) |
| `base/deprecated.jl` | 76 | 27 | 22 | string macros (`r"…"`, `big"…"`, …) |
| `base/dict.jl` | 109 | 75 | 3 | methods with `where` (static parameters) |
| `base/div.jl` | 52 | 50 | 139 | parametric types in a signature (`x::Vector{T}`) |
| `base/docs/Docs.jl` | 86 | 56 | 3 | docstrings |
| `base/docs/basedocs.jl` | 198 | 133 | 4 | modules |
| `base/docs/bindings.jl` | 14 | 12 | 36 | quoted code (`:(…)`, `quote`) |
| `base/docs/core.jl` | 10 | 7 | 3 | modules |
| `base/docs/intrinsicsdocs.jl` | 29 | 29 | — | loads |
| `base/docs/utils.jl` | 18 | 7 | 5 | `using`, `import`, `export`, `public` |
| `base/download.jl` | 4 | 4 | — | loads |
| `base/env.jl` | 23 | 16 | 3 | other macro calls |
| `base/error.jl` | 27 | 18 | 59 | docstrings |
| `base/errorshow.jl` | 111 | 91 | 38 | qualified types in a signature (`x::Base.T`) |
| `base/essentials.jl` | 156 | 103 | 3 | `using`, `import`, `export`, `public` |
| `base/experimental.jl` | 40 | 9 | 3 | docstrings |
| `base/exports.jl` | 2 | 0 | 4 | `using`, `import`, `export`, `public` |
| `base/expr.jl` | 93 | 47 | 9 | docstrings |
| `base/fastmath.jl` | 64 | 37 | 26 | modules |
| `base/file.jl` | 113 | 66 | 5 | `using`, `import`, `export`, `public` |
| `base/filesystem.jl` | 81 | 53 | 103 | `using`, `import`, `export`, `public` |
| `base/flfrontend.jl` | 4 | 1 | 5 | parametric types in a signature (`x::Vector{T}`) |
| `base/float.jl` | 185 | 167 | 5 | `using`, `import`, `export`, `public` |
| `base/floatfuncs.jl` | 66 | 59 | 36 | `Float32` and `Float16` literals |
| `base/gcutils.jl` | 24 | 10 | 93 | methods with `where` (static parameters) |
| `base/generator.jl` | 34 | 33 | 102 | methods with `where` (static parameters) |
| `base/genericmemory.jl` | 53 | 42 | 62 | `using`, `import`, `export`, `public` |
| `base/gmp.jl` | 241 | 157 | 3 | modules |
| `base/hamt.jl` | 39 | 28 | 1 | modules |
| `base/hashing.jl` | 56 | 49 | 44 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/iddict.jl` | 27 | 12 | 3 | docstrings |
| `base/idset.jl` | 21 | 13 | 3 | docstrings |
| `base/indices.jl` | 116 | 106 | 3 | docstrings |
| `base/initdefs.jl` | 53 | 45 | 27 | docstrings |
| `base/int.jl` | 199 | 174 | 26 | splatting in calls (`f(xs...)`) |
| `base/intfuncs.jl` | 116 | 101 | 264 | splatting in calls (`f(xs...)`) |
| `base/io.jl` | 155 | 119 | 420 | docstrings |
| `base/iobuffer.jl` | 78 | 69 | 33 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `base/iostream.jl` | 49 | 13 | 5 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/irrationals.jl` | 83 | 66 | 31 | methods with `where` (static parameters) |
| `base/iterators.jl` | 368 | 333 | 3 | docstrings |
| `base/libc.jl` | 71 | 27 | 3 | modules |
| `base/libdl.jl` | 53 | 31 | 3 | modules |
| `base/libuv.jl` | 47 | 26 | 8 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/linked_list.jl` | 22 | 17 | 3 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `base/linking.jl` | 38 | 31 | 2 | modules |
| `base/loading.jl` | 355 | 250 | 8 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/loading_cache.jl` | 18 | 11 | 71 | qualified types in a signature (`x::Base.T`) |
| `base/lock.jl` | 63 | 32 | 5 | docstrings |
| `base/locks-mt.jl` | 12 | 2 | 3 | `using`, `import`, `export`, `public` |
| `base/logging/ConsoleLogger.jl` | 12 | 9 | 51 | other macro calls |
| `base/logging/logging.jl` | 80 | 55 | 3 | modules |
| `base/math.jl` | 117 | 91 | 3 | modules |
| `base/mathconstants.jl` | 27 | 3 | 3 | docstrings |
| `base/meta.jl` | 47 | 28 | 3 | docstrings |
| `base/methodshow.jl` | 32 | 17 | 6 | string macros (`r"…"`, `big"…"`, …) |
| `base/missing.jl` | 91 | 71 | 41 | supertype tests (`a >: T`) |
| `base/module.jl` | 7 | 5 | 16 | indexed assignment (`a[i] = x`) |
| `base/mpfr.jl` | 249 | 139 | 3 | modules |
| `base/multidimensional.jl` | 329 | 230 | 4 | modules |
| `base/multimedia.jl` | 51 | 41 | 3 | modules |
| `base/multinverses.jl` | 24 | 18 | 3 | modules |
| `base/namedtuple.jl` | 85 | 57 | 3 | `using`, `import`, `export`, `public` |
| `base/ntuple.jl` | 7 | 2 | 36 | methods with `where` (static parameters) |
| `base/number.jl` | 63 | 60 | 7 | methods with `where` (static parameters) |
| `base/opaque_closure.jl` | 5 | 0 | 3 | docstrings |
| `base/operators.jl` | 147 | 125 | 61 | `using`, `import`, `export`, `public` |
| `base/optimized_generics.jl` | 7 | 4 | 3 | modules |
| `base/options.jl` | 11 | 8 | 79 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/ordering.jl` | 37 | 31 | 3 | modules |
| `base/osinfo.jl` | 14 | 11 | 4 | `using`, `import`, `export`, `public` |
| `base/osutils.jl` | 1 | 0 | 3 | docstrings |
| `base/pair.jl` | 20 | 19 | 44 | unclassified |
| `base/parse.jl` | 33 | 28 | 39 | methods with `where` (static parameters) |
| `base/parsers/Parsers.jl` | 11 | 7 | 3 | docstrings |
| `base/parsers/floats.jl` | 36 | 32 | 35 | parametric types in a signature (`x::Vector{T}`) |
| `base/parsers/ints.jl` | 16 | 11 | 10 | parametric types in a signature (`x::Vector{T}`) |
| `base/partr.jl` | 18 | 8 | 3 | modules |
| `base/path.jl` | 40 | 31 | 5 | `using`, `import`, `export`, `public` |
| `base/pcre.jl` | 38 | 18 | 5 | modules |
| `base/permuteddimsarray.jl` | 35 | 10 | 3 | modules |
| `base/pkgid.jl` | 8 | 5 | 12 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/pointer.jl` | 50 | 36 | 23 | methods with `where` (static parameters) |
| `base/precompilation.jl` | 145 | 72 | 1 | modules |
| `base/process.jl` | 93 | 67 | 49 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/promotion.jl` | 94 | 87 | 25 | qualified types in a signature (`x::Base.T`) |
| `base/public.jl` | 1 | 0 | 3 | `using`, `import`, `export`, `public` |
| `base/range.jl` | 278 | 221 | 14 | methods with `where` (static parameters) |
| `base/rational.jl` | 134 | 111 | 3 | docstrings |
| `base/rawbigfloats.jl` | 22 | 16 | 28 | closures that capture variables |
| `base/reduce.jl` | 137 | 109 | 65 | splatting in calls (`f(xs...)`) |
| `base/reducedim.jl` | 103 | 78 | 20 | methods with `where` (static parameters) |
| `base/reflection.jl` | 60 | 30 | 3 | docstrings |
| `base/refpointer.jl` | 38 | 31 | 3 | `using`, `import`, `export`, `public` |
| `base/refvalue.jl` | 7 | 6 | 5 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `base/regex.jl` | 81 | 70 | 91 | docstrings |
| `base/reinterpretarray.jl` | 110 | 69 | 3 | docstrings |
| `base/reshapedarray.jl` | 125 | 109 | 3 | `using`, `import`, `export`, `public` |
| `base/rounding.jl` | 74 | 61 | 3 | modules |
| `base/runtime_internals.jl` | 236 | 157 | 5 | docstrings |
| `base/ryu/Ryu.jl` | 19 | 12 | 1 | modules |
| `base/ryu/exp.jl` | 1 | 0 | 1 | methods with `where` (static parameters) |
| `base/ryu/fixed.jl` | 1 | 0 | 1 | methods with `where` (static parameters) |
| `base/ryu/shortest.jl` | 2 | 0 | 1 | docstrings |
| `base/ryu/utils.jl` | 47 | 43 | 223 | `using`, `import`, `export`, `public` |
| `base/scopedvalues.jl` | 30 | 14 | 3 | modules |
| `base/secretbuffer.jl` | 30 | 26 | 3 | docstrings |
| `base/set.jl` | 101 | 83 | 3 | docstrings |
| `base/shell.jl` | 17 | 9 | 7 | docstrings |
| `base/show.jl` | 299 | 233 | 3 | `using`, `import`, `export`, `public` |
| `base/simdloop.jl` | 13 | 8 | 5 | modules |
| `base/slicearray.jl` | 23 | 13 | 1 | docstrings |
| `base/some.jl` | 24 | 21 | 19 | parametric types in a signature (`x::Vector{T}`) |
| `base/sort.jl` | 182 | 121 | 3 | modules |
| `base/special/cbrt.jl` | 6 | 4 | 103 | other macro calls |
| `base/special/exp.jl` | 80 | 44 | 7 | `Float32` and `Float16` literals |
| `base/special/hyperbolic.jl` | 35 | 17 | 23 | `Float32` and `Float16` literals |
| `base/special/log.jl` | 30 | 22 | 11 | `using`, `import`, `export`, `public` |
| `base/special/pow.jl` | 11 | 9 | 34 | methods with `where` (static parameters) |
| `base/special/rem2pi.jl` | 16 | 16 | — | loads |
| `base/special/rem_pio2.jl` | 7 | 7 | — | loads |
| `base/special/trig.jl` | 173 | 112 | 28 | methods with `where` (static parameters) |
| `base/stacktraces.jl` | 33 | 18 | 3 | docstrings |
| `base/stat.jl` | 51 | 39 | 5 | `using`, `import`, `export`, `public` |
| `base/stream.jl` | 148 | 101 | 3 | `using`, `import`, `export`, `public` |
| `base/strings/annotated.jl` | 81 | 70 | 144 | methods with `where` (static parameters) |
| `base/strings/annotated_io.jl` | 58 | 39 | 43 | comprehensions and generators |
| `base/strings/basic.jl` | 92 | 78 | 3 | `using`, `import`, `export`, `public` |
| `base/strings/cstring.jl` | 46 | 41 | 3 | `using`, `import`, `export`, `public` |
| `base/strings/io.jl` | 43 | 33 | 204 | keyword methods |
| `base/strings/lazy.jl` | 14 | 11 | 1 | docstrings |
| `base/strings/search.jl` | 62 | 55 | 17 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) |
| `base/strings/string.jl` | 71 | 53 | 3 | docstrings |
| `base/strings/strings.jl` | 8 | 6 | 7 | `using`, `import`, `export`, `public` |
| `base/strings/stringview.jl` | 47 | 37 | 1 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) |
| `base/strings/substring.jl` | 54 | 41 | 49 | docstrings |
| `base/strings/unicode.jl` | 122 | 109 | 4 | modules |
| `base/strings/util.jl` | 105 | 80 | 3 | docstrings |
| `base/subarray.jl` | 158 | 143 | 3 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `base/summarysize.jl` | 16 | 10 | 12 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/syntax.jl` | 91 | 66 | 3 | type assertions and typed declarations (`x::T`) |
| `base/sysimg.jl` | 10 | 5 | 6 | `using`, `import`, `export`, `public` |
| `base/sysinfo.jl` | 47 | 25 | 9 | `using`, `import`, `export`, `public` |
| `base/task.jl` | 93 | 63 | 5 | methods of another module's function (`Base.f(x) = …`) |
| `base/terminfo.jl` | 28 | 21 | 74 | other macro calls |
| `base/terminfo_data.jl` | 6 | 5 | 164 | string macros (`r"…"`, `big"…"`, …) |
| `base/threadcall.jl` | 6 | 4 | 6 | docstrings |
| `base/threadingconstructs.jl` | 42 | 16 | 3 | `using`, `import`, `export`, `public` |
| `base/threads.jl` | 4 | 3 | 3 | docstrings |
| `base/threads_overloads.jl` | 3 | 0 | 3 | docstrings |
| `base/timing.jl` | 44 | 18 | 82 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/toml/parser.jl` | 96 | 71 | 3 | `using`, `import`, `export`, `public` |
| `base/toml/printer.jl` | 35 | 15 | 3 | `using`, `import`, `export`, `public` |
| `base/toml/toml.jl` | 4 | 2 | 3 | docstrings |
| `base/traits.jl` | 27 | 27 | — | loads |
| `base/tuple.jl` | 153 | 132 | 3 | `using`, `import`, `export`, `public` |
| `base/twiceprecision.jl` | 115 | 84 | 9 | docstrings |
| `base/util.jl` | 45 | 20 | 59 | comprehensions and generators |
| `base/uuid.jl` | 20 | 15 | 34 | methods of another module's function (`Base.f(x) = …`) |
| `base/version.jl` | 102 | 76 | 123 | methods of another module's function (`Base.f(x) = …`) |
| `base/views.jl` | 11 | 6 | 20 | type assertions and typed declarations (`x::T`) |
| `base/weakdict.jl` | 78 | 34 | 13 | docstrings |

## Regenerating the tables

The scripts are tools now (#2541): [`tools/julia/inventory_split.jl`](../../tools/julia/inventory_split.jl)
(the statements and their forms), [`tools/julia/inventory_split_test.jl`](../../tools/julia/inventory_split_test.jl)
(the detectors' cases) and [`tools/typescript/src/inventory.ts`](../../tools/typescript/src/inventory.ts) (the measurement;
ported from `tools/python/inventory.py`, #829) with [`tools/typescript/lib/inventory.ts`](../../tools/typescript/lib/inventory.ts) (the gaps with their issues, the lifted gaps
and the tables), tested by `inventory.test.ts` and `inventory_cli.test.ts`. From the
repository's root, with the reference Julia's source in a checkout of JuliaLang/julia at `~/git/julia`:

```sh
bazel build //crates/verne/lower/driver:lower_driver_unproved \
  //crates/verne/syntax/driver:syntax_driver_unproved
# base/ at the reference Julia's commit, the detectors' cases (`ok N`), the split, then each
# statement lowered as Base's code (10 minutes on a quiet machine, an hour under load), all under
# the memory gate
bun tools/typescript/src/inventory.ts all base
# every table on this page, and the diagnostics: unclassified statements, the detector check, the lifted check
bun tools/typescript/src/inventory.ts analyze base
```

After both roots are measured, `bun tools/typescript/src/inventory.ts coverage base stdlib` writes
`docs/design/inventory-coverage.json`, the per-file export the trajectory console's coverage map
reads (`trajectory.ts --coverage`). After a change to the detectors alone, `measure ROOT --reuse`
keeps the outcomes and reads the forms again.

`ir T base` needs #2519's lower driver; before it, the driver ignores the word and lowers as
`Main`. `inventory.ts all stdlib` measures [the stdlib packages](stdlib-inventory.md) the same way.
The gap table's issue column is `lib/inventory.ts`'s `ISSUES`, and `LIFTED` holds the gaps whose forms
lower now. `inventory_split.jl`'s list of module names is the module tree of Julia 1.14's Base,
`Core` included. A call through any other dotted name counts as a call of a computed callee.
