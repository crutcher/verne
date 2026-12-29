# The stdlib inventory: how far Julia 1.14's `stdlib/` gets through Verne

The issue is #2541, which asked for the coverage map of Julia's own code on the trajectory console.
This page is the [Base inventory](base-inventory.md)'s measurement, made of every package of the
reference Julia's `stdlib/`, 1.14.0-rc2 (commit `ca0c5c992f`): which of each file's
top-level statements lower, and which gaps stop the rest. Coverage here means *statements that
lower*: nothing runs Base yet, so nothing measures what runs.

Measured on 2026-12-28 with Verne at `e469089d0`, the same driver and detectors as the Base
inventory, by `tools/typescript/src/inventory.ts all stdlib`
(#3099; [earlier measurements](#earlier-measurements)). The
[commands below](#regenerating-the-tables) regenerate every table.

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
- **Lower.** Of the 17,465 top-level statements, 11,000 (63%) lower with no refused part (10,317 of
  17,445, 59%, at `7087fd688` with rc1). In-tree packages: 3,297 of 5,203 (63%); external ones: 7,703
  of 12,262 (63%); the `_jll` wrappers alone: 320 of 433 (74%). 14 files lower in full, 15 lower
  nothing, and 214 lower half or more.
- **The largest packages**: LinearAlgebra 64% of 3,760; SparseArrays 76% of 3,225; LibCURL 48% of
  2,545; Pkg 54% of 1,436; REPL 68% of 1,069; LibGit2 48% of 747; Dates 77% of 741; Random 72% of
  465.
- **Where files stop.** A file's first stop is its first statement, in source order, that doesn't
  lower: docstrings for 83 files, modules for 67 files, `using`, `import`, `export`, `public` for 23
  files, other macro calls for 18, methods of another module's function (`Base.f(x) = …`) for 13.
- **Unclassified.** 34 statements are refused with no detected gap (the Base inventory has 13).
  17 of them have been unclassified since the lifting of annotation macros at `7087fd688`: methods
  under `@propagate_inbounds` or `@constprop` written bare (16 in LinearAlgebra's `adjtrans.jl`,
  `diagonal.jl`, `symmetric.jl` and `triangular.jl`, and SparseArrays' `indexing.jl:1493`), which
  resolve in Base's own code but not here, where each statement is lowered as `Main`'s and the
  package's `import Base: @propagate_inbounds` is itself refused. The other 17 are forms Base's
  probes didn't test: a supertype that is a curly or a module path
  (`struct S <: Broadcast.AbstractArrayStyle{1} end`, 4), a struct whose inner constructor is
  refused in its body (5), a `let` block that defines a global method (3), and statements whose
  refused part no detector names (5). They are listed by `inventory.ts analyze stdlib`; #2560 gives
  them detectors. Three unclassified at `7087fd688` are no longer: LinearAlgebra's `diagonal.jl:1299`
  and `tridiag.jl:120`, and Tar's `extract.jl:296`.

### The ten gaps that stop the most files

"Statements it stops first" counts the statements in which this gap is the first one met in reading
order. The full table is [below](#every-gap).

| # | Gap | Files it stops | Statements it stops | Statements it stops first | Files it stops first | Issue |
|---:|---|---:|---:|---:|---:|---|
| 1 | other macro calls | 185 | 1288 | 453 | 18 | #1448 |
| 2 | type assertions and typed declarations (`x::T`) | 182 | 821 | 28 | 1 | #2080 |
| 3 | parametric types in a signature (`x::Vector{T}`) | 165 | 1362 | 288 | 8 | #2088 |
| 4 | docstrings | 162 | 734 | 692 | 83 | #2076 |
| 5 | indexed assignment (`a[i] = x`) | 139 | 512 | 42 | 0 | #2090 |
| 6 | `using`, `import`, `export`, `public` | 132 | 1945 | 1839 | 23 | #1998 (survey) |
| 7 | methods of another module's function (`Base.f(x) = …`) | 127 | 835 | 664 | 13 | #2082 |
| 8 | keyword methods | 122 | 705 | 348 | 7 | #1851 |
| 9 | splatting in calls (`f(xs...)`) | 122 | 617 | 22 | 0 | #2084 |
| 10 | closures that capture variables | 122 | 548 | 146 | 1 | #1658 |

Lifting gaps greedily, each step taking the gap that makes the most statements lower in full:

| Step | Gap lifted | Statements it frees | Statements that lower, of 17,465 | Files that lower in full, of 287 |
|---:|---|---:|---:|---:|
| 1 | `using`, `import`, `export`, `public` | 1838 | 12,838 | 17 |
| 2 | methods of another module's function (`Base.f(x) = …`) | 355 | 13,193 | 18 |
| 3 | other macro calls | 259 | 13,452 | 23 |
| 4 | parametric types in a signature (`x::Vector{T}`) | 184 | 13,636 | 25 |
| 5 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 180 | 13,816 | 25 |

Five gaps take lowering from 63% to 79% of the stdlib's statements; 33 files load in full after ten,
and 270 after all 33.

## Every package

"Source" is `in-tree`, or the pinned commit of an external package. "%" is the share of its
statements that lower.

| Package | Source | Files | Statements | Lower | % | Files that lower in full |
|---|---|---:|---:|---:|---:|---:|
| ArgTools | [`9000f38a8f`](https://github.com/JuliaIO/ArgTools.jl/tree/9000f38a8f3d36bcf85b58e2052040ec6265c558) | 1 | 30 | 18 | 60% | 0 |
| Artifacts | in-tree | 1 | 58 | 30 | 52% | 0 |
| Base64 | in-tree | 4 | 53 | 29 | 55% | 0 |
| CompilerSupportLibraries_jll | in-tree | 1 | 27 | 20 | 74% | 0 |
| CRC32c | in-tree | 1 | 10 | 6 | 60% | 0 |
| Dates | in-tree | 13 | 741 | 568 | 77% | 0 |
| DelimitedFiles | [`9614b48b24`](https://github.com/JuliaData/DelimitedFiles.jl/tree/9614b48b2450e766cc25cc20dc14c51276d3a373) | 1 | 52 | 32 | 62% | 0 |
| Distributed | [`cc64b379c1`](https://github.com/JuliaLang/Distributed.jl/tree/cc64b379c17a26ab83795930f41ca54bf4d4224b) | 11 | 402 | 235 | 58% | 1 |
| Downloads | [`edcb7a1494`](https://github.com/JuliaLang/Downloads.jl/tree/edcb7a14943259f7088c59bcdfdb31af730e78f3) | 6 | 167 | 92 | 55% | 0 |
| dSFMT_jll | in-tree | 1 | 15 | 12 | 80% | 0 |
| FileWatching | in-tree | 2 | 97 | 42 | 43% | 0 |
| Future | in-tree | 1 | 6 | 4 | 67% | 0 |
| GMP_jll | in-tree | 1 | 19 | 14 | 74% | 0 |
| InteractiveUtils | in-tree | 5 | 141 | 54 | 38% | 0 |
| JuliaSyntaxHighlighting | [`dae5817ad3`](https://github.com/JuliaLang/JuliaSyntaxHighlighting.jl/tree/dae5817ad3ab9a90d8912153eb665022cb777a92) | 1 | 32 | 18 | 56% | 0 |
| LazyArtifacts | [`bdb8ac40a1`](https://github.com/JuliaPackaging/LazyArtifacts.jl/tree/bdb8ac40a19c45aae550b79993222ce5e2e14ecf) | 1 | 6 | 2 | 33% | 0 |
| libblastrampoline_jll | in-tree | 1 | 20 | 16 | 80% | 0 |
| LibCURL | [`b16e4d0c99`](https://github.com/JuliaWeb/LibCURL.jl/tree/b16e4d0c99b0399094da7fa4563ec075b634ef9a) | 6 | 2,545 | 1,215 | 48% | 2 |
| LibCURL_jll | in-tree | 1 | 17 | 11 | 65% | 0 |
| Libdl | in-tree | 1 | 4 | 0 | 0% | 0 |
| LibGit2 | in-tree | 25 | 747 | 359 | 48% | 0 |
| LibGit2_jll | in-tree | 1 | 17 | 11 | 65% | 0 |
| libLLVM_jll | in-tree | 1 | 16 | 11 | 69% | 0 |
| libpicosat_jll | in-tree | 1 | 15 | 12 | 80% | 0 |
| LibSSH2_jll | in-tree | 1 | 18 | 11 | 61% | 0 |
| LibUnwind_jll | in-tree | 1 | 17 | 10 | 59% | 0 |
| LibUV_jll | in-tree | 1 | 3 | 1 | 33% | 0 |
| LinearAlgebra | [`bd21c6f10f`](https://github.com/JuliaLang/LinearAlgebra.jl/tree/bd21c6f10ff3454c2d3c610f94e40ab97e923c76) | 35 | 3,760 | 2,424 | 64% | 2 |
| LLD_jll | in-tree | 1 | 20 | 16 | 80% | 0 |
| LLVMLibUnwind_jll | in-tree | 1 | 15 | 11 | 73% | 0 |
| Logging | in-tree | 1 | 4 | 0 | 0% | 0 |
| Markdown | in-tree | 20 | 406 | 255 | 63% | 1 |
| Mmap | in-tree | 1 | 47 | 18 | 38% | 0 |
| MozillaCACerts_jll | in-tree | 1 | 13 | 11 | 85% | 0 |
| MPFR_jll | in-tree | 1 | 15 | 10 | 67% | 0 |
| NetworkOptions | [`7034c55dbf`](https://github.com/JuliaLang/NetworkOptions.jl/tree/7034c55dbf52ee959cabd63bcbe656df658f5bda) | 4 | 35 | 23 | 66% | 0 |
| nghttp2_jll | in-tree | 1 | 15 | 10 | 67% | 0 |
| OpenBLAS_jll | in-tree | 1 | 16 | 12 | 75% | 0 |
| OpenLibm_jll | in-tree | 1 | 15 | 10 | 67% | 0 |
| OpenSSL_jll | in-tree | 1 | 18 | 15 | 83% | 0 |
| p7zip_jll | in-tree | 1 | 17 | 12 | 71% | 0 |
| PCRE2_jll | in-tree | 1 | 15 | 12 | 80% | 0 |
| Pkg | [`9b2dc8e5eb`](https://github.com/JuliaLang/Pkg.jl/tree/9b2dc8e5eb2c6c6f9a934f95c67887d0ad6a21dc) | 31 | 1,436 | 780 | 54% | 1 |
| Printf | in-tree | 1 | 65 | 48 | 74% | 0 |
| Profile | in-tree | 4 | 154 | 75 | 49% | 1 |
| Random | in-tree | 9 | 465 | 334 | 72% | 0 |
| REPL | in-tree | 24 | 1,069 | 728 | 68% | 3 |
| Serialization | in-tree | 1 | 195 | 145 | 74% | 0 |
| SHA | [`b1aa926a09`](https://github.com/JuliaCrypto/SHA.jl/tree/b1aa926a09b6ecfbf293ff243496d9614b1e2768) | 10 | 173 | 134 | 77% | 3 |
| SharedArrays | in-tree | 1 | 85 | 35 | 41% | 0 |
| Sockets | in-tree | 4 | 129 | 81 | 63% | 0 |
| SparseArrays | [`cd09cc1931`](https://github.com/JuliaSparse/SparseArrays.jl/tree/cd09cc19318c595878e1b611a28495d1e68a8553) | 17 | 3,225 | 2,467 | 76% | 0 |
| Statistics | [`59c5fece0f`](https://github.com/JuliaStats/Statistics.jl/tree/59c5fece0f641364caf14f91e7d18afc3b33403d) | 1 | 111 | 86 | 77% | 0 |
| StyledStrings | [`41c13c298e`](https://github.com/JuliaLang/StyledStrings.jl/tree/41c13c298edbc4e8ba4234bbae599e06c8283791) | 7 | 171 | 104 | 61% | 0 |
| SuiteSparse | [`e8285dd13a`](https://github.com/JuliaSparse/SuiteSparse.jl/tree/e8285dd13a6d5b5cf52d8124793fc4d622d07554) | 1 | 8 | 6 | 75% | 0 |
| SuiteSparse_jll | in-tree | 1 | 50 | 44 | 88% | 0 |
| Tar | [`b10b88de8c`](https://github.com/JuliaIO/Tar.jl/tree/b10b88de8c6dedd373b30f191a0d25537a9666a5) | 4 | 109 | 67 | 61% | 0 |
| Test | in-tree | 3 | 223 | 123 | 55% | 0 |
| TOML | in-tree | 2 | 36 | 22 | 61% | 0 |
| Unicode | in-tree | 1 | 19 | 10 | 53% | 0 |
| UUIDs | in-tree | 1 | 16 | 11 | 69% | 0 |
| Zlib_jll | in-tree | 1 | 15 | 12 | 80% | 0 |
| Zstd_jll | in-tree | 1 | 25 | 16 | 64% | 0 |

## Every gap

Ordered by the files each stops; the issues are the Base inventory's.

| # | Gap | Files it stops | Statements it stops | Statements it stops first | Files it stops first | Issue |
|---:|---|---:|---:|---:|---:|---|
| 1 | other macro calls | 185 | 1288 | 453 | 18 | #1448 |
| 2 | type assertions and typed declarations (`x::T`) | 182 | 821 | 28 | 1 | #2080 |
| 3 | parametric types in a signature (`x::Vector{T}`) | 165 | 1362 | 288 | 8 | #2088 |
| 4 | docstrings | 162 | 734 | 692 | 83 | #2076 |
| 5 | indexed assignment (`a[i] = x`) | 139 | 512 | 42 | 0 | #2090 |
| 6 | `using`, `import`, `export`, `public` | 132 | 1945 | 1839 | 23 | #1998 (survey) |
| 7 | methods of another module's function (`Base.f(x) = …`) | 127 | 835 | 664 | 13 | #2082 |
| 8 | keyword methods | 122 | 705 | 348 | 7 | #1851 |
| 9 | splatting in calls (`f(xs...)`) | 122 | 617 | 22 | 0 | #2084 |
| 10 | closures that capture variables | 122 | 548 | 146 | 1 | #1658 |
| 11 | string macros (`r"…"`, `big"…"`, …) | 108 | 492 | 191 | 6 | #1448 |
| 12 | modules | 105 | 108 | 71 | 67 | #1998 (survey) |
| 13 | methods with `where` (static parameters) | 103 | 913 | 740 | 8 | #1519 |
| 14 | array literals | 85 | 198 | 32 | 3 | #1996 (survey) |
| 15 | quoted code (`:(…)`, `quote`) | 76 | 338 | 30 | 0 | #1447 |
| 16 | comprehensions and generators | 74 | 261 | 58 | 4 | #1996 (survey) |
| 17 | `try` | 74 | 245 | 31 | 0 | #2091 |
| 18 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 64 | 517 | 130 | 2 | #2083 |
| 19 | broadcast calls and assignments (`f.(x)`, `x .= y`) | 60 | 205 | 51 | 1 | #2093 |
| 20 | `@eval` (code generation) | 58 | 257 | 201 | 5 | #1447 |
| 21 | parametric types (`struct S{T}`, `abstract type A{T}`) | 53 | 199 | 125 | 12 | #1702 |
| 22 | qualified types in a signature (`x::Base.T`) | 53 | 192 | 94 | 1 | #2081 |
| 23 | computed types in a signature (`x::typeof(f)`) | 51 | 155 | 19 | 2 | #2088 |
| 24 | constructors with parameters (`T{S}(x) = …`) | 48 | 283 | 3 | 1 | #1237 |
| 25 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) | 45 | 127 | 28 | 1 | #2450 |
| 26 | other method names | 31 | 65 | 0 | 0 | #1447 |
| 27 | macro definitions | 30 | 76 | 27 | 3 | #1448 |
| 28 | named tuples | 27 | 53 | 6 | 0 | #2044 |
| 29 | adjoint (`x'`) | 25 | 130 | 41 | 1 | none filed |
| 30 | unclassified | 17 | 34 | 34 | 2 | — |
| 31 | destructuring parameters (`f((a, b)) = …`) | 15 | 26 | 4 | 0 | #2079 |
| 32 | a Vararg of a curly in a signature (`f(xs::Union{…}...)`) | 10 | 52 | 23 | 0 | #1048 |
| 33 | `@generated` functions | 4 | 7 | 4 | 0 | #2092 |
| 34 | supertype tests (`a >: T`) | 1 | 2 | 0 | 0 | #2521 |

### The gaps that stop the most statements alone

| # | Gap | Statements it stops alone | Statements it stops in all | Issue |
|---:|---|---:|---:|---|
| 1 | `using`, `import`, `export`, `public` | 1838 | 1945 | #1998 (survey) |
| 2 | methods of another module's function (`Base.f(x) = …`) | 355 | 835 | #2082 |
| 3 | other macro calls | 247 | 1288 | #1448 |
| 4 | string macros (`r"…"`, `big"…"`, …) | 147 | 492 | #1448 |
| 5 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 111 | 517 | #2083 |
| 6 | closures that capture variables | 101 | 548 | #1658 |
| 7 | parametric types (`struct S{T}`, `abstract type A{T}`) | 73 | 199 | #1702 |
| 8 | qualified types in a signature (`x::Base.T`) | 67 | 192 | #2081 |
| 9 | parametric types in a signature (`x::Vector{T}`) | 62 | 1362 | #2088 |
| 10 | comprehensions and generators | 40 | 261 | #1996 (survey) |
| 11 | broadcast calls and assignments (`f.(x)`, `x .= y`) | 40 | 205 | #2093 |
| 12 | adjoint (`x'`) | 35 | 130 | none filed |
| 13 | methods with `where` (static parameters) | 33 | 913 | #1519 |
| 14 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) | 27 | 127 | #2450 |
| 15 | indexed assignment (`a[i] = x`) | 12 | 512 | #2090 |
| 16 | computed types in a signature (`x::typeof(f)`) | 12 | 155 | #2088 |
| 17 | splatting in calls (`f(xs...)`) | 11 | 617 | #2084 |
| 18 | type assertions and typed declarations (`x::T`) | 6 | 821 | #2080 |
| 19 | array literals | 6 | 198 | #1996 (survey) |
| 20 | macro definitions | 4 | 76 | #1448 |
| 21 | docstrings | 3 | 734 | #2076 |
| 22 | quoted code (`:(…)`, `quote`) | 3 | 338 | #1447 |
| 23 | named tuples | 3 | 53 | #2044 |
| 24 | constructors with parameters (`T{S}(x) = …`) | 2 | 283 | #1237 |
| 25 | modules | 2 | 108 | #1998 (survey) |
| 26 | keyword methods | 1 | 705 | #1851 |
| 27 | a Vararg of a curly in a signature (`f(xs::Union{…}...)`) | 1 | 52 | #1048 |
| 28 | `@eval` (code generation) | 0 | 257 | #1447 |
| 29 | `try` | 0 | 245 | #2091 |
| 30 | other method names | 0 | 65 | #1447 |
| 31 | destructuring parameters (`f((a, b)) = …`) | 0 | 26 | #2079 |
| 32 | `@generated` functions | 0 | 7 | #2092 |
| 33 | supertype tests (`a >: T`) | 0 | 2 | #2521 |

### The greedy order in full

| Step | Gap lifted | Statements it frees | Statements that lower, of 17,465 | Files that lower in full, of 287 |
|---:|---|---:|---:|---:|
| 1 | `using`, `import`, `export`, `public` | 1838 | 12,838 | 17 |
| 2 | methods of another module's function (`Base.f(x) = …`) | 355 | 13,193 | 18 |
| 3 | other macro calls | 259 | 13,452 | 23 |
| 4 | parametric types in a signature (`x::Vector{T}`) | 184 | 13,636 | 25 |
| 5 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) | 180 | 13,816 | 25 |
| 6 | methods with `where` (static parameters) | 176 | 13,992 | 26 |
| 7 | string macros (`r"…"`, `big"…"`, …) | 192 | 14,184 | 27 |
| 8 | docstrings | 202 | 14,386 | 31 |
| 9 | closures that capture variables | 201 | 14,587 | 33 |
| 10 | indexed assignment (`a[i] = x`) | 179 | 14,766 | 33 |
| 11 | type assertions and typed declarations (`x::T`) | 202 | 14,968 | 38 |
| 12 | keyword methods | 206 | 15,174 | 43 |
| 13 | splatting in calls (`f(xs...)`) | 332 | 15,506 | 47 |
| 14 | constructors with parameters (`T{S}(x) = …`) | 218 | 15,724 | 50 |
| 15 | comprehensions and generators | 161 | 15,885 | 52 |
| 16 | `try` | 150 | 16,035 | 62 |
| 17 | qualified types in a signature (`x::Base.T`) | 151 | 16,186 | 65 |
| 18 | parametric types (`struct S{T}`, `abstract type A{T}`) | 150 | 16,336 | 69 |
| 19 | broadcast calls and assignments (`f.(x)`, `x .= y`) | 133 | 16,469 | 72 |
| 20 | array literals | 122 | 16,591 | 91 |
| 21 | adjoint (`x'`) | 123 | 16,714 | 92 |
| 22 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) | 99 | 16,813 | 102 |
| 23 | modules | 69 | 16,882 | 167 |
| 24 | computed types in a signature (`x::typeof(f)`) | 58 | 16,940 | 177 |
| 25 | quoted code (`:(…)`, `quote`) | 52 | 16,992 | 179 |
| 26 | `@eval` (code generation) | 184 | 17,176 | 199 |
| 27 | macro definitions | 69 | 17,245 | 215 |
| 28 | other method names | 55 | 17,300 | 231 |
| 29 | a Vararg of a curly in a signature (`f(xs::Union{…}...)`) | 50 | 17,350 | 236 |
| 30 | named tuples | 46 | 17,396 | 252 |
| 31 | destructuring parameters (`f((a, b)) = …`) | 26 | 17,422 | 265 |
| 32 | `@generated` functions | 7 | 17,429 | 269 |
| 33 | supertype tests (`a >: T`) | 2 | 17,431 | 270 |

## Every file

"Lower" counts the statements that lower. "First stop" is the line of the first statement that
doesn't, and "its gap" is that statement's first gap.

| File | Statements | Lower | First stop (line) | Its gap |
|---|---:|---:|---:|---|
| `stdlib/ArgTools/src/ArgTools.jl` | 30 | 18 | 1 | modules |
| `stdlib/Artifacts/src/Artifacts.jl` | 58 | 30 | 3 | docstrings |
| `stdlib/Base64/src/Base64.jl` | 10 | 7 | 3 | docstrings |
| `stdlib/Base64/src/buffer.jl` | 10 | 6 | 4 | type assertions and typed declarations (`x::T`) |
| `stdlib/Base64/src/decode.jl` | 20 | 12 | 14 | docstrings |
| `stdlib/Base64/src/encode.jl` | 13 | 4 | 4 | comprehensions and generators |
| `stdlib/CRC32c/src/CRC32c.jl` | 10 | 6 | 3 | docstrings |
| `stdlib/CompilerSupportLibraries_jll/src/CompilerSupportLibraries_jll.jl` | 27 | 20 | 5 | modules |
| `stdlib/Dates/src/Dates.jl` | 18 | 12 | 3 | docstrings |
| `stdlib/Dates/src/accessors.jl` | 56 | 51 | 171 | `@eval` (code generation) |
| `stdlib/Dates/src/adjusters.jl` | 75 | 59 | 55 | methods with `where` (static parameters) |
| `stdlib/Dates/src/arithmetic.jl` | 41 | 38 | 96 | `@eval` (code generation) |
| `stdlib/Dates/src/conversions.jl` | 45 | 34 | 28 | docstrings |
| `stdlib/Dates/src/deprecated.jl` | 14 | 9 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/Dates/src/io.jl` | 88 | 57 | 44 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/Dates/src/parse.jl` | 15 | 9 | 8 | qualified types in a signature (`x::Base.T`) |
| `stdlib/Dates/src/periods.jl` | 123 | 91 | 15 | `@eval` (code generation) |
| `stdlib/Dates/src/query.jl` | 68 | 66 | 66 | array literals |
| `stdlib/Dates/src/ranges.jl` | 23 | 18 | 5 | constructors with parameters (`T{S}(x) = …`) |
| `stdlib/Dates/src/rounding.jl` | 44 | 40 | 98 | methods with `where` (static parameters) |
| `stdlib/Dates/src/types.jl` | 131 | 84 | 52 | `@eval` (code generation) |
| `stdlib/DelimitedFiles/src/DelimitedFiles.jl` | 52 | 32 | 3 | docstrings |
| `stdlib/Distributed/src/Distributed.jl` | 25 | 16 | 3 | docstrings |
| `stdlib/Distributed/src/cluster.jl` | 97 | 53 | 20 | docstrings |
| `stdlib/Distributed/src/clusterserialize.jl` | 27 | 17 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/Distributed/src/macros.jl` | 20 | 7 | 3 | unclassified |
| `stdlib/Distributed/src/managers.jl` | 35 | 18 | 51 | docstrings |
| `stdlib/Distributed/src/messages.jl` | 29 | 25 | 74 | comprehensions and generators |
| `stdlib/Distributed/src/pmap.jl` | 17 | 5 | 8 | docstrings |
| `stdlib/Distributed/src/precompile.jl` | 4 | 4 | — | loads |
| `stdlib/Distributed/src/process_messages.jl` | 27 | 15 | 47 | docstrings |
| `stdlib/Distributed/src/remotecall.jl` | 85 | 55 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/Distributed/src/workerpool.jl` | 36 | 20 | 36 | docstrings |
| `stdlib/Downloads/src/Curl/Curl.jl` | 32 | 17 | 1 | modules |
| `stdlib/Downloads/src/Curl/Easy.jl` | 56 | 36 | 1 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/Downloads/src/Curl/Multi.jl` | 25 | 12 | 14 | other macro calls |
| `stdlib/Downloads/src/Curl/utils.jl` | 8 | 1 | 5 | other macro calls |
| `stdlib/Downloads/src/Downloads.jl` | 37 | 22 | 1 | docstrings |
| `stdlib/Downloads/src/filenames.jl` | 9 | 4 | 15 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/FileWatching/src/FileWatching.jl` | 70 | 34 | 3 | docstrings |
| `stdlib/FileWatching/src/pidfile.jl` | 27 | 8 | 1 | docstrings |
| `stdlib/Future/src/Future.jl` | 6 | 4 | 3 | docstrings |
| `stdlib/GMP_jll/src/GMP_jll.jl` | 19 | 14 | 4 | modules |
| `stdlib/InteractiveUtils/src/InteractiveUtils.jl` | 26 | 13 | 3 | docstrings |
| `stdlib/InteractiveUtils/src/clipboard.jl` | 4 | 3 | 20 | other macro calls |
| `stdlib/InteractiveUtils/src/codeview.jl` | 48 | 14 | 23 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/InteractiveUtils/src/editless.jl` | 17 | 10 | 5 | `using`, `import`, `export`, `public` |
| `stdlib/InteractiveUtils/src/macros.jl` | 46 | 14 | 5 | `using`, `import`, `export`, `public` |
| `stdlib/JuliaSyntaxHighlighting/src/JuliaSyntaxHighlighting.jl` | 32 | 18 | 1 | modules |
| `stdlib/LLD_jll/src/LLD_jll.jl` | 20 | 16 | 5 | modules |
| `stdlib/LLVMLibUnwind_jll/src/LLVMLibUnwind_jll.jl` | 15 | 11 | 5 | modules |
| `stdlib/LazyArtifacts/src/LazyArtifacts.jl` | 6 | 2 | 3 | modules |
| `stdlib/LibCURL/src/LibCURL.jl` | 26 | 12 | 2 | modules |
| `stdlib/LibCURL/src/Mime_ext.jl` | 3 | 1 | 1 | modules |
| `stdlib/LibCURL/src/lC_common_h.jl` | 960 | 960 | — | loads |
| `stdlib/LibCURL/src/lC_curl_h.jl` | 63 | 0 | 5 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `stdlib/LibCURL/src/lC_defines_h.jl` | 242 | 242 | — | loads |
| `stdlib/LibCURL/src/lC_exports_h.jl` | 1251 | 0 | 2 | `using`, `import`, `export`, `public` |
| `stdlib/LibCURL_jll/src/LibCURL_jll.jl` | 17 | 11 | 5 | modules |
| `stdlib/LibGit2/src/LibGit2.jl` | 67 | 41 | 3 | docstrings |
| `stdlib/LibGit2/src/blame.jl` | 4 | 0 | 3 | docstrings |
| `stdlib/LibGit2/src/blob.jl` | 6 | 1 | 3 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/LibGit2/src/callbacks.jl` | 22 | 8 | 3 | docstrings |
| `stdlib/LibGit2/src/commit.jl` | 10 | 2 | 5 | docstrings |
| `stdlib/LibGit2/src/config.jl` | 22 | 1 | 3 | docstrings |
| `stdlib/LibGit2/src/consts.jl` | 215 | 193 | 3 | modules |
| `stdlib/LibGit2/src/diff.jl` | 13 | 0 | 4 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/LibGit2/src/error.jl` | 13 | 4 | 3 | modules |
| `stdlib/LibGit2/src/gitcredential.jl` | 29 | 18 | 5 | docstrings |
| `stdlib/LibGit2/src/index.jl` | 20 | 2 | 3 | docstrings |
| `stdlib/LibGit2/src/merge.jl` | 10 | 0 | 3 | docstrings |
| `stdlib/LibGit2/src/oid.jl` | 25 | 10 | 3 | docstrings |
| `stdlib/LibGit2/src/rebase.jl` | 9 | 0 | 3 | keyword methods |
| `stdlib/LibGit2/src/reference.jl` | 27 | 2 | 3 | other macro calls |
| `stdlib/LibGit2/src/remote.jl` | 31 | 4 | 3 | docstrings |
| `stdlib/LibGit2/src/repository.jl` | 34 | 5 | 3 | docstrings |
| `stdlib/LibGit2/src/signature.jl` | 10 | 4 | 3 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/LibGit2/src/status.jl` | 4 | 0 | 3 | docstrings |
| `stdlib/LibGit2/src/strarray.jl` | 4 | 2 | 3 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/LibGit2/src/tag.jl` | 6 | 0 | 3 | docstrings |
| `stdlib/LibGit2/src/tree.jl` | 19 | 4 | 3 | other macro calls |
| `stdlib/LibGit2/src/types.jl` | 125 | 46 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/LibGit2/src/utils.jl` | 12 | 9 | 9 | string macros (`r"…"`, `big"…"`, …) |
| `stdlib/LibGit2/src/walker.jl` | 10 | 3 | 3 | docstrings |
| `stdlib/LibGit2_jll/src/LibGit2_jll.jl` | 17 | 11 | 5 | modules |
| `stdlib/LibSSH2_jll/src/LibSSH2_jll.jl` | 18 | 11 | 5 | modules |
| `stdlib/LibUV_jll/src/LibUV_jll.jl` | 3 | 1 | 5 | modules |
| `stdlib/LibUnwind_jll/src/LibUnwind_jll.jl` | 17 | 10 | 5 | modules |
| `stdlib/Libdl/src/Libdl.jl` | 4 | 0 | 2 | docstrings |
| `stdlib/LinearAlgebra/src/LinearAlgebra.jl` | 159 | 120 | 3 | docstrings |
| `stdlib/LinearAlgebra/src/abstractq.jl` | 198 | 120 | 3 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/LinearAlgebra/src/adjtrans.jl` | 165 | 86 | 8 | docstrings |
| `stdlib/LinearAlgebra/src/bidiag.jl` | 156 | 116 | 4 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/LinearAlgebra/src/bitarray.jl` | 23 | 20 | 145 | adjoint (`x'`) |
| `stdlib/LinearAlgebra/src/blas.jl` | 134 | 80 | 3 | docstrings |
| `stdlib/LinearAlgebra/src/bunchkaufman.jl` | 57 | 29 | 11 | bounded curlies and `where` as expressions (`Vector{<:T}`, `A{T} where T`) |
| `stdlib/LinearAlgebra/src/cholesky.jl` | 106 | 70 | 30 | docstrings |
| `stdlib/LinearAlgebra/src/dense.jl` | 129 | 85 | 95 | methods with `where` (static parameters) |
| `stdlib/LinearAlgebra/src/deprecated.jl` | 4 | 4 | — | loads |
| `stdlib/LinearAlgebra/src/diagonal.jl` | 229 | 140 | 5 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/LinearAlgebra/src/eigen.jl` | 61 | 42 | 4 | docstrings |
| `stdlib/LinearAlgebra/src/exceptions.jl` | 9 | 5 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/LinearAlgebra/src/factorization.jl` | 53 | 32 | 4 | docstrings |
| `stdlib/LinearAlgebra/src/generic.jl` | 169 | 124 | 10 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/LinearAlgebra/src/givens.jl` | 49 | 31 | 5 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/LinearAlgebra/src/hessenberg.jl` | 121 | 82 | 6 | docstrings |
| `stdlib/LinearAlgebra/src/lapack.jl` | 189 | 118 | 3 | modules |
| `stdlib/LinearAlgebra/src/lbt.jl` | 49 | 29 | 17 | macro definitions |
| `stdlib/LinearAlgebra/src/ldlt.jl` | 26 | 15 | 3 | docstrings |
| `stdlib/LinearAlgebra/src/lq.jl` | 32 | 23 | 4 | docstrings |
| `stdlib/LinearAlgebra/src/lu.jl` | 85 | 60 | 6 | docstrings |
| `stdlib/LinearAlgebra/src/matmul.jl` | 187 | 127 | 10 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/LinearAlgebra/src/qr.jl` | 89 | 53 | 4 | docstrings |
| `stdlib/LinearAlgebra/src/schur.jl` | 49 | 37 | 4 | docstrings |
| `stdlib/LinearAlgebra/src/sparse_interface.jl` | 4 | 4 | — | loads |
| `stdlib/LinearAlgebra/src/special.jl` | 133 | 84 | 51 | broadcast calls and assignments (`f.(x)`, `x .= y`) |
| `stdlib/LinearAlgebra/src/structuredbroadcast.jl` | 121 | 61 | 4 | `using`, `import`, `export`, `public` |
| `stdlib/LinearAlgebra/src/svd.jl` | 66 | 44 | 4 | docstrings |
| `stdlib/LinearAlgebra/src/symmetric.jl` | 177 | 106 | 4 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/LinearAlgebra/src/symmetriceigen.jl` | 48 | 25 | 64 | keyword methods |
| `stdlib/LinearAlgebra/src/transpose.jl` | 21 | 18 | 183 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/LinearAlgebra/src/triangular.jl` | 341 | 232 | 6 | docstrings |
| `stdlib/LinearAlgebra/src/tridiag.jl` | 193 | 102 | 6 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/LinearAlgebra/src/uniformscaling.jl` | 128 | 100 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/Logging/src/Logging.jl` | 4 | 0 | 3 | docstrings |
| `stdlib/MPFR_jll/src/MPFR_jll.jl` | 15 | 10 | 4 | modules |
| `stdlib/Markdown/src/Common/Common.jl` | 5 | 4 | 9 | other macro calls |
| `stdlib/Markdown/src/Common/block.jl` | 53 | 39 | 49 | other macro calls |
| `stdlib/Markdown/src/Common/entities.jl` | 1 | 1 | — | loads |
| `stdlib/Markdown/src/Common/inline.jl` | 46 | 16 | 11 | other macro calls |
| `stdlib/Markdown/src/GitHub/GitHub.jl` | 3 | 2 | 31 | other macro calls |
| `stdlib/Markdown/src/GitHub/table.jl` | 16 | 7 | 8 | closures that capture variables |
| `stdlib/Markdown/src/IPython/IPython.jl` | 6 | 4 | 7 | other macro calls |
| `stdlib/Markdown/src/Julia/Julia.jl` | 2 | 1 | 10 | other macro calls |
| `stdlib/Markdown/src/Julia/interp.jl` | 9 | 6 | 24 | other macro calls |
| `stdlib/Markdown/src/Markdown.jl` | 34 | 22 | 3 | docstrings |
| `stdlib/Markdown/src/parse/config.jl` | 16 | 13 | 28 | macro definitions |
| `stdlib/Markdown/src/parse/parse.jl` | 22 | 18 | 30 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/Markdown/src/parse/util.jl` | 18 | 12 | 86 | keyword methods |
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
| `stdlib/NetworkOptions/src/ca_roots.jl` | 11 | 7 | 1 | `using`, `import`, `export`, `public` |
| `stdlib/NetworkOptions/src/ssh_options.jl` | 10 | 9 | 1 | `using`, `import`, `export`, `public` |
| `stdlib/NetworkOptions/src/verify_host.jl` | 10 | 4 | 1 | `using`, `import`, `export`, `public` |
| `stdlib/OpenBLAS_jll/src/OpenBLAS_jll.jl` | 16 | 12 | 4 | modules |
| `stdlib/OpenLibm_jll/src/OpenLibm_jll.jl` | 15 | 10 | 4 | modules |
| `stdlib/OpenSSL_jll/src/OpenSSL_jll.jl` | 18 | 15 | 5 | modules |
| `stdlib/PCRE2_jll/src/PCRE2_jll.jl` | 15 | 12 | 4 | modules |
| `stdlib/Pkg/src/API.jl` | 97 | 41 | 3 | modules |
| `stdlib/Pkg/src/Apps/Apps.jl` | 82 | 42 | 1 | modules |
| `stdlib/Pkg/src/Artifacts.jl` | 37 | 12 | 1 | modules |
| `stdlib/Pkg/src/BinaryPlatformsCompat.jl` | 24 | 12 | 1 | modules |
| `stdlib/Pkg/src/CompiledCaches.jl` | 24 | 12 | 3 | docstrings |
| `stdlib/Pkg/src/GitTools.jl` | 38 | 15 | 3 | modules |
| `stdlib/Pkg/src/HistoricalStdlibs.jl` | 5 | 4 | 1 | `using`, `import`, `export`, `public` |
| `stdlib/Pkg/src/MiniProgressBars.jl` | 11 | 6 | 1 | modules |
| `stdlib/Pkg/src/Operations.jl` | 222 | 106 | 3 | modules |
| `stdlib/Pkg/src/Pkg.jl` | 108 | 84 | 3 | modules |
| `stdlib/Pkg/src/PlatformEngines.jl` | 44 | 17 | 5 | modules |
| `stdlib/Pkg/src/REPLMode/REPLMode.jl` | 57 | 34 | 3 | modules |
| `stdlib/Pkg/src/REPLMode/argument_parsers.jl` | 35 | 25 | 1 | `using`, `import`, `export`, `public` |
| `stdlib/Pkg/src/REPLMode/command_declarations.jl` | 4 | 4 | — | loads |
| `stdlib/Pkg/src/REPLMode/command_docs.jl` | 9 | 5 | 23 | string macros (`r"…"`, `big"…"`, …) |
| `stdlib/Pkg/src/Registry/Registry.jl` | 42 | 16 | 1 | docstrings |
| `stdlib/Pkg/src/Registry/registry_instance.jl` | 81 | 47 | 1 | `using`, `import`, `export`, `public` |
| `stdlib/Pkg/src/Resolve/Resolve.jl` | 33 | 14 | 3 | modules |
| `stdlib/Pkg/src/Resolve/fieldvalues.jl` | 12 | 8 | 27 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/Pkg/src/Resolve/graphtype.jl` | 68 | 34 | 28 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/Pkg/src/Resolve/maxsum.jl` | 19 | 12 | 35 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/Pkg/src/Resolve/versionweights.jl` | 12 | 10 | 30 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/Pkg/src/SATResolve.jl` | 27 | 8 | 6 | modules |
| `stdlib/Pkg/src/Types.jl` | 168 | 89 | 3 | modules |
| `stdlib/Pkg/src/Versions.jl` | 57 | 35 | 3 | modules |
| `stdlib/Pkg/src/fuzzysorting.jl` | 18 | 15 | 1 | modules |
| `stdlib/Pkg/src/generate.jl` | 4 | 2 | 36 | array literals |
| `stdlib/Pkg/src/manifest.jl` | 36 | 28 | 111 | comprehensions and generators |
| `stdlib/Pkg/src/precompile.jl` | 6 | 0 | 1 | `using`, `import`, `export`, `public` |
| `stdlib/Pkg/src/project.jl` | 36 | 29 | 4 | keyword methods |
| `stdlib/Pkg/src/utils.jl` | 20 | 14 | 4 | keyword methods |
| `stdlib/Printf/src/Printf.jl` | 65 | 48 | 2 | docstrings |
| `stdlib/Profile/src/Allocs.jl` | 44 | 18 | 1 | modules |
| `stdlib/Profile/src/Profile.jl` | 92 | 44 | 3 | docstrings |
| `stdlib/Profile/src/heapsnapshot_reassemble.jl` | 17 | 12 | 3 | modules |
| `stdlib/Profile/src/precompile.jl` | 1 | 1 | — | loads |
| `stdlib/REPL/src/History/History.jl` | 16 | 7 | 3 | modules |
| `stdlib/REPL/src/History/display.jl` | 30 | 17 | 3 | computed types in a signature (`x::typeof(f)`) |
| `stdlib/REPL/src/History/histfile.jl` | 15 | 6 | 3 | docstrings |
| `stdlib/REPL/src/History/prompt.jl` | 7 | 4 | 57 | docstrings |
| `stdlib/REPL/src/History/resumablefiltering.jl` | 15 | 9 | 13 | methods with `where` (static parameters) |
| `stdlib/REPL/src/History/search.jl` | 13 | 7 | 3 | docstrings |
| `stdlib/REPL/src/LineEdit.jl` | 342 | 283 | 3 | modules |
| `stdlib/REPL/src/Pkg_beforeload.jl` | 11 | 10 | 24 | other macro calls |
| `stdlib/REPL/src/REPL.jl` | 195 | 121 | 3 | docstrings |
| `stdlib/REPL/src/REPLCompletions.jl` | 136 | 79 | 3 | modules |
| `stdlib/REPL/src/StylingPasses.jl` | 22 | 11 | 5 | modules |
| `stdlib/REPL/src/SyntaxUtil.jl` | 21 | 8 | 1 | modules |
| `stdlib/REPL/src/TerminalMenus/AbstractMenu.jl` | 45 | 39 | 69 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/REPL/src/TerminalMenus/MultiSelectMenu.jl` | 9 | 6 | 3 | docstrings |
| `stdlib/REPL/src/TerminalMenus/Pager.jl` | 9 | 7 | 3 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/REPL/src/TerminalMenus/RadioMenu.jl` | 8 | 5 | 3 | docstrings |
| `stdlib/REPL/src/TerminalMenus/TerminalMenus.jl` | 14 | 8 | 3 | docstrings |
| `stdlib/REPL/src/TerminalMenus/config.jl` | 8 | 7 | 70 | docstrings |
| `stdlib/REPL/src/TerminalMenus/util.jl` | 4 | 3 | 4 | other macro calls |
| `stdlib/REPL/src/docview.jl` | 124 | 71 | 5 | `using`, `import`, `export`, `public` |
| `stdlib/REPL/src/emoji_symbols.jl` | 1 | 1 | — | loads |
| `stdlib/REPL/src/latex_symbols.jl` | 16 | 16 | — | loads |
| `stdlib/REPL/src/options.jl` | 3 | 3 | — | loads |
| `stdlib/REPL/src/precompile.jl` | 5 | 0 | 3 | modules |
| `stdlib/Random/src/DSFMT.jl` | 42 | 26 | 3 | modules |
| `stdlib/Random/src/MersenneTwister.jl` | 74 | 56 | 7 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/Random/src/RNGs.jl` | 31 | 25 | 55 | foreign calls (`ccall`, `@ccall`, `cglobal`, `llvmcall`) |
| `stdlib/Random/src/Random.jl` | 110 | 66 | 3 | docstrings |
| `stdlib/Random/src/Xoshiro.jl` | 25 | 21 | 6 | docstrings |
| `stdlib/Random/src/XoshiroSimd.jl` | 33 | 16 | 3 | modules |
| `stdlib/Random/src/generation.jl` | 101 | 82 | 42 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/Random/src/misc.jl` | 27 | 22 | 70 | array literals |
| `stdlib/Random/src/normal.jl` | 22 | 20 | 113 | other macro calls |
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
| `stdlib/Serialization/src/Serialization.jl` | 195 | 145 | 3 | docstrings |
| `stdlib/SharedArrays/src/SharedArrays.jl` | 85 | 35 | 3 | docstrings |
| `stdlib/Sockets/src/IPAddr.jl` | 28 | 26 | 14 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/Sockets/src/PipeServer.jl` | 11 | 5 | 3 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/Sockets/src/Sockets.jl` | 74 | 40 | 3 | docstrings |
| `stdlib/Sockets/src/addrinfo.jl` | 16 | 10 | 20 | parametric types in a signature (`x::Vector{T}`) |
| `stdlib/SparseArrays/src/SparseArrays.jl` | 114 | 63 | 3 | docstrings |
| `stdlib/SparseArrays/src/concatenation.jl` | 94 | 60 | 12 | methods with `where` (static parameters) |
| `stdlib/SparseArrays/src/constructors.jl` | 129 | 90 | 7 | methods with `where` (static parameters) |
| `stdlib/SparseArrays/src/fixed.jl` | 61 | 36 | 9 | docstrings |
| `stdlib/SparseArrays/src/higherorderfns.jl` | 295 | 247 | 3 | modules |
| `stdlib/SparseArrays/src/indexing.jl` | 110 | 83 | 12 | other macro calls |
| `stdlib/SparseArrays/src/linalg.jl` | 152 | 115 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/SparseArrays/src/matmul.jl` | 159 | 133 | 11 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `stdlib/SparseArrays/src/reductions.jl` | 87 | 50 | 9 | methods with `where` (static parameters) |
| `stdlib/SparseArrays/src/solvers/LibSuiteSparse.jl` | 12 | 5 | 3 | modules |
| `stdlib/SparseArrays/src/solvers/cholmod.jl` | 285 | 171 | 11 | modules |
| `stdlib/SparseArrays/src/solvers/spqr.jl` | 109 | 34 | 3 | modules |
| `stdlib/SparseArrays/src/solvers/umfpack.jl` | 122 | 57 | 3 | modules |
| `stdlib/SparseArrays/src/solvers/wrappers.jl` | 910 | 902 | 164 | other macro calls |
| `stdlib/SparseArrays/src/sparseconvert.jl` | 57 | 44 | 5 | `@eval` (code generation) |
| `stdlib/SparseArrays/src/sparsematrix.jl` | 255 | 178 | 11 | docstrings |
| `stdlib/SparseArrays/src/sparsevector.jl` | 274 | 199 | 5 | `using`, `import`, `export`, `public` |
| `stdlib/Statistics/src/Statistics.jl` | 111 | 86 | 3 | docstrings |
| `stdlib/StyledStrings/src/StyledStrings.jl` | 15 | 8 | 3 | modules |
| `stdlib/StyledStrings/src/faces.jl` | 20 | 10 | 34 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/StyledStrings/src/io.jl` | 19 | 12 | 46 | docstrings |
| `stdlib/StyledStrings/src/legacy.jl` | 11 | 8 | 7 | modules |
| `stdlib/StyledStrings/src/precompile.jl` | 31 | 20 | 3 | string macros (`r"…"`, `big"…"`, …) |
| `stdlib/StyledStrings/src/styledmarkup.jl` | 35 | 20 | 6 | docstrings |
| `stdlib/StyledStrings/src/theme.jl` | 40 | 26 | 114 | docstrings |
| `stdlib/SuiteSparse/src/SuiteSparse.jl` | 8 | 6 | 3 | modules |
| `stdlib/SuiteSparse_jll/src/SuiteSparse_jll.jl` | 50 | 44 | 4 | modules |
| `stdlib/TOML/src/TOML.jl` | 35 | 22 | 3 | docstrings |
| `stdlib/TOML/src/precompile.jl` | 1 | 0 | 1 | unclassified |
| `stdlib/Tar/src/Tar.jl` | 37 | 23 | 1 | docstrings |
| `stdlib/Tar/src/create.jl` | 16 | 7 | 11 | keyword methods |
| `stdlib/Tar/src/extract.jl` | 46 | 29 | 13 | keyword methods |
| `stdlib/Tar/src/header.jl` | 10 | 8 | 44 | methods of another module's function (`Base.f(x) = …`) |
| `stdlib/Test/src/Test.jl` | 195 | 110 | 3 | docstrings |
| `stdlib/Test/src/logging.jl` | 27 | 13 | 3 | `using`, `import`, `export`, `public` |
| `stdlib/Test/src/precompile.jl` | 1 | 0 | 1 | other macro calls |
| `stdlib/UUIDs/src/UUIDs.jl` | 16 | 11 | 3 | docstrings |
| `stdlib/Unicode/src/Unicode.jl` | 19 | 10 | 2 | docstrings |
| `stdlib/Zlib_jll/src/Zlib_jll.jl` | 15 | 12 | 4 | modules |
| `stdlib/Zstd_jll/src/Zstd_jll.jl` | 25 | 16 | 5 | modules |
| `stdlib/dSFMT_jll/src/dSFMT_jll.jl` | 15 | 12 | 5 | modules |
| `stdlib/libLLVM_jll/src/libLLVM_jll.jl` | 16 | 11 | 5 | modules |
| `stdlib/libblastrampoline_jll/src/libblastrampoline_jll.jl` | 20 | 16 | 5 | modules |
| `stdlib/libpicosat_jll/src/libpicosat_jll.jl` | 15 | 12 | 10 | modules |
| `stdlib/nghttp2_jll/src/nghttp2_jll.jl` | 15 | 10 | 4 | modules |
| `stdlib/p7zip_jll/src/p7zip_jll.jl` | 17 | 12 | 4 | modules |

## Earlier measurements

**At `e469089d0` with Julia 1.14.0-rc2 (2026-12-28, #3099): 10,317 of 17,445 → 11,000 of 17,465
statements lower (59% → 63%).** Two things changed at once, as for the
[Base inventory](base-inventory.md#earlier-measurements): the reference Julia moved from 1.14.0-rc1
(`31c5bbd047`) to rc2 (`ca0c5c992f`, #3133), and Verne's lowering and eval took 159 commits since
`7087fd688`, with one detector change (#2675, destructuring parameters). With rc2, two external pins
moved: Downloads from `dd25dc029d` to `edcb7a1494` (149 statements to 167) and LinearAlgebra from
`39f5b3e059` to `bd21c6f10f` (3,760 statements either way); REPL's `REPLCompletions.jl` gained 2
statements. The run was `tools/typescript/src/inventory.ts`'s; the earlier ones were
`tools/python/inventory.py`'s. The stopped statements fell from 7,128 to 6,465. Files that lower in
full went from 12 to 14 (Pkg's `REPLMode/command_declarations.jl` and REPL's `options.jl`), files
that lower half or more from 179 to 214, and files that lower nothing from 16 to 15. Keyword methods
fell from 1,046 statements stopped to 705 (26 stopped alone to 1), `x::T` from 1,085 to 821,
docstrings from 886 to 734 (9 to 3), `try` from 351 to 245 (59 to 0), array literals from 296 to 198
(61 to 6), named tuples from 84 to 53 (12 to 3), parametric types (`struct S{T}`) from 223 to 199
(83 to 73) and destructuring parameters from 40 to 26 (4 to 0). Unclassified statements went from 37
to 34 (see the summary).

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
