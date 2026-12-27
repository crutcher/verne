# How much of Base runs the same after Verne lowers it?

This folder lowers methods of Julia's `Base` with Verne's own parser and lowerer, installs them in Verne's kernel in place of the originals, and compares calls. Verne accepted 6,316 of 13,273 statements, and 1,877 of the 1,897 methods that ran agreed on every counted input. The run was then stopped, because calling a function in two worlds can by itself change the answer on this kernel, so these are observations from before the stop and neither the translation nor the kernel is proved.

The only silent disagreement also occurs with the image's original code. The original survey reduced three loud failures to ordinary Julia programs, one new and two known.

## Repeat on a new checkout

Use Julia 1.14.0-rc1, its source checkout and a kernel image from that binary. Set `EVAL_WORK` to an absolute scratch directory and `JULIA_SRC` to the rc1 source checkout. From the repository root run

```sh
nice -n 19 bun docs/frontier/rfc02/own-lowering/check.ts
```

`JULIA` and `IMAGE` override the defaults in `inventory.ts` lines 5–11. The image defaults to `$EVAL_WORK/../base.img`. Use the checkout's `base/`, because the installed directory includes generated files. Use trusted sources and images. The interpreter has access to the host. All native runs use `-O1 --startup-file=no --threads=1 -C x86-64`.

The command builds the unproved kernel and lower driver, repeats the inventory, compares bodies and tests the world control. **When the control fails** it writes a code comparison to `$EVAL_WORK/table.tsv` with no calls credited. That is the current result. [The checked-in table](table.tsv) keeps the observations made before the stop. The final four columns can be reproduced without installing anything in `Base`.

When the control passes, three workers test selected signatures (`check.ts` lines 10–24, `run.ts` lines 81–103 and `table.ts` lines 14–67). Each starts a fresh kernel. The limit is 240 million steps or 90 seconds. The scratch directory holds the statement list, `bodies.json`, call plan and `results.json`. For a result's `key`, look under `runs/KEY.jl` and `runs/KEY.json` for the program, exit code, stdout in hex and diagnostic log. The cache key covers kernel, image, step budget and program. A new directory forces fresh executions. Review differences even if they have a label. Labels use observed exception patterns. Unknown differences and changes to stdout fail the command after writing the table.

## Why the run stopped

Run `nice -n 19 bun docs/frontier/rfc02/own-lowering/control.ts`. [worlds.jl](worlds.jl) installs nothing. Both calls use Julia's lowerer.

```julia
x = CartesianIndices((1:0,))
a = Base.get_world_counter(); b = Base.get_world_counter()
for w in (a,b); println(typeof(Base.invoke_in_world(w, zero, x))); end
```

Native rc1 prints `Vector{CartesianIndex{1}}` twice. The kernel prints `Vector{Union{}}` then `Vector{CartesianIndex{1}}`. This is silent. [inference.jl](inference.jl) asks for the result type of `_iterator_upper_bound` on the generator behind this map. Native rc1 gives `CartesianIndex{1}` twice. The image gives `Union{}` then `CartesianIndex{1}`.

On the nonempty range `1:2`, [sequence.jl](sequence.jl) replaces the unrelated `Base.negate` through Julia. Old then new gives a TypeError then a vector. Repeating gives the same pair. Starting in the new world gives four TypeErrors. Omitting the replacement reproduces both patterns. So we cannot attribute the change to the definition of `negate` or `zero`.

A second check, whose script is not in this folder, ran all three inputs (`1:2`, `2:4` and `1:0`) without replacement. Starting in the newer world made both worlds wrong on every input. Agreement can hide a kernel error.

`zero` maps over the array. Collection uses the inferred type for empty output. On nonempty input it checks a type assertion after collecting. The bottom type is a subtype of `Type`, so the assertion then expects type objects and rejects Cartesian indices (rc1 `base/abstractarray.jl` lines 1225 and 3484, `base/array.jl` lines 805–830 and 858–872).

In the kernel, adding a method to an image function disables saved inference answers even for unrelated functions. Fresh answers are cached by world (`crates/verne/kernel/src/step.rt` lines 289–363). The control also shows that with Verne's replacement of `negate`, `map(esc, Any[])` requests inference where the unchanged image uses a saved answer. Both return `Vector{Expr}`. For the nonempty `zero` control both worlds request inference. The cache rule alone does not explain the wrong answer. Why inference depends on call order is open.

## Compare code without replacement

`check.ts` also compares code. The splitter found 13,273 statements. 6,957 were refused and 6,316 passed. Of these, 4,877 have 5,117 method instructions. 4,781 statements have explicit definitions. We paired **4,823 bodies in 4,684 statements** with the already lowered methods in native rc1.

| First match | Bodies | Meaning of `shape` |
|---|---:|---|
| exact | 312 | The two dumps have the same slot names and instructions. |
| aligned | 327 | Every instruction pairs under the renumbering rules. In this sample only the slot lists differ. |
| slot reads | 1,642 | Straight-line instructions agree after folding standalone slot reads. |
| other | 2,542 | Neither comparison settles the difference. |

Bodies are matched by statement line span, method name and arity, with a unique candidate required on each side (`bodies.jl` lines 1–23 and `compare.ts` lines 10–91). This can miss a macro, an overload or a nested definition. A site match cannot establish signature equality. Julia supplies `Base.uncompressed_ast` from its method table. The common printer calls the defining module `Main` and omits source locations (`tools/julia/difftest/lower.jl` lines 98–149). Verne's side is the standalone lower driver's output, before translation into the image.

`bodies` counts pairs and `shape` lists one category per pair. `aligned` counts instruction pairs from `tools/typescript/src/ir_parity.ts` lines 290–342. References must agree under the pairing. `longer` sums the larger instruction count in each pair. In total 24,696 of 81,420 positions align before folding. For straight-line code the second test substitutes direct slot operands for standalone reads and renumbers results. It keeps slot numbers, ignores slot names and skips assignments and branches. These are shape tests only.

In `zero(x::AbstractArray)` both bodies read `map` and `zero`. Julia calls `%1(%2, _2)` and returns `%3`. Verne reads `_2` into `%3`, calls `%1(%2, %3)` and returns `%4`. So neither a textual difference nor two different answers in the kernel are enough to diagnose a lowering mistake.

## Calls before the stop

The survey ran in stages, before the world control was added. The scripts that recount its saved runs, and the runs themselves, are not in this folder. The counts below are kept in [table.tsv](table.tsv).

| Accepted statements | Count | Witnessed methods | Count |
|---|---:|---|---:|
| same | 1,867 | agreed on all counted inputs | 1,877 |
| different | 19 | at least one difference | 20 |
| not called | 4,430 | total witnessed | 1,897 |

Of 1,897 methods, 1,477 belong to `Base` itself, 271 to `Base` submodules and 149 to `Core` in the same source tree. **1,666 had at least three inputs**, including 1,310 in `Base` itself. 1,392 had at least three pairs of returns. 192 only threw. The inputs include 121 from documentation, 69 from conformance programs, 8,170 from type search and 17 extra cases. All 8,377 pairs agreed on stdout, including 46 with nonempty output.

| Diagnostic group | Statements | Methods | Differing pairs | Effect |
|---|---:|---:|---:|---|
| Lost keyword names | 14 | 15 | 60 | loud |
| Dotted operator | 1 | 1 | 5 | loud |
| Negative literal power | 3 | 3 | 3 | loud |
| Kernel inference control | 1 | 1 | 3 | two loud, one silent |

8,306 pairs agreed, including 1,374 matching throws. Of 71 differences, 58 changed a return to a throw and ten changed the exception. The three differences also seen without replacement were two throws becoming returns and one change of element type. Both arities of `unescape_string` fail in the same statement. For `_vec_axis` and `escape_raw_string`, one overload fails and one agrees. These observations give no population estimate.

The `detail` labels group differences by diagnostics (`table.ts` lines 45–56). The reductions below reproduce each translation failure. They do not establish the cause of every call in its group.

The pilot selected 1,907 trials at 60 million steps. The second pass saved 608 attempts before the stop. We take the newer complete comparison where available (606 methods), then fill gaps from the pilot (1,291). The table rejects repeated image IDs. Of 2,186 selected sites across the plans, 241 lacked a finished run, 44 stopped in the kernel and four pilot comparisons were inconclusive. The pilot used a stricter identity test on exception fields. It removed duplicate input tuples in native rc1. The second pass also checked for duplicates inside the kernel. The SHA-256 prefixes of the image and final kernel are `6b5a4502e367e713` and `5348fdff9508e47f`.

[objects.jl](objects.jl) repeats calls on native Julia without replacement. Comparing two fresh results with `isequal` gives false for SyntaxContext and Syntax. A scratch vector of strings raises UndefRefError. Giving `raise_match_failure` an integer instead of a signature produces MethodError arguments containing a fresh IOBuffer. These four cases receive no credit (rc1 `base/syntax.jl` lines 3–6, 19–25, 43–60, 70–71 and 643–650, `base/sort.jl` lines 503–506 and `base/reflection.jl` lines 316–320). The later trial of `getproperty` matched after accounting for the world in UndefVarError. For two `repeat_inner_outer` methods, scalar arguments made fresh vectors inside MethodErrors. The table uses the later trials with ranges and count tuples. The pilot's scalar calls remain inconclusive.

## See one replacement

After building, use

```sh
nice -n 19 bazel-bin/crates/verne/kernel/kernel_unproved "$EVAL_WORK/../base.img" run docs/frontier/rfc02/own-lowering/one.jl --show --stats
```

This installs `negate(x) = -x` from `base/int.jl` line 96. It is a private name in `Base`. The inputs 7, 0 and -19 give -7, 0 and 19 in both worlds. The `pair` lines show image method 92624576. The replacement ID is local to the process and can change on replay. Compare the two IDs within each run. The displayed IR still says `Main` for the current module. The translator resolves it in `Base`.

References to kernel files below are relative to `crates/verne/kernel/src/`, and describe the source.

* The wrapper goes through Julia's lowerer in the image. Its one call of `verne_include` reaches `front_include` (`cfuncs.rt` line 1551). With a tuple in place of the filename it asks for a comparison. With a string it performs a normal inclusion. The module now travels with the source and the code writer. It determines the globals seen during lowering, the bindings read by the body and where the thunk installs methods (`front.rt` lines 266–358, 465–483, 528–539, 588–626). This does not add import syntax to the lowerer.
* The kernel advances the world on insertion and retires the old method with the equal signature (`methods.rt` lines 179–197, `dispatch.rt` lines 186–224). The trial asks dispatch in the world just before insertion and just after. Both calls run after installation, on the same argument values. Each process starts from the image. A default argument can install several methods from the one statement.
* A trial requires one Verne statement, an original image method, its retirement, a live method added by that inclusion, equal signatures, distinct input tuples by Julia identity and matching modules (`front.rt` lines 171–264). For each call the profiler is armed for the very next step. A sample must name the selected method, even for a one-instruction body (`step.rt` lines 831–845, 1029–1041, 1250–1279, 1439–1446). A successful lookup alone earns no credit.
* The comparison checks return versus throw, then Julia identity (`egal`) (`front.rt` lines 71–167). For distinct objects of the same non-bits type the fallback is `isequal` in the old world. This can observe equal collection contents. For fresh syntax objects the trial also compares fields through four levels of Syntax, SyntaxContext and ScopeLayer. Exceptions must have the same type and matching fields. For `MethodError` and `UndefVarError` the world field may differ only as the two requested worlds do. Short printed descriptions are diagnostic. They never decide equality. The host flushes around each call. `table.ts` lines 14–59 check the stdout bytes, the old method's name, file and line, and both IDs.

## Read the denominators

The splitter is the Julia block in [the inventory](../../../design/base-inventory.md) lines 449–661. It descends into modules. `inventory.ts` sends the exact byte slices to the lower driver's `ir` operation, which starts with a fresh environment per request (`crates/verne/lower/driver/src/main.rt` lines 126–148 and 280–310). The old script checked for a bare error before decoding but missed an encoded lowering error. This survey also rejects decoded `error` or `ill`. As in the inventory, module wrappers and foreign calls are out even when their syntax gets through (inventory lines 715 and 831–835).

* `file` is relative to `base/`. `stmt` and `line` start at one. `byte` starts at zero. `size` counts bytes. A docstring can put the start of the statement several lines above the method.
* `definitions` counts accepted `define_method` instructions. It includes constructors, closures and default argument wrappers. `name` lists the names in that IR. A statement, an instruction and a live method are different units.
* **refused** means outside the inventory's accepted set. **not called** means no complete witnessed comparison counted. The detail gives the reason. This includes stops during a trial, even if a prefix finished.
* **same** means every counted pair from this statement agreed. **different** means at least one disagreed. A row can have untested overloads in either case. `methods` counts distinct old IDs. `calls` counts paired inputs, `both_threw` pairs of exceptions and `differences` disagreeing pairs. The next column gives the module, old ID, new ID, input count and differing pair count for each tested signature. IDs are kernel object offsets. New IDs are local to the process.

`plan.jl` (lines 1–6 and 47–140) indexes rc1 methods by file and line. Only names from the accepted IR are sought. The planner looks throughout the statement's line span. It uses `which` on the types of prospective arguments. It takes literal calls from single documentation prompts and the conformance sources, then cycles through typed values including signed and unsigned integers, booleans, strings, characters, tuples and ranges. The typed search stops once it has five tuples. For a few helpers, `run.ts` adds edge cases or supplies domain inputs such as predicates and dimension tuples. The probe extracts inputs from examples. A name may be shadowed in the original example. The kernel checks actual dispatch again.

## Three-line reductions

Run `nice -n 19 bun docs/frontier/rfc02/own-lowering/examples.ts`. Each program below runs on native rc1 and in the same image with both front ends. The command also prints rc1's `Meta.lower` and saves the kernel traces. All three failures were loud in the original survey. "New" means absent from the earlier [front-end survey](../front-end/README.md) lines 58–82 and from issues 962, 1992, 2046, 2265 and 2266. The earlier survey at line 104 noted a different lowering for positive powers with no observed failure.

### New at the translation boundary: negative literal powers

```julia
f(x) = x^-1
x = 2.0
println(f(x))
```

Julia prints `0.5`. In the original survey Verne raised `UndefVarError` for `Core.literal_pow`. The translation treated the internal `Core.literal_pow(^, x, -1)` as an actual `Core` binding. It now emits `Base.literal_pow(^, x, Val(-1))` (`front.rt` lines 701–715, C36). Changing the module alone would leave the third argument wrong (`crates/verne/lower/src/lib.rt` lines 220–241, `crates/verne/lower/src/tests.rt` lines 603–612, `front.rt` lines 465–483 and rc1 `base/intfuncs.jl` lines 453–479). This failure affected the combined path. Verne's separate evaluator is outside this test.

In the survey the image returns the following Float64 bits. The replacements all throw on their sole input, the type `Float64`.

| Method in Base.Math | rc1 source in base/ | Bits in hex |
|---|---|---|
| H_SMALL_X | special/hyperbolic.jl line 20 | 3e30000000000000 |
| ATAN_SMALL_X | special/trig.jl line 474 | 3e40000000000000 |
| ACOS_X_MIN_THRESHOLD | special/trig.jl line 658 | 3c60000000000000 |

### Known: keyword names, #2046

```julia
f(x) = range(1, length=x)
x = 2
println(f(x))
```

Julia prints `1:2`. The other path gives `Core.kwcall` a tuple of values without the names Julia puts in a named tuple. The trace catches the `MethodError` before the reduced program runs out of steps displaying it. The survey traps the exception value directly. A branch matters here. `Base.escaped_char_width` returns 1 on both sides for `'a'`. On `'\n'` Julia returns 2 and the new body throws (rc1 `base/strings/io.jl` lines 196–200 and `front.rt` lines 706–712).

### Known: dotted operators, #2093

```julia
f(x) = x .// 2
x = 1
println(f(x))
```

Julia materializes a broadcast and prints `1//2`. Verne looks up a function named `.//` and raises `UndefVarError`. In the library the lookup fails in `Base`. The method is `//(X::AbstractArray, y::Number)` in rc1 `base/rational.jl` line 154. The input `(1:3, 2)` normally returns `Rational{Int64}[1//2, 1, 3//2]`.

## What this leaves out

This is a sample chosen for reachability. `run.ts` lines 6–80 restrict it to selected files and operations. Many signatures need internal objects, mutable state, callbacks or a host resource. Others have no matching site, a different defining module, or only one sampled input such as `Type{Float64}`. The typed search skips varargs, zero arguments and more than four arguments. It can miss useful inputs and can pass meaningless ones to private functions. Equal errors can tell us little about normal use.

We do not compare warnings, stderr, source locations, backtraces, timing, side effects on shared state or object identity across runs. We use the same kernel on both sides. A bug in that kernel can affect both. Adding a method can invalidate cached inference answers (`step.rt` lines 289–303). An unfinished run earns no credit. This says nothing about loading every definition together, later callers or running a whole `Base` built by Verne.
