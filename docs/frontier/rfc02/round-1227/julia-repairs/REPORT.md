# Three repairs in Julia 1.14.0-rc2

***Ran.*** Julia's new reflection check found **262 definite property
reads on type objects in stock Base and zero after the rebuild**.
It still lists 22 calls for review. This is a regression check, with
no claim of a proof.

The local Julia branch is `verne/1.14.0-rc2-library`, from `ca0c5c992f`
through `86a419c312`. Repeat the checks from this worktree.

```sh
nice -n 19 bash docs/frontier/rfc02/round-1227/julia-repairs/check.sh "$EVAL_WORK/julia"
```

***Ran.*** Append `"$HOME/.local/opt/julia-1.14.0-rc2/bin/julia"` for
the baseline. Both executables use the scanner from the patched tree.

| Probe | Stock | Rebuilt |
|---|---:|---:|
| Reflection or display operations reaching a user property | 21/21 | 0/21 |
| Differences from views indexed by Int | 184/380 | 0/380 |
| Local renamings changing dispatch, each lowerer | 5/5 | 0/5 |

## Type fields · #3130

***Ran.*** In the original example, stock `fieldcount` called the user
method four times with `--compile=min` and zero times under ordinary
compilation. The rebuilt version made zero calls in both modes.
`Circle.name` still returned `"circle"`. Now `ismutable(Circle())`
returns `false` and `eltype(Tuple{Circle,Int})` returns `Any`.

***Read.*** Use the builtin `getfield` for a type's own fields. Check
inferred calls just after local guards narrow the receiver and before
inlining can erase the call (`Compiler/src/optimize.jl:1115-1118`).
The test rejects definite reads and inference failures. It requires
ordinary property calls as a control (`test/type_properties.jl:8-67`,
`test/reflection.jl:11-20,220-247`).
In `T.name.wrapper`, only the first read targets a type. The second
reads a `Core.TypeName` (`src/jltypes.c:3612-3615`, `base/promotion.jl:129-134`).

***Ran.*** All 485 candidate signatures in rebuilt Base yielded code.
The check counts recognizable `getproperty` calls with literal field
names of DataType, UnionAll and Union. It skips generated methods,
top-level code and dynamic names. Reviewing the original 39 uncertain
calls caught real ones including `_fieldnames`
(`base/runtime_internals.jl:237-246`).

## Text · #3151

***Read.*** Forcing all indices to Int would exclude valid offsets.
Start with the vector's bounds and allow arithmetic to promote them.
Clip even a chunk whose end wrapped. Convert counts to Int at
`StringView`'s `ncodeunits` and at hex allocation
(`base/strings/string.jl:417,444-476`, `stringview.jl:86,141`, `util.jl:1237`).

***Ran.*** Three bytes ending at `typemax(Int)` gave a bounds error on
stock rc2 with bounds checking on. See `PROPOSALS.md` for the program.
The patch passed 2,752 index checks and 3,780 comparisons with the same
UTF-8 table used byte by byte. The sample covers 38 operations on five
inputs with UInt and Int128 indices. It normalizes strings and code
units and compares exceptions by type.

## Defaults · #3142

***Read.*** I chose **(2, 2)**. One positional default per dispatch lets
the next method bind T even through `S<:AbstractVector{T}`. A more
specific method can win even for independent defaults. Both keyword
paths use nested scopes. See `JuliaLowering/src/desugaring.jl:2420-2446,2662-2682,2747-2855`
and `src/julia-syntax.scm:508-640,662-690`.

***Read.*** This **changes the language**. I updated the expansion in
`doc/src/manual/methods.md:894-918` and separated quoted key lookup
from intermediate dispatch in `test/syntax.jl:4680-4690`.

***Ran.*** In `docs/frontier/rfc02/round-1227/julia-repairs/scope.jl`, a fallback becomes a MethodError
because a partial call must match. A local in one positional default
no longer carries over. In `docs/frontier/rfc02/round-1227/julia-repairs/annotation.jl`, renaming a local
still breaks a keyword call. Resolve bindings in type annotations next
(`desugaring.jl:30-49,2420-2446,2807`).

***Read.*** A separate bug hid behind the name search. The old
`BitVector(undef, n)` only cleared its final word
(`base/bitarray.jl:35-37`). The patch starts every parameter unused.
A regression test crosses the word boundary with 65 parameters
(`JuliaLowering/test/functions.jl:350-358`).

## Test coverage

***Ran.*** Julia's combined driver passed **10,053,440** checks, with
79 marked broken and no failures or errors. The selection was strings,
reflection, core, syntax, keywordargs and JuliaLowering. The first run
timed out. The repeat with warm caches and four workers succeeded.
Commands are in `docs/frontier/rfc02/round-1227/julia-repairs/README.md`.

***Ran.*** Offset arrays, tuples and display also passed separately.
With flisp forced, both builds had the same 10 syntax failures and four
errors. Both failed the same 16 stack trace checks at `-O0`. All 593
error display tests passed at `-O2` on the rebuild.
