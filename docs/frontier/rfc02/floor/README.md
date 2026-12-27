# The floor under Base

This folder lists what it takes to load the first 29 files of Julia's `Base`: builtins, intrinsics and C calls. There are 42 names through `boot.jl` and 90 through `float.jl`, measured on 1.14.0-rc1 on x86-64 from a fresh `Core`. The list is not proved minimal.

[order.tsv](order.tsv) is the smallest list we can justify.

| Through | boot | essentials | int | float |
|---|---:|---:|---:|---:|
| Names, with inferred ones | 42 | 68 | 79 | 90 |

Cited source lines were read, not run. An evaluator has to supply the initial types, primitives, `Core` and `Main`, parsing, lowering, dispatch, worlds and control flow (rc1 `src/init.c:595–620` and `src/toplevel.c:233–267,679–695`). Module creation, `export` and `public` are evaluator operations, so those files need no primitives. Boot includes optimized_generics at 1317. Base_compiler resumes after each include. Its file total covers lines 1–333. Only 15 names beyond boot are needed up to entry into coreio.

## Build these paths first

* `jl_toplevel_eval_in` is called at `boot.jl:293`, before `Core.eval` exists (615). `src/toplevel.c:830–864` falls back to native eval. At `94313f993` the definition stopped there without a Julia hook. It can now run an already lowered thunk ([Calls.antt](../definition/src/Calls.antt#L128), lines 128–138 and 166–170).
* `boot.jl:412` reaches `jl_resolve_typegroup` (lines 396–415). Ordinary structs use type groups. Keep `_structtype` too for generated closures. We saw 43 foreign calls each to `jl_lower` and `jl_method_def`. Default constructors generate lambdas (`essentials.jl:1373–1519`). Definition table line 201 puts the expression first. rc1 takes the module first and uses flisp before `Core._lower` exists (`src/ast.c:1199–1227`). We ran `export foo` through both. The cold result is `:export`. With `Base` loaded it is a thunk (calls/bootstrap.out and runtime.out).
* [load.tsv](load.tsv) has 38 builtins, 31 intrinsics and 21 ccall targets. For synchronous output, stubbing flush and the two ABI queries is probably enough. Preserve progress bytes, paths, real type and binding identities and callbacks. Keep a logical stdout cell for the `cglobal` read.

## Differences

The following comparison describes `94313f993`. Lines refer to `definition/table.tsv`, `definition/src`, `crates/verne/eval/builtins.tsv` and `crates/verne/eval/specs`. That table lacked eight C names and a row for `cglobal`. [Six names](../definition/table.tsv#L440) were added later. Of the 21 C targets only `jl_get_fenv_consts` and `jl_sizeof_jl_options` are still absent, and `cglobal` still has no code. `jl_lower` says prelude. Twelve names have builtin keys on `main`. Other links to `main` are related IR paths. Dashes mean no match.

* `Calls.antt:335–343` ignores using flags. `Define.antt:541–556` stops on a binding conflict where rc1 warns. Lines 181–188 need lowered method code. rc1 converts the installer's three lambda expressions (`src/method.c:1367–1372`). `main` uses its own methods and `Main` globals (`EvalIr.antt:529–574`). Its ccall lowers to a global call (`docs/design/base-inventory.md:117–119`).
* rc1's `_equiv_typedef` returns true for matching declarations with different field types (calls/types.out). It checks the name and ignores field types (`src/builtins.c:2780–2848`). `Define.antt:469–475,515–529` does the reverse. Type-group reuse only handles singletons (489–493). `main` has separate reserve and fill steps (`EvalIr.antt:613–619,675–706`).
* In rc1, `fieldtype(Tuple{Int}, 2^32+1)` gives `Int64`, because it narrows the index to C `int` (`src/builtins.c:1346–1349`). `TypeRows.antt:424–473` keeps the full index and gives `BoundsError` here. `main` refuses far indices (`Reflect.antt:246–259`) and limits `getfield` to tuples and `Int64`. Its float intrinsics specialize on `Float64` and `Int64` (`Builtins.antt:954–961,1026–1078`).
* In rc1, two zero-length `Memory` allocations compare identical. It shares the empty instance and charges an extra byte only for unions (`src/genericmemory.c:55–66,92–93`). `Memory.antt:35–41` calls new even at zero and charges that byte for every element in the allocation limit check.
* The definition leaves resource stops to the host (`definition/ARCHITECTURE.md:27`). The fieldtype depth guard signals missing coverage. `main` distinguishes unsupported operations, 32-bit type handle limits (`Reflect.antt:45–57`), fuel exhaustion and stack overflow (`EvalIr.antt:274–278,796–816`).

## Repeat the count

The stored sheets use the definition table at `94313f993`. Both `--trace` and `--logs` rewrite the sheets before comparing them byte for byte. The table has changed since, so today they differ even with identical traces. Use a scratch copy.

[counts.tsv](counts.tsv) counts per file and [floor.tsv](floor.tsv) per name. "Lower" counts distinct names in printed thunks or installed bodies. "Load" includes inferences, macro expansion, eval and calls into earlier files. Include work belongs to the caller. "Method only" counts body references with no load evidence here. Of 232 such file/name pairs, 65 have load evidence elsewhere. Check `first_load` for use in earlier or later files. A skipped thunk branch like `_equiv_typedef` at boot:258 need never run.

These are GDB counts on the official Linux binary. All 29 files returned before the expected failure, "no compiler is available to write the image". It saw 2,739 lower entries, 2,728 thunks and 2,697 method installations including generated code. rc1 lowers each form (`src/toplevel.c:875–934`), and the IR pass prints the inputs to `jl_eval_thunk` and `jl_method_def`. Matching printed references against names.jl can miss indirect names or misread quoted data.

`hit` and `min_hit` come from runs with normal compilation and with `--compile=min`. Locations give the first enclosing file and line, sometimes none in eval. Foreign entries count calls from anonymous JIT code and exclude C helpers. 87 distinct names were hit, including 19 of 21 ccall targets. The other two, `jl_string_ptr` and `jl_symbol_name`, probably compile to address arithmetic (`src/ccall.cpp:2005–2026`). Stdout implies `cglobal` (`boot.jl:976`). Inlining, tail calls and untraced non-Julia libraries could hide more. Nothing proves the sets minimal. Listed errors cover only these checks and examples. A compiled `Core._svec_len(())` trapped. The replay uses `invokelatest`.

To repeat, run `nice -n 19 bun docs/frontier/rfc02/floor/check.ts --trace` from the repository root, with `EVAL_WORK` set to a scratch directory and `JULIA_SRC` to the rc1 source. Use `--logs` to reuse traces, or omit both flags to check only examples and tables. The replay matched 335 stdout lines. The sheet shows 323. It takes cold results for two names also run warm and omits two outside the load set. All Julia runs use `-O1 --startup-file=no --threads=1 -C x86-64`. Sheets use definition keys (`egal` for `===`, `subtype` for `<:`, trailing `!` dropped). Sources are rc1 `src` unless marked `base`. Lowering is needed from boot, before the first explicit `jl_lower` ccall in essentials.
