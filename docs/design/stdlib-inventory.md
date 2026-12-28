# The stdlib inventory: how far Julia 1.14's `stdlib/` gets through Verne

The issue is #2541, which asked for the coverage map of Julia's own code on the trajectory console.
This page is the [Base inventory](base-inventory.md)'s measurement, made of every package of the
reference Julia's `stdlib/`, 1.14.0-rc1 (commit `31c5bbd047`): which of each file's
top-level statements lower, and which gaps stop the rest. Coverage here means *statements that
lower*: nothing runs Base yet, so nothing measures what runs.

Measured on 2026-12-26 with Verne at `7087fd688`, the same driver and detectors as the Base
inventory, by `tools/python/inventory.py all stdlib` (#2678; [earlier measurements](#earlier-measurements)). The [commands below](#regenerating-the-tables)
regenerate every table.

## What is measured

Each package's `src/`, every `.jl` file under it, as its own module tree. Tests, docs and
precompile scripts are not measured.

- **In-tree packages** (47): the packages whose code is in the Julia repository's `stdlib/`
  (Dates, Printf, Random, Markdown, REPL, Logging, LibGit2, …, and 24 `_jll` wrappers), taken
  from the checkout at the reference commit.
- **External packages** (16): the packages that `stdlib/` names only by a `NAME.version` file
  (LinearAlgebra, SparseArrays, Statistics, Pkg, Downloads, …), shallow-cloned from their public
  repositories at the commit each file pins, into `build/inventory/cache/`. Each pinned `src/` is
  the same as the copy the reference Julia ships in `share/julia/stdlib/v1.14`.
- **Not measured**: none; every package with a `src/` is measured.

**Lowered as `Main`.** Julia loads each package as a module of its own, but Verne's lowering
(`lower::in_module`, #2449) knows only `Base` and `Main`; there is no module word for a package. So
each statement is lowered as `Main`'s code (`ir T`), where a package's own macros and names don't
resolve as they would inside it. The detectors are Base's (`inventory_split.jl`'s module list is
Base's module tree), so a call through a package's own module path counts as a call of a computed
callee, which is lifted.

## Summary

- **Parse.** 287 files; all parse with no error, through Verne's syntax driver.
- **Lower.** Of the 17,445 top-level statements, 10,317 (59%) lower with no refused part (8,608, 49%,
  at `cef8551ab`). In-tree packages: 3,024 of 5,201 (58%); external ones: 7,293 of 12,244 (60%); the
  `_jll` wrappers alone: 318 of 433 (73%). 12 files lower in full, 16 lower nothing, and 179 lower
  half or more.
- **The largest packages**: LinearAlgebra 62% of 3,760; SparseArrays 75% of 3,225; LibCURL 48% of
  2,545; Pkg 45% of 1,436; REPL 62% of 1,067; LibGit2 46% of 747; Dates 65% of 741; Random 71% of
  465.
- **Where files stop.** A file's first stop is its first statement, in source order, that doesn't
  lower: docstrings for 83 files, modules for 67 files, `using`, `import`, `export`, `public` for 23
  files, parametric types (`struct S{T}`) for 14 files, other macro calls for 13.
- **Unclassified.** 37 statements are refused with no detected gap (the Base inventory has 15).
  18 of them are new with the lifting of annotation macros at `7087fd688`: methods under
  `@propagate_inbounds` or `@constprop` written bare (LinearAlgebra's `adjtrans.jl`, `diagonal.jl`,
  `symmetric.jl`, `triangular.jl`), which resolve in Base's own code but not here, where each
  statement is lowered as `Main`'s and the package's `import Base: @propagate_inbounds` is itself
  refused. The other 19 are as before: forms Base's probes didn't test, a supertype that is a
  curly or a module path (`struct S <: Broadcast.AbstractArrayStyle{1} end`, 4), a struct whose
  inner constructor is refused in its body (5), a `let` block that defines a global method (3), and
  bodies whose refused part no detector names (7). They are listed by `inventory.ts analyze
  stdlib`; #2560 gives them detectors.

### The ten gaps that stop the most files

"Statements it stops first" counts the statements in which this gap is the first one met in reading
order. The full table is [below](#every-gap).

| # | Gap | Files it stops | Statements it stops | Statements it stops first | Files it stops first | Issue |
|---:|---|---:|---:|---:|---:|---|
| 1 | type assertions and typed declarations (`x::T`) | 191 | 1085 | 29 | 1 | #2080 |
| 2 | other macro calls | 185 | 1285 | 451 | 13 | #1448 |
| 3 | parametric types in a signature (`x::Vector{T}`) | 167 | 1493 | 308 | 11 | #2088 |
| 4 | docstrings | 166 | 886 | 844 | 83 | #2076 |
| 5 | indexed assignment (`a[i] = x`) | 141 | 561 | 46 | 0 | #2090 |
| 6 | keyword methods | 133 | 1046 | 595 | 10 | #1851 |
| 7 | `using`, `import`, `export`, `public` | 132 | 1946 | 1840 | 23 | #1998 (survey) |
| 8 | methods of another module's function (`Base.f(x) = …`) | 127 | 879 | 698 | 12 | #2082 |
| 9 | splatting in calls (`f(xs...)`) | 124 | 683 | 22 | 0 | #2084 |
| 10 | closures that capture variables | 120 | 540 | 141 | 1 | #1658 |

Lifting gaps greedily, each step taking the gap that makes the most statements lower in full:

| Step | Gap lifted | Statements it frees | Statements that lower, of 17,445 | Files that lower in full, of 287 |
|---:|---|---:|---:|---:|
| 1 | `using`, `import`, `export`, `public` | 1839 | 12,156 | 14 |
| 2 | methods of another module's function (`Base.f(x) = …`) | 389 | 12,545 | 15 |
| 3 | other macro calls | 260 | 12,805 | 19 |
| 4 | parametric types in a signature (`x::Vector{T}`) | 189 | 12,994 | 20 |
| 5 | methods with `where` (static parameters) | 179 | 13,173 | 21 |

Five gaps take lowering from 59% to 76% of the stdlib's statements; 26 files load in full after ten,
and 268 after all 33.

## Every package

"Source" is `in-tree`, or the pinned commit of an external package. "%" is the share of its
statements that lower.

| Package | Source | Files | Statements | Lower | % | Files that lower in full |
|---|---|---:|---:|---:|---:|---:|
| ArgTools | [`9000f38a8f`](https://github.com/JuliaIO/ArgTools.jl/tree/9000f38a8f3d36bcf85b58e2052040ec6265c558) | 1 | 30 | 11 | 37% | 0 |
| Artifacts | in-tree | 1 | 58 | 25 | 43% | 0 |
| Base64 | in-tree | 4 | 53 | 25 | 47% | 0 |
| CompilerSupportLibraries_jll | in-tree | 1 | 27 | 20 | 74% | 0 |
| CRC32c | in-tree | 1 | 10 | 6 | 60% | 0 |
| Dates | in-tree | 13 | 741 | 481 | 65% | 0 |
| DelimitedFiles | [`9614b48b24`](https://github.com/JuliaData/DelimitedFiles.jl/tree/9614b48b2450e766cc25cc20dc14c51276d3a373) | 1 | 52 | 24 | 46% | 0 |
| Distributed | [`cc64b379c1`](https://github.com/JuliaLang/Distributed.jl/tree/cc64b379c17a26ab83795930f41ca54bf4d4224b) | 11 | 402 | 210 | 52% | 1 |
| Downloads | [`dd25dc029d`](https://github.com/JuliaLang/Downloads.jl/tree/dd25dc029dbd9bd4afccc27718c5348f24e8a970) | 6 | 149 | 82 | 55% | 0 |
| dSFMT_jll | in-tree | 1 | 15 | 12 | 80% | 0 |
| FileWatching | in-tree | 2 | 97 | 34 | 35% | 0 |
| Future | in-tree | 1 | 6 | 4 | 67% | 0 |
| GMP_jll | in-tree | 1 | 19 | 14 | 74% | 0 |
| InteractiveUtils | in-tree | 5 | 141 | 43 | 30% | 0 |
| JuliaSyntaxHighlighting | [`dae5817ad3`](https://github.com/JuliaLang/JuliaSyntaxHighlighting.jl/tree/dae5817ad3ab9a90d8912153eb665022cb777a92) | 1 | 32 | 11 | 34% | 0 |
| LazyArtifacts | [`bdb8ac40a1`](https://github.com/JuliaPackaging/LazyArtifacts.jl/tree/bdb8ac40a19c45aae550b79993222ce5e2e14ecf) | 1 | 6 | 2 | 33% | 0 |
| libblastrampoline_jll | in-tree | 1 | 20 | 16 | 80% | 0 |
| LibCURL | [`b16e4d0c99`](https://github.com/JuliaWeb/LibCURL.jl/tree/b16e4d0c99b0399094da7fa4563ec075b634ef9a) | 6 | 2,545 | 1,215 | 48% | 2 |
| LibCURL_jll | in-tree | 1 | 17 | 11 | 65% | 0 |
| Libdl | in-tree | 1 | 4 | 0 | 0% | 0 |
| LibGit2 | in-tree | 25 | 747 | 344 | 46% | 0 |
| LibGit2_jll | in-tree | 1 | 17 | 11 | 65% | 0 |
| libLLVM_jll | in-tree | 1 | 16 | 11 | 69% | 0 |
| libpicosat_jll | in-tree | 1 | 15 | 12 | 80% | 0 |
| LibSSH2_jll | in-tree | 1 | 18 | 11 | 61% | 0 |
| LibUnwind_jll | in-tree | 1 | 17 | 10 | 59% | 0 |
| LibUV_jll | in-tree | 1 | 3 | 1 | 33% | 0 |
| LinearAlgebra | [`39f5b3e059`](https://github.com/JuliaLang/LinearAlgebra.jl/tree/39f5b3e0599fafa7615bac0e15934682cc5ca27b) | 35 | 3,760 | 2,328 | 62% | 2 |
| LLD_jll | in-tree | 1 | 20 | 14 | 70% | 0 |
| LLVMLibUnwind_jll | in-tree | 1 | 15 | 11 | 73% | 0 |
| Logging | in-tree | 1 | 4 | 0 | 0% | 0 |
| Markdown | in-tree | 20 | 406 | 236 | 58% | 1 |
| Mmap | in-tree | 1 | 47 | 18 | 38% | 0 |
| MozillaCACerts_jll | in-tree | 1 | 13 | 11 | 85% | 0 |
| MPFR_jll | in-tree | 1 | 15 | 10 | 67% | 0 |
| NetworkOptions | [`7034c55dbf`](https://github.com/JuliaLang/NetworkOptions.jl/tree/7034c55dbf52ee959cabd63bcbe656df658f5bda) | 4 | 35 | 21 | 60% | 0 |
| nghttp2_jll | in-tree | 1 | 15 | 10 | 67% | 0 |
| OpenBLAS_jll | in-tree | 1 | 16 | 12 | 75% | 0 |
| OpenLibm_jll | in-tree | 1 | 15 | 10 | 67% | 0 |
| OpenSSL_jll | in-tree | 1 | 18 | 15 | 83% | 0 |
| p7zip_jll | in-tree | 1 | 17 | 12 | 71% | 0 |
| PCRE2_jll | in-tree | 1 | 15 | 12 | 80% | 0 |
| Pkg | [`9b2dc8e5eb`](https://github.com/JuliaLang/Pkg.jl/tree/9b2dc8e5eb2c6c6f9a934f95c67887d0ad6a21dc) | 31 | 1,436 | 650 | 45% | 0 |
| Printf | in-tree | 1 | 65 | 44 | 68% | 0 |
| Profile | in-tree | 4 | 154 | 68 | 44% | 1 |
| Random | in-tree | 9 | 465 | 328 | 71% | 0 |
| REPL | in-tree | 24 | 1,067 | 660 | 62% | 2 |
| Serialization | in-tree | 1 | 195 | 144 | 74% | 0 |
| SHA | [`b1aa926a09`](https://github.com/JuliaCrypto/SHA.jl/tree/b1aa926a09b6ecfbf293ff243496d9614b1e2768) | 10 | 173 | 134 | 77% | 3 |
| SharedArrays | in-tree | 1 | 85 | 34 | 40% | 0 |
| Sockets | in-tree | 4 | 129 | 70 | 54% | 0 |
| SparseArrays | [`cd09cc1931`](https://github.com/JuliaSparse/SparseArrays.jl/tree/cd09cc19318c595878e1b611a28495d1e68a8553) | 17 | 3,225 | 2,404 | 75% | 0 |
| Statistics | [`59c5fece0f`](https://github.com/JuliaStats/Statistics.jl/tree/59c5fece0f641364caf14f91e7d18afc3b33403d) | 1 | 111 | 55 | 50% | 0 |
| StyledStrings | [`41c13c298e`](https://github.com/JuliaLang/StyledStrings.jl/tree/41c13c298edbc4e8ba4234bbae599e06c8283791) | 7 | 171 | 86 | 50% | 0 |
| SuiteSparse | [`e8285dd13a`](https://github.com/JuliaSparse/SuiteSparse.jl/tree/e8285dd13a6d5b5cf52d8124793fc4d622d07554) | 1 | 8 | 6 | 75% | 0 |
| SuiteSparse_jll | in-tree | 1 | 50 | 44 | 88% | 0 |
| Tar | [`b10b88de8c`](https://github.com/JuliaIO/Tar.jl/tree/b10b88de8c6dedd373b30f191a0d25537a9666a5) | 4 | 109 | 54 | 50% | 0 |
| Test | in-tree | 3 | 223 | 113 | 51% | 0 |
| TOML | in-tree | 2 | 36 | 9 | 25% | 0 |
| Unicode | in-tree | 1 | 19 | 9 | 47% | 0 |
| UUIDs | in-tree | 1 | 16 | 11 | 69% | 0 |
| Zlib_jll | in-tree | 1 | 15 | 12 | 80% | 0 |
| Zstd_jll | in-tree | 1 | 25 | 16 | 64% | 0 |

## Every gap

Ordered by the files each stops; the issues are the Base inventory's.

| # | Gap | Files it stops | Statements it stops | Statements it stops first | Files it stops first | Issue |
|---:|---|---:|---:|---:|---:|---|
| 1 | type assertions and typed declarations (`x::T`) | 191 | 1085 | 29 | 1 | #2080 |
| 2 | other macro calls | 185 | 1285 | 451 | 13 | #1448 |
| 3 | parametric types in a signature (`x::Vector{T}`) | 167 | 1493 | 308 | 11 | #2088 |
| 4 | docstrings | 166 | 886 | 844 | 83 | #2076 |
| 5 | indexed assignment (`a[i] = x`) | 141 | 561 | 46 | 0 | #2090 |
| 6 | keyword methods | 133 | 1046 | 595 | 10 | #1851 |
| 7 | `using`, `import`, `export`, `public` | 132 | 1946 | 1840 | 23 | #1998 (survey) |
| 8 | methods of another module's function (`Base.f(x) = …`) | 127 | 879 | 698 | 12 | #2082 |
| 9 | splatting in calls (`f(xs...)`) | 124 | 683 | 22 | 0 | #2084 |
| 10 | closures that capture variables | 120 | 540 | 141 | 1 | #1658 |
| 11 | string macros (`r"…"`, `big"…"`, …) | 107 | 491 | 191 | 6 | #1448 |
| 12 | modules | 105 | 108 | 71 | 67 | #1998 (survey) |
| 13 | methods with `where` (static parameters) | 104 | 959 | 786 | 5 | #1519 |
| 14 | array literals | 100 | 296 | 91 | 4 | #1996 (survey) |
| 15 | `try` | 85 | 351 | 96 | 3 | #2091 |
| 16 | quoted code (`:(…)`, `quote`) | 76 | 339 | 30 | 0 | #1447 |
| 17 | comprehensions and generators | 74 | 261 | 58 | 2 | #1996 (survey) |
| 18 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 64 | 516 | 129 | 2 | #2083 |
| 19 | parametric types (`struct S{T}`, `abstract type A{T}`) | 62 | 223 | 141 | 14 | #1702 |
| 20 | broadcast calls and assignments (`f.(x)`, `x .= y`) | 60 | 205 | 51 | 1 | #2093 |
| 21 | `@eval` (code generation) | 58 | 257 | 201 | 5 | #1447 |
| 22 | qualified types in a signature (`x::Base.T`) | 53 | 190 | 94 | 1 | #2081 |
| 23 | computed types in a signature (`x::typeof(f)`) | 52 | 156 | 19 | 2 | #2088 |
| 24 | constructors with parameters (`T{S}(x) = …`) | 48 | 283 | 3 | 1 | #1237 |
| 25 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) | 45 | 128 | 28 | 1 | #2450 |
| 26 | named tuples | 32 | 84 | 23 | 1 | #2044 |
| 27 | other method names | 31 | 65 | 0 | 0 | #1447 |
| 28 | macro definitions | 30 | 76 | 27 | 3 | #1448 |
| 29 | adjoint (`x'`) | 25 | 130 | 41 | 1 | none filed |
| 30 | destructuring parameters (`f((a, b)) = …`) | 20 | 40 | 10 | 0 | #2079 |
| 31 | unclassified | 19 | 37 | 37 | 2 | — |
| 32 | a Vararg of a curly in a signature (`f(xs::Union{…}...)`) | 10 | 52 | 23 | 0 | #1048 |
| 33 | `@generated` functions | 4 | 7 | 4 | 0 | #2092 |
| 34 | supertype tests (`a >: T`) | 1 | 2 | 0 | 0 | #2521 |

### The gaps that stop the most statements alone

| # | Gap | Statements it stops alone | Statements it stops in all | Issue |
|---:|---|---:|---:|---|
| 1 | `using`, `import`, `export`, `public` | 1839 | 1946 | #1998 (survey) |
| 2 | methods of another module's function (`Base.f(x) = …`) | 389 | 879 | #2082 |
| 3 | other macro calls | 248 | 1285 | #1448 |
| 4 | string macros (`r"…"`, `big"…"`, …) | 147 | 491 | #1448 |
| 5 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 110 | 516 | #2083 |
| 6 | closures that capture variables | 98 | 540 | #1658 |
| 7 | parametric types (`struct S{T}`, `abstract type A{T}`) | 83 | 223 | #1702 |
| 8 | qualified types in a signature (`x::Base.T`) | 67 | 190 | #2081 |
| 9 | parametric types in a signature (`x::Vector{T}`) | 63 | 1493 | #2088 |
| 10 | array literals | 61 | 296 | #1996 (survey) |
| 11 | `try` | 59 | 351 | #2091 |
| 12 | comprehensions and generators | 40 | 261 | #1996 (survey) |
| 13 | broadcast calls and assignments (`f.(x)`, `x .= y`) | 40 | 205 | #2093 |
| 14 | adjoint (`x'`) | 35 | 130 | none filed |
| 15 | methods with `where` (static parameters) | 33 | 959 | #1519 |
| 16 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) | 27 | 128 | #2450 |
| 17 | keyword methods | 26 | 1046 | #1851 |
| 18 | indexed assignment (`a[i] = x`) | 12 | 561 | #2090 |
| 19 | computed types in a signature (`x::typeof(f)`) | 12 | 156 | #2088 |
| 20 | named tuples | 12 | 84 | #2044 |
| 21 | splatting in calls (`f(xs...)`) | 11 | 683 | #2084 |
| 22 | docstrings | 9 | 886 | #2076 |
| 23 | type assertions and typed declarations (`x::T`) | 6 | 1085 | #2080 |
| 24 | macro definitions | 4 | 76 | #1448 |
| 25 | destructuring parameters (`f((a, b)) = …`) | 4 | 40 | #2079 |
| 26 | quoted code (`:(…)`, `quote`) | 3 | 339 | #1447 |
| 27 | constructors with parameters (`T{S}(x) = …`) | 2 | 283 | #1237 |
| 28 | modules | 2 | 108 | #1998 (survey) |
| 29 | a Vararg of a curly in a signature (`f(xs::Union{…}...)`) | 1 | 52 | #1048 |
| 30 | `@eval` (code generation) | 0 | 257 | #1447 |
| 31 | other method names | 0 | 65 | #1447 |
| 32 | `@generated` functions | 0 | 7 | #2092 |
| 33 | supertype tests (`a >: T`) | 0 | 2 | #2521 |

### The greedy order in full

| Step | Gap lifted | Statements it frees | Statements that lower, of 17,445 | Files that lower in full, of 287 |
|---:|---|---:|---:|---:|
| 1 | `using`, `import`, `export`, `public` | 1839 | 12,156 | 14 |
| 2 | methods of another module's function (`Base.f(x) = …`) | 389 | 12,545 | 15 |
| 3 | other macro calls | 260 | 12,805 | 19 |
| 4 | parametric types in a signature (`x::Vector{T}`) | 189 | 12,994 | 20 |
| 5 | methods with `where` (static parameters) | 179 | 13,173 | 21 |
| 6 | string macros (`r"…"`, `big"…"`, …) | 192 | 13,365 | 21 |
| 7 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 183 | 13,548 | 21 |
| 8 | docstrings | 216 | 13,764 | 24 |
| 9 | closures that capture variables | 198 | 13,962 | 26 |
| 10 | indexed assignment (`a[i] = x`) | 179 | 14,141 | 26 |
| 11 | type assertions and typed declarations (`x::T`) | 197 | 14,338 | 31 |
| 12 | keyword methods | 496 | 14,834 | 37 |
| 13 | splatting in calls (`f(xs...)`) | 388 | 15,222 | 40 |
| 14 | `try` | 241 | 15,463 | 50 |
| 15 | constructors with parameters (`T{S}(x) = …`) | 221 | 15,684 | 52 |
| 16 | array literals | 181 | 15,865 | 65 |
| 17 | comprehensions and generators | 188 | 16,053 | 70 |
| 18 | parametric types (`struct S{T}`, `abstract type A{T}`) | 175 | 16,228 | 77 |
| 19 | qualified types in a signature (`x::Base.T`) | 152 | 16,380 | 80 |
| 20 | broadcast calls and assignments (`f.(x)`, `x .= y`) | 143 | 16,523 | 88 |
| 21 | adjoint (`x'`) | 123 | 16,646 | 89 |
| 22 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) | 99 | 16,745 | 99 |
| 23 | modules | 68 | 16,813 | 163 |
| 24 | named tuples | 62 | 16,875 | 168 |
| 25 | computed types in a signature (`x::typeof(f)`) | 62 | 16,937 | 179 |
| 26 | quoted code (`:(…)`, `quote`) | 54 | 16,991 | 181 |
| 27 | `@eval` (code generation) | 185 | 17,176 | 202 |
| 28 | macro definitions | 71 | 17,247 | 220 |
| 29 | other method names | 61 | 17,308 | 238 |
| 30 | a Vararg of a curly in a signature (`f(xs::Union{…}...)`) | 51 | 17,359 | 245 |
| 31 | destructuring parameters (`f((a, b)) = …`) | 40 | 17,399 | 263 |
| 32 | `@generated` functions | 7 | 17,406 | 267 |
| 33 | supertype tests (`a >: T`) | 2 | 17,408 | 268 |

## Every file

"Lower" counts the statements that lower. "First stop" is the line of the first statement that
doesn't, and "its gap" is that statement's first gap.

| File | Statements | Lower | First stop (line) | Its gap |
|---|---:|---:|---:|---|
| `stdlib/ArgTools/src/ArgTools.jl` | 30 | 11 | 1 | modules |
| `stdlib/Artifacts/src/Artifacts.jl` | 58 | 25 | 3 | docstrings |
| `stdlib/Base64/src/Base64.jl` | 10 | 5 | 3 | docstrings |
| `stdlib/Base64/src/buffer.jl` | 10 | 6 | 4 | type assertions and typed declarations (`x::T`) |
| `stdlib/Base64/src/decode.jl` | 20 | 11 | 14 | docstrings |
| `stdlib/Base64/src/encode.jl` | 13 | 3 | 4 | comprehensions and generators |
| `stdlib/CRC32c/src/CRC32c.jl` | 10 | 6 | 3 | docstrings |
| `stdlib/CompilerSupportLibraries_jll/src/CompilerSupportLibraries_jll.jl` | 27 | 20 | 5 | modules |
| `stdlib/Dates/src/Dates.jl` | 18 | 12 | 3 | docstrings |
| `stdlib/Dates/src/accessors.jl` | 56 | 51 | 171 | `@eval` (code generation) |
| `stdlib/Dates/src/adjusters.jl` | 75 | 23 | 4 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/Dates/src/arithmetic.jl` | 41 | 38 | 96 | `@eval` (code generation) |
| `stdlib/Dates/src/conversions.jl` | 45 | 33 | 28 | docstrings |
| `stdlib/Dates/src/deprecated.jl` | 14 | 9 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/Dates/src/io.jl` | 88 | 47 | 44 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/Dates/src/parse.jl` | 15 | 8 | 8 | qualified types in a signature (`x::Base.T`) |
| `stdlib/Dates/src/periods.jl` | 123 | 89 | 15 | `@eval` (code generation) |
| `stdlib/Dates/src/query.jl` | 68 | 54 | 55 | array literals |
| `stdlib/Dates/src/ranges.jl` | 23 | 17 | 5 | constructors with parameters (`T{S}(x) = …`) |
| `stdlib/Dates/src/rounding.jl` | 44 | 17 | 45 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/Dates/src/types.jl` | 131 | 83 | 52 | `@eval` (code generation) |
| `stdlib/DelimitedFiles/src/DelimitedFiles.jl` | 52 | 24 | 3 | docstrings |
| `stdlib/Distributed/src/Distributed.jl` | 25 | 16 | 3 | docstrings |
| `stdlib/Distributed/src/cluster.jl` | 97 | 50 | 20 | docstrings |
| `stdlib/Distributed/src/clusterserialize.jl` | 27 | 11 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/Distributed/src/macros.jl` | 20 | 7 | 3 | unclassified |
| `stdlib/Distributed/src/managers.jl` | 35 | 16 | 51 | docstrings |
| `stdlib/Distributed/src/messages.jl` | 29 | 23 | 26 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/Distributed/src/pmap.jl` | 17 | 4 | 8 | docstrings |
| `stdlib/Distributed/src/precompile.jl` | 4 | 4 | — | loads |
| `stdlib/Distributed/src/process_messages.jl` | 27 | 13 | 5 | `try` |
| `stdlib/Distributed/src/remotecall.jl` | 85 | 47 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/Distributed/src/workerpool.jl` | 36 | 19 | 36 | docstrings |
| `stdlib/Downloads/src/Curl/Curl.jl` | 30 | 15 | 1 | modules |
| `stdlib/Downloads/src/Curl/Easy.jl` | 54 | 36 | 1 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/Downloads/src/Curl/Multi.jl` | 15 | 6 | 1 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/Downloads/src/Curl/utils.jl` | 6 | 1 | 3 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/Downloads/src/Downloads.jl` | 35 | 20 | 1 | docstrings |
| `stdlib/Downloads/src/filenames.jl` | 9 | 4 | 15 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/FileWatching/src/FileWatching.jl` | 70 | 29 | 3 | docstrings |
| `stdlib/FileWatching/src/pidfile.jl` | 27 | 5 | 1 | docstrings |
| `stdlib/Future/src/Future.jl` | 6 | 4 | 3 | docstrings |
| `stdlib/GMP_jll/src/GMP_jll.jl` | 19 | 14 | 4 | modules |
| `stdlib/InteractiveUtils/src/InteractiveUtils.jl` | 26 | 8 | 3 | docstrings |
| `stdlib/InteractiveUtils/src/clipboard.jl` | 4 | 3 | 20 | other macro calls |
| `stdlib/InteractiveUtils/src/codeview.jl` | 48 | 11 | 23 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/InteractiveUtils/src/editless.jl` | 17 | 9 | 5 | `using`, `import`, `export`, `public` |
| `stdlib/InteractiveUtils/src/macros.jl` | 46 | 12 | 5 | `using`, `import`, `export`, `public` |
| `stdlib/JuliaSyntaxHighlighting/src/JuliaSyntaxHighlighting.jl` | 32 | 11 | 1 | modules |
| `stdlib/LLD_jll/src/LLD_jll.jl` | 20 | 14 | 5 | modules |
| `stdlib/LLVMLibUnwind_jll/src/LLVMLibUnwind_jll.jl` | 15 | 11 | 5 | modules |
| `stdlib/LazyArtifacts/src/LazyArtifacts.jl` | 6 | 2 | 3 | modules |
| `stdlib/LibCURL/src/LibCURL.jl` | 26 | 12 | 2 | modules |
| `stdlib/LibCURL/src/Mime_ext.jl` | 3 | 1 | 1 | modules |
| `stdlib/LibCURL/src/lC_common_h.jl` | 960 | 960 | — | loads |
| `stdlib/LibCURL/src/lC_curl_h.jl` | 63 | 0 | 5 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `stdlib/LibCURL/src/lC_defines_h.jl` | 242 | 242 | — | loads |
| `stdlib/LibCURL/src/lC_exports_h.jl` | 1251 | 0 | 2 | `using`, `import`, `export`, `public` |
| `stdlib/LibCURL_jll/src/LibCURL_jll.jl` | 17 | 11 | 5 | modules |
| `stdlib/LibGit2/src/LibGit2.jl` | 67 | 36 | 3 | docstrings |
| `stdlib/LibGit2/src/blame.jl` | 4 | 0 | 3 | docstrings |
| `stdlib/LibGit2/src/blob.jl` | 6 | 1 | 3 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/LibGit2/src/callbacks.jl` | 22 | 8 | 3 | docstrings |
| `stdlib/LibGit2/src/commit.jl` | 10 | 1 | 5 | docstrings |
| `stdlib/LibGit2/src/config.jl` | 22 | 0 | 3 | docstrings |
| `stdlib/LibGit2/src/consts.jl` | 215 | 193 | 3 | modules |
| `stdlib/LibGit2/src/diff.jl` | 13 | 0 | 4 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/LibGit2/src/error.jl` | 13 | 4 | 3 | modules |
| `stdlib/LibGit2/src/gitcredential.jl` | 29 | 17 | 5 | docstrings |
| `stdlib/LibGit2/src/index.jl` | 20 | 2 | 3 | docstrings |
| `stdlib/LibGit2/src/merge.jl` | 10 | 0 | 3 | docstrings |
| `stdlib/LibGit2/src/oid.jl` | 25 | 8 | 3 | docstrings |
| `stdlib/LibGit2/src/rebase.jl` | 9 | 0 | 3 | keyword methods |
| `stdlib/LibGit2/src/reference.jl` | 27 | 2 | 3 | other macro calls |
| `stdlib/LibGit2/src/remote.jl` | 31 | 4 | 3 | docstrings |
| `stdlib/LibGit2/src/repository.jl` | 34 | 4 | 3 | docstrings |
| `stdlib/LibGit2/src/signature.jl` | 10 | 4 | 3 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/LibGit2/src/status.jl` | 4 | 0 | 3 | docstrings |
| `stdlib/LibGit2/src/strarray.jl` | 4 | 2 | 3 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/LibGit2/src/tag.jl` | 6 | 0 | 3 | docstrings |
| `stdlib/LibGit2/src/tree.jl` | 19 | 4 | 3 | other macro calls |
| `stdlib/LibGit2/src/types.jl` | 125 | 45 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/LibGit2/src/utils.jl` | 12 | 8 | 9 | string macros (`r"…"`, `big"…"`, …) |
| `stdlib/LibGit2/src/walker.jl` | 10 | 1 | 3 | docstrings |
| `stdlib/LibGit2_jll/src/LibGit2_jll.jl` | 17 | 11 | 5 | modules |
| `stdlib/LibSSH2_jll/src/LibSSH2_jll.jl` | 18 | 11 | 5 | modules |
| `stdlib/LibUV_jll/src/LibUV_jll.jl` | 3 | 1 | 5 | modules |
| `stdlib/LibUnwind_jll/src/LibUnwind_jll.jl` | 17 | 10 | 5 | modules |
| `stdlib/Libdl/src/Libdl.jl` | 4 | 0 | 2 | docstrings |
| `stdlib/LinearAlgebra/src/LinearAlgebra.jl` | 159 | 119 | 3 | docstrings |
| `stdlib/LinearAlgebra/src/abstractq.jl` | 198 | 117 | 3 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/LinearAlgebra/src/adjtrans.jl` | 165 | 86 | 8 | docstrings |
| `stdlib/LinearAlgebra/src/bidiag.jl` | 156 | 106 | 4 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/LinearAlgebra/src/bitarray.jl` | 23 | 20 | 140 | adjoint (`x'`) |
| `stdlib/LinearAlgebra/src/blas.jl` | 134 | 80 | 3 | docstrings |
| `stdlib/LinearAlgebra/src/bunchkaufman.jl` | 57 | 26 | 11 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) |
| `stdlib/LinearAlgebra/src/cholesky.jl` | 106 | 62 | 30 | docstrings |
| `stdlib/LinearAlgebra/src/dense.jl` | 129 | 82 | 95 | methods with `where` (static parameters) |
| `stdlib/LinearAlgebra/src/deprecated.jl` | 4 | 4 | — | loads |
| `stdlib/LinearAlgebra/src/diagonal.jl` | 229 | 130 | 5 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/LinearAlgebra/src/eigen.jl` | 61 | 37 | 4 | docstrings |
| `stdlib/LinearAlgebra/src/exceptions.jl` | 9 | 5 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/LinearAlgebra/src/factorization.jl` | 53 | 32 | 4 | docstrings |
| `stdlib/LinearAlgebra/src/generic.jl` | 169 | 121 | 10 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/LinearAlgebra/src/givens.jl` | 49 | 30 | 5 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/LinearAlgebra/src/hessenberg.jl` | 121 | 81 | 6 | docstrings |
| `stdlib/LinearAlgebra/src/lapack.jl` | 189 | 117 | 3 | modules |
| `stdlib/LinearAlgebra/src/lbt.jl` | 49 | 28 | 17 | macro definitions |
| `stdlib/LinearAlgebra/src/ldlt.jl` | 26 | 15 | 3 | docstrings |
| `stdlib/LinearAlgebra/src/lq.jl` | 32 | 23 | 4 | docstrings |
| `stdlib/LinearAlgebra/src/lu.jl` | 85 | 53 | 6 | docstrings |
| `stdlib/LinearAlgebra/src/matmul.jl` | 187 | 125 | 10 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/LinearAlgebra/src/qr.jl` | 89 | 52 | 4 | docstrings |
| `stdlib/LinearAlgebra/src/schur.jl` | 49 | 37 | 4 | docstrings |
| `stdlib/LinearAlgebra/src/sparse_interface.jl` | 4 | 4 | — | loads |
| `stdlib/LinearAlgebra/src/special.jl` | 133 | 83 | 51 | broadcast calls and assignments (`f.(x)`, `x .= y`) |
| `stdlib/LinearAlgebra/src/structuredbroadcast.jl` | 121 | 61 | 4 | `using`, `import`, `export`, `public` |
| `stdlib/LinearAlgebra/src/svd.jl` | 66 | 38 | 4 | docstrings |
| `stdlib/LinearAlgebra/src/symmetric.jl` | 177 | 105 | 4 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/LinearAlgebra/src/symmetriceigen.jl` | 48 | 19 | 22 | keyword methods |
| `stdlib/LinearAlgebra/src/transpose.jl` | 21 | 18 | 183 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/LinearAlgebra/src/triangular.jl` | 341 | 222 | 6 | docstrings |
| `stdlib/LinearAlgebra/src/tridiag.jl` | 193 | 92 | 6 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/LinearAlgebra/src/uniformscaling.jl` | 128 | 98 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/Logging/src/Logging.jl` | 4 | 0 | 3 | docstrings |
| `stdlib/MPFR_jll/src/MPFR_jll.jl` | 15 | 10 | 4 | modules |
| `stdlib/Markdown/src/Common/Common.jl` | 5 | 4 | 9 | other macro calls |
| `stdlib/Markdown/src/Common/block.jl` | 53 | 36 | 11 | array literals |
| `stdlib/Markdown/src/Common/entities.jl` | 1 | 1 | — | loads |
| `stdlib/Markdown/src/Common/inline.jl` | 46 | 16 | 11 | other macro calls |
| `stdlib/Markdown/src/GitHub/GitHub.jl` | 3 | 2 | 31 | other macro calls |
| `stdlib/Markdown/src/GitHub/table.jl` | 16 | 6 | 8 | closures that capture variables |
| `stdlib/Markdown/src/IPython/IPython.jl` | 6 | 4 | 7 | other macro calls |
| `stdlib/Markdown/src/Julia/Julia.jl` | 2 | 1 | 10 | other macro calls |
| `stdlib/Markdown/src/Julia/interp.jl` | 9 | 4 | 3 | keyword methods |
| `stdlib/Markdown/src/Markdown.jl` | 34 | 18 | 3 | docstrings |
| `stdlib/Markdown/src/parse/config.jl` | 16 | 13 | 28 | macro definitions |
| `stdlib/Markdown/src/parse/parse.jl` | 22 | 14 | 30 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/Markdown/src/parse/util.jl` | 18 | 7 | 5 | docstrings |
| `stdlib/Markdown/src/render/html.jl` | 41 | 22 | 27 | comprehensions and generators |
| `stdlib/Markdown/src/render/latex.jl` | 30 | 17 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/Markdown/src/render/plain.jl` | 32 | 25 | 22 | string macros (`r"…"`, `big"…"`, …) |
| `stdlib/Markdown/src/render/rich.jl` | 5 | 2 | 3 | computed types in a signature (`x::typeof(f)`) |
| `stdlib/Markdown/src/render/rst.jl` | 27 | 24 | 123 | string macros (`r"…"`, `big"…"`, …) |
| `stdlib/Markdown/src/render/terminal/formatting.jl` | 5 | 3 | 11 | docstrings |
| `stdlib/Markdown/src/render/terminal/render.jl` | 35 | 17 | 45 | string macros (`r"…"`, `big"…"`, …) |
| `stdlib/Mmap/src/Mmap.jl` | 47 | 18 | 3 | docstrings |
| `stdlib/MozillaCACerts_jll/src/MozillaCACerts_jll.jl` | 13 | 11 | 5 | modules |
| `stdlib/NetworkOptions/src/NetworkOptions.jl` | 4 | 3 | 1 | modules |
| `stdlib/NetworkOptions/src/ca_roots.jl` | 11 | 6 | 1 | `using`, `import`, `export`, `public` |
| `stdlib/NetworkOptions/src/ssh_options.jl` | 10 | 8 | 1 | `using`, `import`, `export`, `public` |
| `stdlib/NetworkOptions/src/verify_host.jl` | 10 | 4 | 1 | `using`, `import`, `export`, `public` |
| `stdlib/OpenBLAS_jll/src/OpenBLAS_jll.jl` | 16 | 12 | 4 | modules |
| `stdlib/OpenLibm_jll/src/OpenLibm_jll.jl` | 15 | 10 | 4 | modules |
| `stdlib/OpenSSL_jll/src/OpenSSL_jll.jl` | 18 | 15 | 5 | modules |
| `stdlib/PCRE2_jll/src/PCRE2_jll.jl` | 15 | 12 | 4 | modules |
| `stdlib/Pkg/src/API.jl` | 97 | 33 | 3 | modules |
| `stdlib/Pkg/src/Apps/Apps.jl` | 82 | 34 | 1 | modules |
| `stdlib/Pkg/src/Artifacts.jl` | 37 | 8 | 1 | modules |
| `stdlib/Pkg/src/BinaryPlatformsCompat.jl` | 24 | 10 | 1 | modules |
| `stdlib/Pkg/src/CompiledCaches.jl` | 24 | 9 | 3 | docstrings |
| `stdlib/Pkg/src/GitTools.jl` | 38 | 12 | 3 | modules |
| `stdlib/Pkg/src/HistoricalStdlibs.jl` | 5 | 4 | 1 | `using`, `import`, `export`, `public` |
| `stdlib/Pkg/src/MiniProgressBars.jl` | 11 | 5 | 1 | modules |
| `stdlib/Pkg/src/Operations.jl` | 222 | 85 | 3 | modules |
| `stdlib/Pkg/src/Pkg.jl` | 108 | 82 | 3 | modules |
| `stdlib/Pkg/src/PlatformEngines.jl` | 44 | 12 | 5 | modules |
| `stdlib/Pkg/src/REPLMode/REPLMode.jl` | 57 | 30 | 3 | modules |
| `stdlib/Pkg/src/REPLMode/argument_parsers.jl` | 35 | 19 | 1 | `using`, `import`, `export`, `public` |
| `stdlib/Pkg/src/REPLMode/command_declarations.jl` | 4 | 3 | 31 | array literals |
| `stdlib/Pkg/src/REPLMode/command_docs.jl` | 9 | 5 | 23 | string macros (`r"…"`, `big"…"`, …) |
| `stdlib/Pkg/src/Registry/Registry.jl` | 42 | 13 | 1 | docstrings |
| `stdlib/Pkg/src/Registry/registry_instance.jl` | 81 | 45 | 1 | `using`, `import`, `export`, `public` |
| `stdlib/Pkg/src/Resolve/Resolve.jl` | 33 | 14 | 3 | modules |
| `stdlib/Pkg/src/Resolve/fieldvalues.jl` | 12 | 8 | 27 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/Pkg/src/Resolve/graphtype.jl` | 68 | 29 | 20 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/Pkg/src/Resolve/maxsum.jl` | 19 | 11 | 35 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/Pkg/src/Resolve/versionweights.jl` | 12 | 10 | 30 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/Pkg/src/SATResolve.jl` | 27 | 7 | 6 | modules |
| `stdlib/Pkg/src/Types.jl` | 168 | 71 | 3 | modules |
| `stdlib/Pkg/src/Versions.jl` | 57 | 33 | 3 | modules |
| `stdlib/Pkg/src/fuzzysorting.jl` | 18 | 11 | 1 | modules |
| `stdlib/Pkg/src/generate.jl` | 4 | 1 | 3 | keyword methods |
| `stdlib/Pkg/src/manifest.jl` | 36 | 20 | 21 | `try` |
| `stdlib/Pkg/src/precompile.jl` | 6 | 0 | 1 | `using`, `import`, `export`, `public` |
| `stdlib/Pkg/src/project.jl` | 36 | 18 | 4 | keyword methods |
| `stdlib/Pkg/src/utils.jl` | 20 | 8 | 4 | keyword methods |
| `stdlib/Printf/src/Printf.jl` | 65 | 44 | 2 | docstrings |
| `stdlib/Profile/src/Allocs.jl` | 44 | 18 | 1 | modules |
| `stdlib/Profile/src/Profile.jl` | 92 | 37 | 3 | docstrings |
| `stdlib/Profile/src/heapsnapshot_reassemble.jl` | 17 | 12 | 3 | modules |
| `stdlib/Profile/src/precompile.jl` | 1 | 1 | — | loads |
| `stdlib/REPL/src/History/History.jl` | 16 | 7 | 3 | modules |
| `stdlib/REPL/src/History/display.jl` | 30 | 11 | 3 | computed types in a signature (`x::typeof(f)`) |
| `stdlib/REPL/src/History/histfile.jl` | 15 | 3 | 3 | docstrings |
| `stdlib/REPL/src/History/prompt.jl` | 7 | 3 | 15 | docstrings |
| `stdlib/REPL/src/History/resumablefiltering.jl` | 15 | 7 | 3 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/REPL/src/History/search.jl` | 13 | 3 | 3 | docstrings |
| `stdlib/REPL/src/LineEdit.jl` | 342 | 266 | 3 | modules |
| `stdlib/REPL/src/Pkg_beforeload.jl` | 11 | 8 | 11 | `try` |
| `stdlib/REPL/src/REPL.jl` | 195 | 108 | 3 | docstrings |
| `stdlib/REPL/src/REPLCompletions.jl` | 134 | 71 | 3 | modules |
| `stdlib/REPL/src/StylingPasses.jl` | 22 | 11 | 5 | modules |
| `stdlib/REPL/src/SyntaxUtil.jl` | 21 | 8 | 1 | modules |
| `stdlib/REPL/src/TerminalMenus/AbstractMenu.jl` | 45 | 38 | 69 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/REPL/src/TerminalMenus/MultiSelectMenu.jl` | 9 | 6 | 3 | docstrings |
| `stdlib/REPL/src/TerminalMenus/Pager.jl` | 9 | 7 | 3 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/REPL/src/TerminalMenus/RadioMenu.jl` | 8 | 5 | 3 | docstrings |
| `stdlib/REPL/src/TerminalMenus/TerminalMenus.jl` | 14 | 7 | 3 | docstrings |
| `stdlib/REPL/src/TerminalMenus/config.jl` | 8 | 5 | 20 | docstrings |
| `stdlib/REPL/src/TerminalMenus/util.jl` | 4 | 3 | 4 | other macro calls |
| `stdlib/REPL/src/docview.jl` | 124 | 64 | 5 | `using`, `import`, `export`, `public` |
| `stdlib/REPL/src/emoji_symbols.jl` | 1 | 1 | — | loads |
| `stdlib/REPL/src/latex_symbols.jl` | 16 | 16 | — | loads |
| `stdlib/REPL/src/options.jl` | 3 | 2 | 38 | keyword methods |
| `stdlib/REPL/src/precompile.jl` | 5 | 0 | 3 | modules |
| `stdlib/Random/src/DSFMT.jl` | 42 | 26 | 3 | modules |
| `stdlib/Random/src/MersenneTwister.jl` | 74 | 56 | 7 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/Random/src/RNGs.jl` | 31 | 25 | 55 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `stdlib/Random/src/Random.jl` | 110 | 66 | 3 | docstrings |
| `stdlib/Random/src/Xoshiro.jl` | 25 | 19 | 6 | docstrings |
| `stdlib/Random/src/XoshiroSimd.jl` | 33 | 16 | 3 | modules |
| `stdlib/Random/src/generation.jl` | 101 | 82 | 42 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/Random/src/misc.jl` | 27 | 22 | 70 | array literals |
| `stdlib/Random/src/normal.jl` | 22 | 16 | 113 | other macro calls |
| `stdlib/SHA/src/SHA.jl` | 27 | 9 | 1 | docstrings |
| `stdlib/SHA/src/base_functions.jl` | 17 | 17 | — | loads |
| `stdlib/SHA/src/common.jl` | 3 | 2 | 5 | docstrings |
| `stdlib/SHA/src/constants.jl` | 14 | 14 | — | loads |
| `stdlib/SHA/src/hmac.jl` | 3 | 1 | 1 | docstrings |
| `stdlib/SHA/src/sha1.jl` | 4 | 4 | — | loads |
| `stdlib/SHA/src/sha2.jl` | 5 | 0 | 1 | macro definitions |
| `stdlib/SHA/src/sha3.jl` | 7 | 1 | 1 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/SHA/src/shake.jl` | 14 | 12 | 26 | methods with `where` (static parameters) |
| `stdlib/SHA/src/types.jl` | 79 | 74 | 6 | `using`, `import`, `export`, `public` |
| `stdlib/Serialization/src/Serialization.jl` | 195 | 144 | 3 | docstrings |
| `stdlib/SharedArrays/src/SharedArrays.jl` | 85 | 34 | 3 | docstrings |
| `stdlib/Sockets/src/IPAddr.jl` | 28 | 25 | 14 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/Sockets/src/PipeServer.jl` | 11 | 5 | 3 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/Sockets/src/Sockets.jl` | 74 | 30 | 3 | docstrings |
| `stdlib/Sockets/src/addrinfo.jl` | 16 | 10 | 20 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/SparseArrays/src/SparseArrays.jl` | 114 | 63 | 3 | docstrings |
| `stdlib/SparseArrays/src/concatenation.jl` | 94 | 50 | 12 | methods with `where` (static parameters) |
| `stdlib/SparseArrays/src/constructors.jl` | 129 | 90 | 7 | methods with `where` (static parameters) |
| `stdlib/SparseArrays/src/fixed.jl` | 61 | 35 | 9 | docstrings |
| `stdlib/SparseArrays/src/higherorderfns.jl` | 295 | 223 | 3 | modules |
| `stdlib/SparseArrays/src/indexing.jl` | 110 | 80 | 12 | other macro calls |
| `stdlib/SparseArrays/src/linalg.jl` | 152 | 112 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/SparseArrays/src/matmul.jl` | 159 | 132 | 11 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/SparseArrays/src/reductions.jl` | 87 | 47 | 9 | methods with `where` (static parameters) |
| `stdlib/SparseArrays/src/solvers/LibSuiteSparse.jl` | 12 | 4 | 3 | modules |
| `stdlib/SparseArrays/src/solvers/cholmod.jl` | 285 | 168 | 11 | modules |
| `stdlib/SparseArrays/src/solvers/spqr.jl` | 109 | 34 | 3 | modules |
| `stdlib/SparseArrays/src/solvers/umfpack.jl` | 122 | 50 | 3 | modules |
| `stdlib/SparseArrays/src/solvers/wrappers.jl` | 910 | 902 | 164 | other macro calls |
| `stdlib/SparseArrays/src/sparseconvert.jl` | 57 | 44 | 5 | `@eval` (code generation) |
| `stdlib/SparseArrays/src/sparsematrix.jl` | 255 | 174 | 11 | docstrings |
| `stdlib/SparseArrays/src/sparsevector.jl` | 274 | 196 | 5 | `using`, `import`, `export`, `public` |
| `stdlib/Statistics/src/Statistics.jl` | 111 | 55 | 3 | docstrings |
| `stdlib/StyledStrings/src/StyledStrings.jl` | 15 | 7 | 3 | modules |
| `stdlib/StyledStrings/src/faces.jl` | 20 | 7 | 27 | named tuples |
| `stdlib/StyledStrings/src/io.jl` | 19 | 10 | 46 | docstrings |
| `stdlib/StyledStrings/src/legacy.jl` | 11 | 7 | 7 | modules |
| `stdlib/StyledStrings/src/precompile.jl` | 31 | 18 | 3 | string macros (`r"…"`, `big"…"`, …) |
| `stdlib/StyledStrings/src/styledmarkup.jl` | 35 | 16 | 6 | docstrings |
| `stdlib/StyledStrings/src/theme.jl` | 40 | 21 | 3 | docstrings |
| `stdlib/SuiteSparse/src/SuiteSparse.jl` | 8 | 6 | 3 | modules |
| `stdlib/SuiteSparse_jll/src/SuiteSparse_jll.jl` | 50 | 44 | 4 | modules |
| `stdlib/TOML/src/TOML.jl` | 35 | 9 | 3 | docstrings |
| `stdlib/TOML/src/precompile.jl` | 1 | 0 | 1 | unclassified |
| `stdlib/Tar/src/Tar.jl` | 37 | 18 | 1 | docstrings |
| `stdlib/Tar/src/create.jl` | 16 | 5 | 11 | keyword methods |
| `stdlib/Tar/src/extract.jl` | 46 | 24 | 13 | keyword methods |
| `stdlib/Tar/src/header.jl` | 10 | 7 | 33 | keyword methods |
| `stdlib/Test/src/Test.jl` | 195 | 102 | 3 | docstrings |
| `stdlib/Test/src/logging.jl` | 27 | 11 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/Test/src/precompile.jl` | 1 | 0 | 1 | other macro calls |
| `stdlib/UUIDs/src/UUIDs.jl` | 16 | 11 | 3 | docstrings |
| `stdlib/Unicode/src/Unicode.jl` | 19 | 9 | 2 | docstrings |
| `stdlib/Zlib_jll/src/Zlib_jll.jl` | 15 | 12 | 4 | modules |
| `stdlib/Zstd_jll/src/Zstd_jll.jl` | 25 | 16 | 5 | modules |
| `stdlib/dSFMT_jll/src/dSFMT_jll.jl` | 15 | 12 | 5 | modules |
| `stdlib/libLLVM_jll/src/libLLVM_jll.jl` | 16 | 11 | 5 | modules |
| `stdlib/libblastrampoline_jll/src/libblastrampoline_jll.jl` | 20 | 16 | 5 | modules |
| `stdlib/libpicosat_jll/src/libpicosat_jll.jl` | 15 | 12 | 10 | modules |
| `stdlib/nghttp2_jll/src/nghttp2_jll.jl` | 15 | 10 | 4 | modules |
| `stdlib/p7zip_jll/src/p7zip_jll.jl` | 17 | 12 | 4 | modules |

## Earlier measurements

**At `7087fd688` (2026-12-26, #2678): 8,608 → 10,317 of 17,445 statements lower (49% → 59%).** The
same detectors as at `cef8551ab`, with main's lower driver after methods with `where` (#1519),
indexed assignment (#2090), declared return types (#2085) and `ccall` as `foreigncall` (#2511)
reached it; the Base inventory's [history](base-inventory.md#earlier-measurements) lists them. Files
that lower in full went from 10 to 12, files that lower half or more from 141 to 179. The three gaps
lifted then (annotation macros, `const` globals, return types) were decided over Base; here
annotation macros are the only gap but lifted ones of 18 statements, which are counted as unclassified
(see the summary).

## Regenerating the tables

As for the [Base inventory](base-inventory.md#regenerating-the-tables), with the stdlib root:

```sh
bazel build //crates/verne/lower/driver:lower_driver_unproved \
  //crates/verne/syntax/driver:syntax_driver_unproved
# stdlib/'s in-tree packages from the checkout, the external ones fetched at their pins, the split,
# then each statement lowered as Main's code (half an hour on a quiet machine, two hours under load),
# under the memory gate
bun tools/typescript/src/inventory.ts all stdlib
# every table on this page, and the diagnostics
bun tools/typescript/src/inventory.ts analyze stdlib
```

A package with no `src/` at its pin, or one whose fetch fails, is listed under "Not measured" above
(`meta.json`'s `not_measured`).
