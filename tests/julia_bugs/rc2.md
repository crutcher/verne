# Stored results for Julia 1.14.0-rc2

We chose public reports that failed on Julia 1.14.0-rc2 and have a safe example, a control and an independent reason. They say nothing about how often Julia is wrong.
Each pair shows the control → case. History covers the stock builds in README.md.

| Issue | Area | Stock history | Expected | Julia 1.14.0-rc2 (x86_64-linux-gnu) |
| --- | --- | --- | --- | --- |
| [#47](https://github.com/crutcher/verne/issues/47) An adjoint after a string literal | Strings and parsing | failed since 1.10.11 or earlier | 1 → 1 | wrong · 1 → 0 |
| [#370](https://github.com/crutcher/verne/issues/370) An adjoint after a suffixed adjoint | Strings and parsing | failed since 1.14.0-rc2 | true → true | wrong · true → false |
| [#537](https://github.com/crutcher/verne/issues/537) A closing parenthesis at byte one | Strings and parsing | failed since 1.14.0-rc2 | ParseError → ParseError | wrong · ParseError → AssertionError |
| [#540](https://github.com/crutcher/verne/issues/540) A tuple outside the proposed supertype | Types and dispatch | failed since 1.10.11 or earlier | (true, false) → false | wrong · (true, false) → true |
| [#598](https://github.com/crutcher/verne/issues/598) Two accepted subtype steps | Types and dispatch | failed since 1.14.0-rc2 | (true, true) → true | wrong · (true, true) → false |
| [#915](https://github.com/crutcher/verne/issues/915) A witness for a lower bound | Types and dispatch | failed since 1.14.0-rc2 | true → true | wrong · true → false |
| [#930](https://github.com/crutcher/verne/issues/930) One constructor argument by two routes | Types and dispatch | failed since 1.14.0-rc2 | true → true | wrong · true → false |
| [#936](https://github.com/crutcher/verne/issues/936) A shared local captured inside a loop | Scope and evaluation | failed since 1.14.0-rc2 | [1, 2, 3] → [3, 3, 3] | wrong · [1, 2, 3] → [1, 2, 3] |
| [#939](https://github.com/crutcher/verne/issues/939) A global assignment inside a macro | Scope and evaluation | failed since 1.14.0-rc2 | 1 → 1 | error · 1 · ERROR: LoadError: syntax: unhygienic global name &#96;a&#96; conflicts with an existing local variable |
| [#944](https://github.com/crutcher/verne/issues/944) A method tests its own type bound | Types and dispatch | failed since 1.14.0-rc2 | true → true | wrong · true → false |
| [#1012](https://github.com/crutcher/verne/issues/1012) Ordering π and NaN in both directions | Numbers | failed since 1.14.0-rc2 | (true, false) → (-1, 1) | wrong · (true, false) → (1, 1) |
| [#1138](https://github.com/crutcher/verne/issues/1138) Two tuple lengths one apart | Types and dispatch | failed since 1.10.11 or earlier | (true, false) → false | wrong · (true, false) → true |
| [#1147](https://github.com/crutcher/verne/issues/1147) One more alternative in a union | Types and dispatch | failed since 1.14.0-rc2 | (true, true) → true | wrong · (true, true) → false |
| [#2206](https://github.com/crutcher/verne/issues/2206) The sign of a product of positive zeros | Numbers | failed since 1.14.0-rc2 | false → false | wrong · false → true |
| [#2742](https://github.com/crutcher/verne/issues/2742) A union of a type with itself | Types and dispatch | failed since 1.14.0-rc2 | true → true | wrong · true → false |
| [#2753](https://github.com/crutcher/verne/issues/2753) An asymmetric pair in a vector | Types and dispatch | failed since 1.14.0-rc2 | (true, false) → 2 | wrong · (true, false) → 1 |
| [#2848](https://github.com/crutcher/verne/issues/2848) A mixed pair outside a diagonal type | Types and dispatch | failed since 1.14.0-rc2 | (true, false) → false | wrong · (true, false) → true |
| [#2849](https://github.com/crutcher/verne/issues/2849) Intersection of unsigned ranges | Ranges | failed since 1.10.11 or earlier | [7, 10] → [7, 10] | wrong · [7, 10] → [5, 8] |
| [#2850](https://github.com/crutcher/verne/issues/2850) Reading an unsigned range backwards | Ranges | failed since 1.10.11 or earlier | [12, 11, 10] → [12, 11, 10] | wrong · [12, 11, 10] → Int64[] |
| [#2857](https://github.com/crutcher/verne/issues/2857) Inserting negative zero before integer zero | Ranges | failed since 1.10.11 or earlier | 2:1 → 2:1 | wrong · 2:1 → 2:2 |
| [#2861](https://github.com/crutcher/verne/issues/2861) Sorting three empty columns | Collections | failed since 1.10.11 or earlier | (0, 3) → (0, 3) | error · (0, 3) · ERROR: LoadError: ArgumentError: step cannot be zero |
| [#2888](https://github.com/crutcher/verne/issues/2888) A closure writes before a tuple is built | Scope and evaluation | failed since 1.12.6 | 5 → 5 | wrong · 5 → 0 |
| [#2932](https://github.com/crutcher/verne/issues/2932) Membership in the empty type | Types and dispatch | failed since 1.10.11 or earlier | false → false | wrong · false → true |
| [#3035](https://github.com/crutcher/verne/issues/3035) Value of a chained assignment | Scope and evaluation | failed since 1.10.11 or earlier | (1, 2) → (1, 2) | wrong · (1, 2) → 1 |
| [#3039](https://github.com/crutcher/verne/issues/3039) Dividing by the smallest positive float | Numbers | failed since 1.10.11 or earlier | true → true | wrong · true → false |
| [#3043](https://github.com/crutcher/verne/issues/3043) An empty tuple in a type alias | Types and dispatch | failed since 1.10.11 or earlier | true → true | wrong · true → false |
| [#3046](https://github.com/crutcher/verne/issues/3046) An out-of-bounds index into packed bits | Collections | failed since 1.10.11 or earlier | false → false | wrong · false → true |
| [#3406](https://github.com/crutcher/verne/issues/3406) A substring as a source file name | Strings and parsing | failed since 1.14.0-rc2 | 2 → 2 | error · 2 · ERROR: LoadError: TypeError: in new, expected Union{Nothing, Symbol}, got a value of type SubString{String} |
| [#3430](https://github.com/crutcher/verne/issues/3430) Integer endpoints above 2^53 | Ranges | failed since 1.10.11 or earlier | (0, 4) → (0, 4) | wrong · (0, 4) → (-1, 3) |
| [#3445](https://github.com/crutcher/verne/issues/3445) A return type that names a captured argument | Scope and evaluation | failed since 1.14.0-rc2 | 7 → 7 | error · 7 · ERROR: LoadError: UndefVarError: &#96;x&#96; not defined in local scope |
| [#3489](https://github.com/crutcher/verne/issues/3489) Solving a one-element system with bytes | Linear algebra | failed since 1.14.0-rc2 | true → true | wrong · true → false |
| [#3490](https://github.com/crutcher/verne/issues/3490) Broadcasting over a diagonal and a real matrix | Linear algebra | failed since 1.14.0-rc2 | true → true | error · true · ERROR: LoadError: MethodError: no method matching *(::Int64, ::Nothing) |
| [#3574](https://github.com/crutcher/verne/issues/3574) A narrow column index in a band matrix | Linear algebra | failed since 1.14.0-rc2 | 7 → 7 | wrong · 7 → 0 |
| [#3577](https://github.com/crutcher/verne/issues/3577) Scalar left division of a complex number | Numbers | failed since 1.10.11 or earlier | true → true | wrong · true → false |
| [#3581](https://github.com/crutcher/verne/issues/3581) Finding a residue in a narrow range | Ranges | failed since 1.10.11 or earlier | -128 → -128 | wrong · -128 → -126 |
| [#3583](https://github.com/crutcher/verne/issues/3583) An assigned row outside a triangular matrix | Linear algebra | failed since 1.14.0-rc2 | false → false | wrong · false → true |
| [#3588](https://github.com/crutcher/verne/issues/3588) Dictionary equality in both directions | Collections | failed since 1.10.11 or earlier | false → false | wrong · false → true |
| [#3590](https://github.com/crutcher/verne/issues/3590) An exact power of two as a rational (64-bit) | Numbers | failed since 1.10.11 or earlier, error became wrong answer in 1.14.0-rc2 | -9223372036854775808//1 → -9223372036854775808//1 | wrong · -9223372036854775808//1 → -9223372036854775807//1 |
| [#3596](https://github.com/crutcher/verne/issues/3596) A keyword overwrites an earlier argument | Scope and evaluation | failed since 1.10.11 or earlier | (5, 2) → (5, 2) | wrong · (5, 2) → (2, 2) |
| [#3640](https://github.com/crutcher/verne/issues/3640) A quantile at probability one | Statistics | failed since 1.10.11 or earlier | true → true | wrong · true → false |
| [#3651](https://github.com/crutcher/verne/issues/3651) Variance of two unsigned bytes | Statistics | failed since 1.10.11 or earlier | true → true | wrong · true → false |
| [#3653](https://github.com/crutcher/verne/issues/3653) Expanding a singleton range in a sum | Ranges | failed since 1.10.11 or earlier | [2, 3] → [2, 3] | error · [2, 3] · ERROR: LoadError: DimensionMismatch: argument dimensions must match: length of r1 is 1, length of r2 is 2 |
| [#3655](https://github.com/crutcher/verne/issues/3655) The real diagonal of a Hermitian matrix | Linear algebra | failed since 1.10.11 or earlier | 1 + 0im → 1 + 0im | wrong · 1 + 0im → 1 + 2im |
| [#3661](https://github.com/crutcher/verne/issues/3661) Week number of the first Thursday | Dates | failed since 1.10.11 or earlier | 1 → 1 | wrong · 1 → 52 |
| [#3773](https://github.com/crutcher/verne/issues/3773) The one-norm of a single-pass iterator | Linear algebra | failed since 1.12.6 | true → true | wrong · true → false |
| [#3776](https://github.com/crutcher/verne/issues/3776) The largest eigenvalue of a triangular matrix | Linear algebra | failed since 1.14.0-rc2 | true → true | error · true · ERROR: LoadError: MethodError: no method matching eigvals(::UpperTriangular{Int64, Matrix{Int64}}; permute::Bool, scale::Bool, sortby::Nothing) |
| [#3783](https://github.com/crutcher/verne/issues/3783) Set difference on a stream of lines | Collections | failed since 1.10.11 or earlier | true → true | wrong · true → false |
| [#3787](https://github.com/crutcher/verne/issues/3787) The median along a range's only axis | Statistics | failed since 1.10.11 or earlier | true → true | error · true · ERROR: LoadError: CanonicalIndexError: setindex! not defined for UnitRange{Int64} |
| [#3799](https://github.com/crutcher/verne/issues/3799) A missing value in one column of a mean | Statistics | failed since 1.10.11 or earlier | true → true | error · true · ERROR: LoadError: InexactError: Int64(3.5) |
| [#3813](https://github.com/crutcher/verne/issues/3813) Eigenvalue keywords on a symmetric tridiagonal | Linear algebra | failed since 1.14.0-rc2 | true → true | error · true · ERROR: LoadError: MethodError: no method matching eigvals!(::SymTridiagonal{Float64, Vector{Float64}}; permute::Bool, scale::Bool) |

The 1.14 regressions passed on 1.13.5 and failed on 1.14.0-rc2.
Cases that changed from an exception to a silent wrong answer — 1 (#3590).

Julia 1.14.0-rc2 (x86_64-linux-gnu) — 0 right, 40 wrong, 10 errors, 0 timed out, 0 not for this platform

1.14 regressions (22 selected) — 0 right, 16 wrong, 6 errors, 0 timed out, 0 not for this platform

Age starts after the last observed pass in five stock builds. If none passed, the first build gives an upper bound on the start date.

| Area | Selected | 1.14 regressions | Julia 1.14.0-rc2 (x86_64-linux-gnu) |
| --- | --- | --- | --- |
| Collections | 4 | 0 | 3 wrong, 1 error |
| Dates | 1 | 0 | 1 wrong |
| Linear algebra | 8 | 6 | 5 wrong, 3 errors |
| Numbers | 5 | 2 | 5 wrong |
| Ranges | 6 | 0 | 5 wrong, 1 error |
| Scope and evaluation | 6 | 3 | 4 wrong, 2 errors |
| Statistics | 4 | 0 | 2 wrong, 2 errors |
| Strings and parsing | 4 | 3 | 3 wrong, 1 error |
| Types and dispatch | 12 | 8 | 12 wrong |

| Failing since | Selected | 1.14 regressions | Julia 1.14.0-rc2 (x86_64-linux-gnu) |
| --- | --- | --- | --- |
| 1.14.0-rc2 | 22 | 22 | 16 wrong, 6 errors |
| 1.12.6 | 2 | 0 | 2 wrong |
| 1.10.11 or earlier | 26 | 0 | 22 wrong, 4 errors |
