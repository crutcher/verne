# The Base inventory: how far Julia 1.14's `base/` gets through Verne

The issue is #1992, under M11 (#30). This page measures each of the 200 `.jl` files under `base/`
of the reference Julia, 1.14.0-rc1 (commit `31c5bbd047`): does it parse, which of its top-level
statements lower, and what stops the rest. It feeds the horizon goal of loading upstream Base, and
the feature order review (#2019). It is a measurement, not a plan: it ranks the gaps by how much of
Base each one stops, and names the issue that would lift each. Its companion for the `stdlib/`
packages is [stdlib-inventory.md](stdlib-inventory.md), and the trajectory console's coverage map
shows both, file by file (#2541).

Measured on 2026-12-26 with Verne at `7087fd688` (#2519's lower driver, which lowers each statement
as `Base`'s own code), by `tools/python/inventory.py`; every table on this page is from that one run,
regenerated for #2678. [Earlier measurements](#earlier-measurements) has the history. The numbers
change as lowering grows; the [commands below](#regenerating-the-tables) regenerate every table.

## Summary

- **Parse.** All 200 files parse with no error, through Verne's syntax driver (`validate` of the
  whole file). No parse bug to file.
- **Lower.** Of the 14,335 top-level statements, 10,099 (70%) lower with no refused part (8,678, 61%,
  at `cef8551ab`). The other 4,236 stop in lowering. 6 files lower in full (`ctypes.jl`,
  `docs/intrinsicsdocs.jl`, `download.jl`, `special/rem2pi.jl`, `special/rem_pio2.jl`, `traits.jl`); 9
  files lower nothing, and 152 lower half or more. 199 of the statements that lower are `include("…")`
  calls, which lower as calls but load nothing here. 447 more lower but hold a `ccall` (see the notes
  below the gap table), and count as stopped.
- **Run.** Not measured: running Base is outside #1992's scope. Each file's statements do run in
  order inside the driver, so that later statements see the globals earlier ones define, but their
  results aren't checked.
- **Where files stop.** A file's first stop is its first statement, in source order, that doesn't
  lower. Docstrings are the first stop of 54 files; `using`/`import` and modules are the first
  stop of 66 more.
- **Lifted.** Ten gaps of the first measurement now lower: calls of a parametric type and of a
  computed callee (#1659), unnamed parameters, calls through a module path, callable objects, inner
  constructors and `do` blocks, and since `7087fd688` annotation macros, `const` globals and return
  types. No statement stops on one of them alone, and hundreds that lower hold one ([earlier
  measurements](#earlier-measurements)). They are no longer charged to the statements that hold them.
- **Unclassified.** 15 statements are refused with no detected gap; the notes below the gap table
  name them.

### The ten gaps that stop the most files

A gap *stops* a file when some statement of the file needs it: the file can't load in full until
the gap is lifted. "Statements it stops first" counts the statements in which this gap is the first
one met in reading order. The full table is [below](#every-gap).

| # | Gap | Files it stops | Statements it stops | Statements it stops first | Files it stops first | Issue |
|---:|---|---:|---:|---:|---:|---|
| 1 | docstrings | 141 | 904 | 859 | 54 | #2076 |
| 2 | parametric types in a signature (`x::Vector{T}`) | 138 | 869 | 234 | 8 | #2088 |
| 3 | type assertions and typed declarations (`x::T`) | 138 | 827 | 70 | 3 | #2080 |
| 4 | other macro calls | 124 | 721 | 278 | 2 | #1448 |
| 5 | methods with `where` (static parameters) | 115 | 846 | 645 | 15 | #1519 |
| 6 | splatting in calls (`f(xs...)`) | 111 | 575 | 57 | 3 | #2084 |
| 7 | keyword methods | 91 | 567 | 281 | 3 | #1851 |
| 8 | indexed assignment (`a[i] = x`) | 91 | 281 | 23 | 1 | #2090 |
| 9 | `using`, `import`, `export`, `public` | 83 | 285 | 235 | 34 | #1998 (survey) |
| 10 | closures that capture variables | 82 | 300 | 68 | 1 | #1658 |

Lifting gaps greedily, each step taking the gap that makes the most statements lower in full
(every gap they hold lifted):

| Step | Gap lifted | Statements it frees | Statements that lower, of 14,335 | Files that lower in full, of 200 |
|---:|---|---:|---:|---:|
| 1 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 272 | 10,371 | 7 |
| 2 | `using`, `import`, `export`, `public` | 234 | 10,605 | 11 |
| 3 | other macro calls | 191 | 10,796 | 11 |
| 4 | docstrings | 157 | 10,953 | 12 |
| 5 | parametric types (`struct S{T}`, `abstract type A{T}`) | 144 | 11,097 | 12 |

Five gaps take lowering from 70% to 77% of Base's statements, but whole files come much later: only
22 files load in full after ten gaps, and 188 after all 34 (the other 12 hold an unclassified
statement). Most files hold a long tail of rarer forms.

### The gaps that stop the most statements alone

A statement whose only gap is this one stops on it alone: lifting the gap frees it at once. "In all"
counts every stopped statement that holds the gap. Lifted gaps aren't counted.

| # | Gap | Statements it stops alone | Statements it stops in all | Issue |
|---:|---|---:|---:|---|
| 1 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 272 | 690 | #2083 |
| 2 | `using`, `import`, `export`, `public` | 234 | 285 | #1998 (survey) |
| 3 | other macro calls | 160 | 721 | #1448 |
| 4 | methods of another module's function (`Base.f(x) = …`) | 109 | 311 | #2082 |
| 5 | parametric types (`struct S{T}`, `abstract type A{T}`) | 75 | 246 | #1702 |
| 6 | qualified types in a signature (`x::Base.T`) | 70 | 132 | #2081 |
| 7 | methods with `where` (static parameters) | 62 | 846 | #1519 |
| 8 | `try` | 55 | 244 | #2091 |
| 9 | macro definitions | 51 | 216 | #1448 |
| 10 | `Float32` and `Float16` literals | 49 | 82 | #1523 |
| 11 | closures that capture variables | 45 | 300 | #1658 |
| 12 | splatting in calls (`f(xs...)`) | 41 | 575 | #2084 |
| 13 | array literals | 40 | 113 | #1996 (survey) |
| 14 | docstrings | 29 | 904 | #2076 |
| 15 | keyword methods | 27 | 567 | #1851 |
| 16 | parametric types in a signature (`x::Vector{T}`) | 26 | 869 | #2088 |
| 17 | quoted code (`:(…)`, `quote`) | 25 | 318 | #1447 |
| 18 | string macros (`r"…"`, `big"…"`, …) | 22 | 132 | #1448 |
| 19 | comprehensions and generators | 21 | 169 | #1996 (survey) |
| 20 | computed types in a signature (`x::typeof(f)`) | 21 | 117 | #2088 |
| 21 | constructors with parameters (`T{S}(x) = …`) | 15 | 208 | #1237 |
| 22 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) | 14 | 57 | #2450 |
| 23 | type assertions and typed declarations (`x::T`) | 12 | 827 | #2080 |
| 24 | destructuring parameters (`f((a, b)) = …`) | 11 | 35 | #2079 |
| 25 | `primitive type` | 10 | 15 | #1445 |
| 26 | named tuples | 8 | 64 | #2044 |
| 27 | broadcast calls and assignments (`f.(x)`, `x .= y`) | 7 | 64 | #2093 |
| 28 | indexed assignment (`a[i] = x`) | 6 | 281 | #2090 |
| 29 | a Vararg of a curly in a signature (`f(xs::Union{…}...)`) | 5 | 59 | #1048 |
| 30 | modules | 5 | 58 | #1998 (survey) |
| 31 | `@eval` (code generation) | 3 | 165 | #1447 |
| 32 | supertype tests (`a >: T`) | 3 | 9 | #2521 |
| 33 | other method names | 0 | 84 | #1447 |
| 34 | `@generated` functions | 0 | 22 | #2092 |

## Every gap

Ordered by the files each stops. "Files it stops first" counts the files whose first stop is this
gap. "(survey)" marks a needs-survey issue, which files the tasks for its area. The issues numbered
from #2076 up were filed by this inventory.

| # | Gap | Files it stops | Statements it stops | Statements it stops first | Files it stops first | Issue |
|---:|---|---:|---:|---:|---:|---|
| 1 | docstrings | 141 | 904 | 859 | 54 | #2076 |
| 2 | parametric types in a signature (`x::Vector{T}`) | 138 | 869 | 234 | 8 | #2088 |
| 3 | type assertions and typed declarations (`x::T`) | 138 | 827 | 70 | 3 | #2080 |
| 4 | other macro calls | 124 | 721 | 278 | 2 | #1448 |
| 5 | methods with `where` (static parameters) | 115 | 846 | 645 | 15 | #1519 |
| 6 | splatting in calls (`f(xs...)`) | 111 | 575 | 57 | 3 | #2084 |
| 7 | keyword methods | 91 | 567 | 281 | 3 | #1851 |
| 8 | indexed assignment (`a[i] = x`) | 91 | 281 | 23 | 1 | #2090 |
| 9 | `using`, `import`, `export`, `public` | 83 | 285 | 235 | 34 | #1998 (survey) |
| 10 | closures that capture variables | 82 | 300 | 68 | 1 | #1658 |
| 11 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 81 | 690 | 326 | 9 | #2083 |
| 12 | quoted code (`:(…)`, `quote`) | 81 | 318 | 60 | 1 | #1447 |
| 13 | parametric types (`struct S{T}`, `abstract type A{T}`) | 73 | 246 | 108 | 5 | #1702 |
| 14 | comprehensions and generators | 61 | 169 | 32 | 1 | #1996 (survey) |
| 15 | macro definitions | 55 | 216 | 81 | 0 | #1448 |
| 16 | methods of another module's function (`Base.f(x) = …`) | 53 | 311 | 212 | 4 | #2082 |
| 17 | `try` | 51 | 244 | 88 | 3 | #2091 |
| 18 | constructors with parameters (`T{S}(x) = …`) | 51 | 208 | 17 | 0 | #1237 |
| 19 | modules | 51 | 58 | 44 | 32 | #1998 (survey) |
| 20 | `@eval` (code generation) | 48 | 165 | 136 | 2 | #1447 |
| 21 | array literals | 46 | 113 | 56 | 1 | #1996 (survey) |
| 22 | computed types in a signature (`x::typeof(f)`) | 44 | 117 | 41 | 0 | #2088 |
| 23 | qualified types in a signature (`x::Base.T`) | 35 | 132 | 99 | 2 | #2081 |
| 24 | string macros (`r"…"`, `big"…"`, …) | 34 | 132 | 25 | 3 | #1448 |
| 25 | other method names | 29 | 84 | 0 | 0 | #1447 |
| 26 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) | 26 | 57 | 18 | 2 | #2450 |
| 27 | broadcast calls and assignments (`f.(x)`, `x .= y`) | 25 | 64 | 12 | 0 | #2093 |
| 28 | named tuples | 19 | 64 | 11 | 0 | #2044 |
| 29 | a Vararg of a curly in a signature (`f(xs::Union{…}...)`) | 19 | 59 | 17 | 0 | #1048 |
| 30 | destructuring parameters (`f((a, b)) = …`) | 13 | 35 | 14 | 0 | #2079 |
| 31 | unclassified | 12 | 15 | 15 | 1 | — |
| 32 | `Float32` and `Float16` literals | 8 | 82 | 50 | 3 | #1523 |
| 33 | `@generated` functions | 7 | 22 | 11 | 0 | #2092 |
| 34 | `primitive type` | 4 | 15 | 10 | 0 | #1445 |
| 35 | supertype tests (`a >: T`) | 4 | 9 | 3 | 1 | #2521 |

Notes on some rows:

- **Foreign calls.** `ccall(…)` lowers to Julia's `foreigncall` (#2511, in this measurement's
  driver), but such statements still count as stopped: 447 of them would lower otherwise. The count
  stands until the inventory decides how to count a foreign call that lowers but can't run
  portably (#2083).
- **Qualified types in a signature** (`x::Base.T`) are still #2081's, though calls through a module
  path (`Base.f(x)`) are lifted.
- **Other method names** are names written by interpolation inside `@eval` (`$f(x) = …`). The gap
  never stops a statement first: `@eval` always comes before it.
- **Unclassified.** 15 statements are refused but hold no form a detector names, or only lifted
  ones. Four are new with the three gaps lifted at `7087fd688`, each a lifted form in a context
  that is still refused: `@nospecialize` beside an unnamed parameter (`Base_compiler.jl:137`) and
  in an inner constructor (`boot.jl:470` and `:623`), and a `const` whose value is a `do` block
  (`ryu/utils.jl:234`). The other 11: `abstract type AbstractTerminal <: Base.AbstractPipe` (a supertype through a module path)
  and `broadcast.jl:110`, `struct ArrayConflict <: AbstractArrayStyle{Any} end` (a supertype that is
  a curly: `struct A <: AbstractVector{Any} end` is refused, `struct A <: B end` lowers; #2541 found
  it, once `broadcast.jl`'s module body was split; #2560 gives these forms detectors);
  four whose refused part this method doesn't find (`asyncmap.jl:325`, `binaryplatforms.jl:222`,
  `gmp.jl:159`, `pair.jl:44`); and five that hold only lifted forms, so that something else in each
  is refused: `boot.jl:1195` and `:1196` (callable-object methods), `docs/core.jl:7` (an inner
  constructor), `errorshow.jl:1227` and `stat.jl:208`. Seven more were unclassified until #2532's
  detectors: the Vararg of a curly (`bitarray.jl:1878`, `multidimensional.jl:89`,
  `reshapedarray.jl:115`, `tuple.jl:428`), `>:` (`missing.jl:41`, `some.jl:27`) and `where` as an
  expression (`essentials.jl:513`).

### The greedy order in full

| Step | Gap lifted | Statements it frees | Statements that lower, of 14,335 | Files that lower in full, of 200 |
|---:|---|---:|---:|---:|
| 1 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 272 | 10,371 | 7 |
| 2 | `using`, `import`, `export`, `public` | 234 | 10,605 | 11 |
| 3 | other macro calls | 191 | 10,796 | 11 |
| 4 | docstrings | 157 | 10,953 | 12 |
| 5 | parametric types (`struct S{T}`, `abstract type A{T}`) | 144 | 11,097 | 12 |
| 6 | methods of another module's function (`Base.f(x) = …`) | 121 | 11,218 | 12 |
| 7 | parametric types in a signature (`x::Vector{T}`) | 142 | 11,360 | 14 |
| 8 | methods with `where` (static parameters) | 233 | 11,593 | 18 |
| 9 | type assertions and typed declarations (`x::T`) | 168 | 11,761 | 20 |
| 10 | keyword methods | 286 | 12,047 | 22 |
| 11 | splatting in calls (`f(xs...)`) | 258 | 12,305 | 23 |
| 12 | closures that capture variables | 179 | 12,484 | 25 |
| 13 | constructors with parameters (`T{S}(x) = …`) | 177 | 12,661 | 32 |
| 14 | `try` | 174 | 12,835 | 33 |
| 15 | indexed assignment (`a[i] = x`) | 167 | 13,002 | 39 |
| 16 | macro definitions | 119 | 13,121 | 41 |
| 17 | qualified types in a signature (`x::Base.T`) | 116 | 13,237 | 44 |
| 18 | quoted code (`:(…)`, `quote`) | 118 | 13,355 | 48 |
| 19 | string macros (`r"…"`, `big"…"`, …) | 116 | 13,471 | 49 |
| 20 | comprehensions and generators | 111 | 13,582 | 57 |
| 21 | array literals | 87 | 13,669 | 62 |
| 22 | computed types in a signature (`x::typeof(f)`) | 82 | 13,751 | 71 |
| 23 | `@eval` (code generation) | 79 | 13,830 | 77 |
| 24 | `Float32` and `Float16` literals | 79 | 13,909 | 81 |
| 25 | other method names | 71 | 13,980 | 90 |
| 26 | broadcast calls and assignments (`f.(x)`, `x .= y`) | 53 | 14,033 | 95 |
| 27 | named tuples | 55 | 14,088 | 103 |
| 28 | a Vararg of a curly in a signature (`f(xs::Union{…}...)`) | 52 | 14,140 | 114 |
| 29 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) | 50 | 14,190 | 128 |
| 30 | modules | 49 | 14,239 | 162 |
| 31 | destructuring parameters (`f((a, b)) = …`) | 35 | 14,274 | 174 |
| 32 | `@generated` functions | 22 | 14,296 | 181 |
| 33 | `primitive type` | 15 | 14,311 | 184 |
| 34 | supertype tests (`a >: T`) | 9 | 14,320 | 188 |

### Earlier measurements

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

| Gap | 2026-12-25 | 2026-12-26 | `cef8551ab` | `7087fd688` |
|---|---:|---:|---:|---:|
| parametric types in a signature (`x::Vector{T}`) | 2,192 | 2,192 | 1,574 | 869 |
| docstrings | 2,079 | 1,077 | 997 | 904 |
| unnamed parameters (`::Type{T}`) | 1,903 | lifted | lifted | lifted |
| annotation macros (`@inline`, `@inbounds`, `@_*_meta`, …) | 1,856 | 1,286 | 900 | lifted |
| methods with `where` (static parameters) | 1,836 | 1,836 | 2,008 | 846 |
| type assertions and typed declarations (`x::T`) | 1,381 | 1,312 | 963 | 827 |
| splatting in calls (`f(xs...)`) | 1,044 | 1,037 | 650 | 575 |
| calls of a parametric type (`Vector{T}(…)`) | 873 | lifted | lifted | lifted |
| calls through a module path (`Base.f(x)`) | 869 | lifted | lifted | lifted |
| `const` globals | 863 | 213 | 211 | lifted |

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
  order frees it too early. The 10 unclassified statements bound how often the detectors miss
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
| `base/abstractarray.jl` | 492 | 405 | 246 | methods with `where` (static parameters) |
| `base/abstractarraymath.jl` | 55 | 45 | 48 | docstrings |
| `base/abstractdict.jl` | 78 | 66 | 48 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `base/abstractset.jl` | 75 | 69 | 3 | methods with `where` (static parameters) |
| `base/accumulate.jl` | 27 | 17 | 44 | docstrings |
| `base/anyall.jl` | 14 | 12 | 117 | `@eval` (code generation) |
| `base/array.jl` | 277 | 201 | 17 | docstrings |
| `base/arraymath.jl` | 23 | 15 | 12 | methods with `where` (static parameters) |
| `base/arrayshow.jl` | 35 | 26 | 36 | docstrings |
| `base/asyncevent.jl` | 27 | 10 | 5 | docstrings |
| `base/asyncmap.jl` | 28 | 17 | 3 | `using`, `import`, `export`, `public` |
| `base/atomics.jl` | 41 | 25 | 3 | `using`, `import`, `export`, `public` |
| `base/baseext.jl` | 18 | 5 | 17 | methods with `where` (static parameters) |
| `base/binaryplatforms.jl` | 88 | 59 | 3 | modules |
| `base/bitarray.jl` | 194 | 173 | 7 | docstrings |
| `base/bitset.jl` | 58 | 53 | 13 | type assertions and typed declarations (`x::T`) |
| `base/bool.jl` | 42 | 41 | 3 | `using`, `import`, `export`, `public` |
| `base/boot.jl` | 389 | 305 | 217 | `using`, `import`, `export`, `public` |
| `base/broadcast.jl` | 363 | 283 | 3 | docstrings |
| `base/c.jl` | 27 | 9 | 5 | docstrings |
| `base/cartesian.jl` | 35 | 17 | 3 | modules |
| `base/channels.jl` | 45 | 22 | 3 | docstrings |
| `base/char.jl` | 77 | 66 | 3 | `using`, `import`, `export`, `public` |
| `base/checked.jl` | 71 | 65 | 5 | docstrings |
| `base/client.jl` | 74 | 52 | 34 | `try` |
| `base/cmd.jl` | 96 | 79 | 13 | parametric types in a signature (`x::Vector{T}`) |
| `base/cmem.jl` | 4 | 0 | 3 | docstrings |
| `base/combinatorics.jl` | 31 | 20 | 21 | parametric types in a signature (`x::Vector{T}`) |
| `base/complex.jl` | 169 | 160 | 3 | docstrings |
| `base/condition.jl` | 36 | 32 | 57 | docstrings |
| `base/coreio.jl` | 23 | 22 | 29 | parametric types in a signature (`x::Vector{T}`) |
| `base/coreir.jl` | 10 | 5 | 3 | methods of another module's function (`Base.f(x) = …`) |
| `base/cpuid.jl` | 25 | 14 | 3 | modules |
| `base/ctypes.jl` | 14 | 14 | — | loads |
| `base/deepcopy.jl` | 14 | 9 | 37 | parametric types in a signature (`x::Vector{T}`) |
| `base/deprecated.jl` | 76 | 27 | 22 | string macros (`r"…"`, `big"…"`, …) |
| `base/dict.jl` | 109 | 75 | 3 | methods with `where` (static parameters) |
| `base/div.jl` | 52 | 50 | 139 | parametric types in a signature (`x::Vector{T}`) |
| `base/docs/Docs.jl` | 86 | 48 | 3 | docstrings |
| `base/docs/basedocs.jl` | 198 | 130 | 4 | modules |
| `base/docs/bindings.jl` | 14 | 12 | 36 | quoted code (`:(…)`, `quote`) |
| `base/docs/core.jl` | 10 | 7 | 3 | modules |
| `base/docs/intrinsicsdocs.jl` | 29 | 29 | — | loads |
| `base/docs/utils.jl` | 18 | 5 | 5 | `using`, `import`, `export`, `public` |
| `base/download.jl` | 4 | 4 | — | loads |
| `base/env.jl` | 23 | 15 | 3 | other macro calls |
| `base/error.jl` | 27 | 11 | 42 | docstrings |
| `base/errorshow.jl` | 111 | 75 | 38 | qualified types in a signature (`x::Base.T`) |
| `base/essentials.jl` | 156 | 101 | 3 | `using`, `import`, `export`, `public` |
| `base/experimental.jl` | 40 | 9 | 3 | docstrings |
| `base/exports.jl` | 2 | 0 | 4 | `using`, `import`, `export`, `public` |
| `base/expr.jl` | 93 | 43 | 9 | docstrings |
| `base/fastmath.jl` | 64 | 35 | 26 | modules |
| `base/file.jl` | 113 | 49 | 5 | `using`, `import`, `export`, `public` |
| `base/filesystem.jl` | 81 | 53 | 103 | `using`, `import`, `export`, `public` |
| `base/flfrontend.jl` | 4 | 1 | 5 | parametric types in a signature (`x::Vector{T}`) |
| `base/float.jl` | 185 | 166 | 5 | `using`, `import`, `export`, `public` |
| `base/floatfuncs.jl` | 66 | 55 | 36 | `Float32` and `Float16` literals |
| `base/gcutils.jl` | 24 | 10 | 93 | methods with `where` (static parameters) |
| `base/generator.jl` | 34 | 31 | 3 | docstrings |
| `base/genericmemory.jl` | 53 | 42 | 62 | `using`, `import`, `export`, `public` |
| `base/gmp.jl` | 241 | 157 | 3 | modules |
| `base/hamt.jl` | 39 | 25 | 1 | modules |
| `base/hashing.jl` | 56 | 48 | 44 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/iddict.jl` | 27 | 12 | 3 | docstrings |
| `base/idset.jl` | 21 | 13 | 3 | docstrings |
| `base/indices.jl` | 116 | 106 | 3 | docstrings |
| `base/initdefs.jl` | 53 | 40 | 27 | docstrings |
| `base/int.jl` | 199 | 174 | 26 | splatting in calls (`f(xs...)`) |
| `base/intfuncs.jl` | 116 | 95 | 264 | splatting in calls (`f(xs...)`) |
| `base/io.jl` | 155 | 107 | 263 | keyword methods |
| `base/iobuffer.jl` | 78 | 60 | 33 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `base/iostream.jl` | 49 | 9 | 5 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/irrationals.jl` | 83 | 65 | 21 | docstrings |
| `base/iterators.jl` | 368 | 315 | 3 | docstrings |
| `base/libc.jl` | 71 | 27 | 3 | modules |
| `base/libdl.jl` | 53 | 29 | 3 | modules |
| `base/libuv.jl` | 47 | 26 | 8 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/linked_list.jl` | 22 | 17 | 3 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `base/linking.jl` | 38 | 25 | 2 | modules |
| `base/loading.jl` | 355 | 219 | 8 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/loading_cache.jl` | 18 | 8 | 30 | `try` |
| `base/lock.jl` | 63 | 25 | 5 | docstrings |
| `base/locks-mt.jl` | 12 | 2 | 3 | `using`, `import`, `export`, `public` |
| `base/logging/ConsoleLogger.jl` | 12 | 7 | 37 | keyword methods |
| `base/logging/logging.jl` | 80 | 53 | 3 | modules |
| `base/math.jl` | 117 | 91 | 3 | modules |
| `base/mathconstants.jl` | 27 | 3 | 3 | docstrings |
| `base/meta.jl` | 47 | 23 | 3 | docstrings |
| `base/methodshow.jl` | 32 | 15 | 6 | string macros (`r"…"`, `big"…"`, …) |
| `base/missing.jl` | 91 | 66 | 41 | supertype tests (`a >: T`) |
| `base/module.jl` | 7 | 5 | 16 | indexed assignment (`a[i] = x`) |
| `base/mpfr.jl` | 249 | 125 | 3 | modules |
| `base/multidimensional.jl` | 329 | 223 | 4 | modules |
| `base/multimedia.jl` | 51 | 34 | 3 | modules |
| `base/multinverses.jl` | 24 | 18 | 3 | modules |
| `base/namedtuple.jl` | 85 | 57 | 3 | `using`, `import`, `export`, `public` |
| `base/ntuple.jl` | 7 | 2 | 36 | methods with `where` (static parameters) |
| `base/number.jl` | 63 | 60 | 7 | methods with `where` (static parameters) |
| `base/opaque_closure.jl` | 5 | 0 | 3 | docstrings |
| `base/operators.jl` | 146 | 124 | 61 | `using`, `import`, `export`, `public` |
| `base/optimized_generics.jl` | 7 | 4 | 3 | modules |
| `base/options.jl` | 11 | 8 | 79 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/ordering.jl` | 37 | 27 | 3 | modules |
| `base/osinfo.jl` | 14 | 11 | 4 | `using`, `import`, `export`, `public` |
| `base/osutils.jl` | 1 | 0 | 3 | docstrings |
| `base/pair.jl` | 20 | 19 | 44 | unclassified |
| `base/parse.jl` | 33 | 26 | 37 | keyword methods |
| `base/parsers/Parsers.jl` | 11 | 7 | 3 | docstrings |
| `base/parsers/floats.jl` | 36 | 32 | 35 | parametric types in a signature (`x::Vector{T}`) |
| `base/parsers/ints.jl` | 16 | 10 | 10 | parametric types in a signature (`x::Vector{T}`) |
| `base/partr.jl` | 18 | 6 | 3 | modules |
| `base/path.jl` | 40 | 29 | 5 | `using`, `import`, `export`, `public` |
| `base/pcre.jl` | 38 | 16 | 5 | modules |
| `base/permuteddimsarray.jl` | 35 | 10 | 3 | modules |
| `base/pkgid.jl` | 8 | 5 | 12 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/pointer.jl` | 50 | 36 | 23 | methods with `where` (static parameters) |
| `base/precompilation.jl` | 144 | 68 | 1 | modules |
| `base/process.jl` | 93 | 59 | 49 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/promotion.jl` | 94 | 87 | 25 | qualified types in a signature (`x::Base.T`) |
| `base/public.jl` | 1 | 0 | 3 | `using`, `import`, `export`, `public` |
| `base/range.jl` | 278 | 218 | 14 | methods with `where` (static parameters) |
| `base/rational.jl` | 134 | 109 | 3 | docstrings |
| `base/rawbigfloats.jl` | 22 | 16 | 28 | closures that capture variables |
| `base/reduce.jl` | 137 | 98 | 65 | splatting in calls (`f(xs...)`) |
| `base/reducedim.jl` | 103 | 67 | 20 | methods with `where` (static parameters) |
| `base/reflection.jl` | 60 | 20 | 3 | docstrings |
| `base/refpointer.jl` | 38 | 31 | 3 | `using`, `import`, `export`, `public` |
| `base/refvalue.jl` | 7 | 6 | 5 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `base/regex.jl` | 81 | 62 | 70 | `try` |
| `base/reinterpretarray.jl` | 110 | 63 | 3 | docstrings |
| `base/reshapedarray.jl` | 125 | 107 | 3 | `using`, `import`, `export`, `public` |
| `base/rounding.jl` | 74 | 54 | 3 | modules |
| `base/runtime_internals.jl` | 232 | 151 | 5 | docstrings |
| `base/ryu/Ryu.jl` | 19 | 12 | 1 | modules |
| `base/ryu/exp.jl` | 1 | 0 | 1 | methods with `where` (static parameters) |
| `base/ryu/fixed.jl` | 1 | 0 | 1 | methods with `where` (static parameters) |
| `base/ryu/shortest.jl` | 2 | 0 | 1 | docstrings |
| `base/ryu/utils.jl` | 47 | 43 | 223 | `using`, `import`, `export`, `public` |
| `base/scopedvalues.jl` | 30 | 14 | 3 | modules |
| `base/secretbuffer.jl` | 30 | 25 | 3 | docstrings |
| `base/set.jl` | 101 | 70 | 3 | docstrings |
| `base/shell.jl` | 17 | 6 | 7 | docstrings |
| `base/show.jl` | 299 | 218 | 3 | `using`, `import`, `export`, `public` |
| `base/simdloop.jl` | 13 | 8 | 5 | modules |
| `base/slicearray.jl` | 23 | 13 | 1 | docstrings |
| `base/some.jl` | 24 | 20 | 3 | docstrings |
| `base/sort.jl` | 182 | 97 | 3 | modules |
| `base/special/cbrt.jl` | 6 | 4 | 103 | other macro calls |
| `base/special/exp.jl` | 80 | 44 | 7 | `Float32` and `Float16` literals |
| `base/special/hyperbolic.jl` | 35 | 17 | 23 | `Float32` and `Float16` literals |
| `base/special/log.jl` | 30 | 22 | 11 | `using`, `import`, `export`, `public` |
| `base/special/pow.jl` | 11 | 9 | 34 | methods with `where` (static parameters) |
| `base/special/rem2pi.jl` | 16 | 16 | — | loads |
| `base/special/rem_pio2.jl` | 7 | 7 | — | loads |
| `base/special/trig.jl` | 173 | 110 | 28 | methods with `where` (static parameters) |
| `base/stacktraces.jl` | 33 | 18 | 3 | docstrings |
| `base/stat.jl` | 51 | 38 | 5 | `using`, `import`, `export`, `public` |
| `base/stream.jl` | 148 | 90 | 3 | `using`, `import`, `export`, `public` |
| `base/strings/annotated.jl` | 81 | 63 | 6 | docstrings |
| `base/strings/annotated_io.jl` | 58 | 38 | 43 | comprehensions and generators |
| `base/strings/basic.jl` | 92 | 76 | 3 | `using`, `import`, `export`, `public` |
| `base/strings/cstring.jl` | 46 | 41 | 3 | `using`, `import`, `export`, `public` |
| `base/strings/io.jl` | 43 | 27 | 5 | docstrings |
| `base/strings/lazy.jl` | 14 | 11 | 1 | docstrings |
| `base/strings/search.jl` | 62 | 52 | 17 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) |
| `base/strings/string.jl` | 71 | 53 | 3 | docstrings |
| `base/strings/strings.jl` | 8 | 6 | 7 | `using`, `import`, `export`, `public` |
| `base/strings/stringview.jl` | 47 | 36 | 1 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) |
| `base/strings/substring.jl` | 54 | 41 | 49 | docstrings |
| `base/strings/unicode.jl` | 122 | 103 | 4 | modules |
| `base/strings/util.jl` | 105 | 69 | 3 | docstrings |
| `base/subarray.jl` | 158 | 141 | 3 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `base/summarysize.jl` | 16 | 9 | 12 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/syntax.jl` | 91 | 67 | 3 | type assertions and typed declarations (`x::T`) |
| `base/sysimg.jl` | 10 | 5 | 6 | `using`, `import`, `export`, `public` |
| `base/sysinfo.jl` | 47 | 24 | 9 | `using`, `import`, `export`, `public` |
| `base/task.jl` | 93 | 46 | 5 | methods of another module's function (`Base.f(x) = …`) |
| `base/terminfo.jl` | 28 | 18 | 8 | docstrings |
| `base/terminfo_data.jl` | 6 | 2 | 164 | string macros (`r"…"`, `big"…"`, …) |
| `base/threadcall.jl` | 6 | 4 | 6 | docstrings |
| `base/threadingconstructs.jl` | 42 | 15 | 3 | `using`, `import`, `export`, `public` |
| `base/threads.jl` | 4 | 3 | 3 | docstrings |
| `base/threads_overloads.jl` | 3 | 0 | 3 | docstrings |
| `base/timing.jl` | 44 | 12 | 82 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `base/toml/parser.jl` | 96 | 63 | 3 | `using`, `import`, `export`, `public` |
| `base/toml/printer.jl` | 35 | 14 | 3 | `using`, `import`, `export`, `public` |
| `base/toml/toml.jl` | 4 | 2 | 3 | docstrings |
| `base/traits.jl` | 27 | 27 | — | loads |
| `base/tuple.jl` | 153 | 131 | 3 | `using`, `import`, `export`, `public` |
| `base/twiceprecision.jl` | 115 | 83 | 9 | docstrings |
| `base/util.jl` | 45 | 14 | 51 | array literals |
| `base/uuid.jl` | 20 | 14 | 34 | methods of another module's function (`Base.f(x) = …`) |
| `base/version.jl` | 102 | 72 | 123 | methods of another module's function (`Base.f(x) = …`) |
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
reads (`trajectory.py --coverage`). After a change to the detectors alone, `measure ROOT --reuse`
keeps the outcomes and reads the forms again.

`ir T base` needs #2519's lower driver; before it, the driver ignores the word and lowers as
`Main`. `inventory.ts all stdlib` measures [the stdlib packages](stdlib-inventory.md) the same way.
The gap table's issue column is `lib/inventory.ts`'s `ISSUES`, and `LIFTED` holds the gaps whose forms
lower now. `inventory_split.jl`'s list of module names is the module tree of Julia 1.14's Base,
`Core` included. A call through any other dotted name counts as a call of a computed callee.
