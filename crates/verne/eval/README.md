# eval: the interpreter of M4

M4's interpreter (#286, under #23): its builtins, called by name, and `eval` over [`ast`](../ast)'s
`Expr`. Each is written as a spec in `specs/` and proved equal to it. The command line (#291) and
the conformance run (#292) use it.

**Use it when** you need to run an M4 program (`eval::run`), run lowered code (`eval_ir::run_ir`,
#336), or call one of Julia's builtins as M4 has them, by name, on [`base`](../base)'s values.

**Not for** the builtins' arithmetic itself, which is `base`'s (`int64`, `float64`, `print`).

**The tree evaluator never optimizes** ([ADR 0011](../../../adr/0011-plain-tree-evaluators/README.md)):
`eval::run` is the reference that the difftest and lowering's front proof are judged against, so it
is written to be read. No caches, fast paths, specializations or clever data structures in it;
speed belongs in `eval_ir`, the machine or later JIT work.

## Who can tell two runs apart?

When a rewrite changes which cells or types are created, compare surviving values by a map of their
handles. For the IR machine and recursive evaluator, equal code, start, fuel and synchronous binding
give the same exchanges and ending. A pass that drops a cell must say which exchanges it may omit
and what the binding can see (#4037).

| Observer | What distinguishes the runs, or what rules it out |
|---|---|
| Address as an integer | `Core.bitcast(UInt, ccall(:jl_value_ptr, Ptr{Cvoid}, (Any,), r))` shows how many addresses were asked before `r`'s, as they are numbered in the order in which they are first asked (#4000). An extra `C(1)` before `r = C(2)` changes nothing: [both runs print 4294967296](../../../tests/conformance/run_check/src/pointers.rt). A pass that drops, adds or reorders a first ask moves the numbers. Julia's raw addresses vary. |
| Integer made a pointer | Cast 4294967296 to `Ptr{Int}` before and after the first allocation. The two pointers compare equal, with the allocation and without it, as in Julia rc2: a number that was guessed keeps its place, and no cell gets it later (#4000). [The test](../../../tests/conformance/run_check/src/pointers.rt) uses `Core.Intrinsics.bitcast` and compares the pointers without loading through them. |
| Identity, `===` | [`egal-cn`](lemmas/Identity.antt) preserves the builtin's result under an injective map of cell handles, with type handles fixed. [The paired tests](../../../tests/conformance/run/observer_identity_before.jl) distinguish an alias from a different cell with equal fields. |
| Null plus an address | Null has no cell, so `Core.Intrinsics.add_ptr` of null and a cell's address gives a pointer that isn't `===` to the cell's pointer. Julia rc2 says that they are the same. No theorem or test before #4017 is repaired. |
| Room for cells | [`answered`](specs/EvalIr.antt) stops at a heap length of 2^32 before asking the binding. [`unsupported-never`](lemmas/Laws.antt) says a catch cannot take that stop. If the longer heap has room for a cell, so does the shorter one. The host can still see different endings at the limit. No general two-run room theorem yet. |
| Binding denies an allocation | [`grant`](specs/EvalIr.antt) turns `out_of_memory` into R4832 today. [`refused-never`](lemmas/Laws.antt) makes it uncatchable. A pass whose argument needs allocation to succeed must assume successful grants. [With no memory left](../../../tests/conformance/run_check/src/observers.rt), an unused `C(1)` ends the run and the program without it prints. A catchable exception is pending #3601. |
| Fuel | The host can observe `OutOfFuel`. [`run_of-agrees`](specs/Interaction.antt) compares the engines at equal fuel. A rewrite that changes how many steps are needed requires its own argument about cut runs (RFC 15, [#4113](https://github.com/crutcher/verne/pull/4113), decision 3). With the least fuel that `f(x) = 2` needs, [`f(x) = (x + 1; 2)` runs out](tests/src/eval_ir_tests.rt). |
| Call depth | The host can distinguish a depth stop from a return. [`a_semantics_sets_the_call_depth`](tests/src/eval_ir_tests.rt) runs the same recursion at limits 2 and 3 on both evaluators. [`overflow-never`](lemmas/Laws.antt) rules out catching the stop. With a depth of 1, [`f(x) = g(x)` stops and `f` with `g`'s body returns](tests/src/eval_ir_tests.rt). A pass that changes depth needs its own argument. |
| Backtrace | [`backtrace`](specs/EvalIr.antt) exposes suspended callers at a machine stop. The [evaluator tests](tests/src/eval_ir_tests.rt) check the stopping trace for both roots. A pass that changes callers must account for host-visible frames. No pass theorem yet (#3825). |
| An exception's path | [`Machine.flight`](specs/EvalIr.antt) lists the activations that an exception has left, and `Raised` keeps the statement where it was caught and the callees it had left (#3825). [Dropping an unused `x + 1` changes the path, and so does inlining a call](tests/src/eval_ir_tests.rt), with the same ending in both evaluators. A host that holds the machine sees it. A program can't until `catch_backtrace` works: in Julia rc2 [this one](../../../tests/conformance/unsupported/observer_path.jl) prints `true false`. That no step reads a path is the next layer of #3825. So a pass that moves statements or calls has to say that it changes the paths, and a relation between two machines needs a map of statements for them. |
| Reflection | `code_lowered` can expose a rewrite of the body it inspects: in Julia rc2 [this program](../../../tests/conformance/unsupported/observer_code_lowered.jl) sees an unused `x + 1`. Verne refuses it, and is meant to show lowering's own output (#1690). No general theorem yet (#1711). |
| Not supported yet | `objectid`, `hash` and `IdDict` of a mutable, `pointer_from_objref`, `Base.summarysize`, finalizers, `WeakRef`, `stacktrace`, `gensym`, `time_ns` and `@allocated` are refused, so no program sees a difference through them. Programs that see one in Julia rc2: [`objectid`](../../../tests/conformance/unsupported/observer_objectid.jl), [`hash`](../../../tests/conformance/unsupported/observer_hash.jl), [`IdDict`](../../../tests/conformance/unsupported/observer_iddict.jl), [`pointer_from_objref`](../../../tests/conformance/unsupported/observer_objref.jl), [`gensym`](../../../tests/conformance/unsupported/observer_gensym.jl). The change that adds one gives it a row of its own. With `hash` of a mutable, that row includes the order of a `Dict`. |
| Type creation order | The [paired tuple tests](../../../tests/conformance/run/observer_type_before.jl) print the same type with and without a prior tuple type construction. Type handles also need a map. No general theorem for the type table here yet (#4008). |
| World numbers | An echoing binding makes `Base.get_world_counter()` show the raw version, so [a method that nobody calls changes the number](../../../tests/conformance/run_check/src/observers.rt), in Julia too. The [world-age tests](../../../tests/conformance/run_check/src/worlds.rt) check a binding that answers with ranks. [`ranked-alike`](lemmas/WorldAgeEquivalent.antt) relates recorded runs under that binding, given its hypotheses on the renaming, start, room and wrapped binding. |
| Binding requests and replies | The binding can see allocations and raw handles in address and foreign requests. [`run_of-agrees`](specs/Interaction.antt) preserves the exchanges and ending for both engines with the same synchronous binding. A pass that omits an allocation needs a weaker exchange comparison. No theorem here for when each engine is ready for a reply (RFC 15, entry 99). |
| Part of a failed write | A file can hold some of the bytes of a write that failed. The program gets the same error either way, and the binary's record says that nothing got out. A host that compares files sees the difference. No test before #4102. |
| Addresses across `include` | A file and what it includes share one list of addresses, in the order in which they are first asked (#4000), so an ask in one moves the addresses that the other prints, and an allocation doesn't. [The test](../../../tests/conformance/multi/addresses/main.jl) has one box's address asked in the file and another's in the included one, and each stays its box's. |
| Inputs recorded by turn | Dropping a silent turn can move the turn at which an input is seen. No theorem or Verne test yet (#4051 and RFC 14). |
| File or interactive display | [`C(1)` alone](../../../tests/conformance/run/observer_bare_value.jl) writes nothing in a file. An interactive Julia prompt displays `C(1)`. The [file driver](../cli) has no interactive prompt. A rewrite for a prompt must also preserve the value selected for display. |

### Where a cell handle becomes a plain number

- [`PointerCells`](specs/PointerCells.antt) carries the handle in the pointer from `jl_value_ptr`
  and makes a cast request. [`Reflect.cast_asked`](specs/Reflect.antt) routes it to the binding.
  The recursive path uses `Reflect.cast_out`, and the machine uses `EvalIr.of_cast` and
  `EvalIr.answered`. [`Foreign.digits`](specs/Foreign.antt) takes the place of the cell's region ([`Regions`](specs/Regions.antt)),
  not the handle, and returns `(i + 1) * 2^32` for places `i` below `2^32 - 1` and zero otherwise. `counted` uses it.
  `default`, `refuse`, `poke`, and `shift` answer 0, which is no address. `move` shifts the digits when the sum is below
  `LAST_HANDLE`, then falls back to the region's own digits. `feed` may supply its own reply, and
  `ranking` forwards the request. `Foreign.addressed` adds the offset modulo 2^64 and returns an
  `Int` or `UInt`. Casting a number back uses the separate resolve request.
  A [round-trip test](../../../tests/conformance/run/observer_pointer_roundtrip.jl)
  checks the pointer and its load.
- `Foreign.cell_buffer` copies the handle to `Buffer.place`. `buffers_of` and `call_request`
  pass it to the host, along with tagged values in the operands. An address request also carries
  the raw handle. An embedder can observe these fields directly. The field byte codec refuses to
  serialize a reference or a pointer into a cell.
- [`ValueHash.ptr_oid`](../types/specs/ValueHash.antt) hashes a `Ref` value's handle.
  `value_oid` and `value_hash` can propagate that number. There is no `objectid` path to it in eval. The
  [`handle_code`](../base/specs/Lib.antt) number serves internal pointer equality. Verne's
  [pointer printer](specs/Builtins.antt) formats the offset. Julia can print the actual address.

The inventory started from the `ref` and `ptr` cases in the four crates' specs. Follow their callers
to an outcome, output, or binding request. Run these searches from the repository root.

```sh
rg -n -g '*.antt' '\b(ref|ptr|cell|handle_code|address|objectid)\b|hash' \
    crates/verne/{eval,types,base,lower}/specs
rg -n -g '*.antt' -g '*.rt' -g '*.jl' '\b(ptr_oid|value_oid|value_hash1?|objectid|handle_code)\b' \
    crates/verne
```

A search gives candidates. A proof by cases that there are no other conversions remains RFC 15,
entry 102.

## Modules

| Module | What it holds |
|---|---|
| `eval` | `run(fuel, expr, out)`: a program's outcome, from no globals, with what it prints appended to `out`. `eval(fuel, expr, state)` evaluates in a `State` (the globals, as `Binding`s in the order they were first set, and the trace: the same `Event`s as `eval_ir`'s process, `emit` writing to stdout and `raised` recording an uncaught exception, #367); `run` gives the output as `Process.stdout_of` of the trace. A node is an application spine, and its arguments are read by walking down to its head and back up: `seq` (statements), `values` (a call's arguments), and `chain` with `first` and `link` (comparisons). `assign`, `short` (`&&` and `\|\|`) and `node` (dispatch on the head) complete it. They call each other, measured by the expression's `size`; `fuel` bounds the nesting, and running out of it is a `StackOverflowError`. |
| `marks` | Whether a body's mark (`xir::Mark`, #3912) holds at a world, and which calls may use it (`specs/Marks.antt`): `usable(p, w, ct, m)`, a call of type `ct` under the mark's `entry` (`admits`) at a world where it holds; `holds_at(p, w, m)`, every reading alike (`reads_alike`); `found(defs, w, ct)`, what a lookup of call type `ct` finds in world `w`, as entries; `found_concrete`, the same for a reading, `None` for a type that isn't concrete; `reach(p, w, k, n)`, where a read of module `k`'s `n` ends (`xir::Reach`, #3952), `None` for a read it doesn't follow. A `ReadFunction(g, n, d)` reading holds while the read of `g`'s `n` (`eval_ir::read_in`, as `read` reads the operand) finds a function of declaration `d` (`a_function_read_holds_while_the_global_holds_it`, #3914). To be asked at each call, since which modules are used, what they export and Base's own bindings are read as they are now (#3824); the caller answers for the mark's `rely`. `marks_tests` has a program for each change that a mark notices. A mark keyed by its readings is lost when a method its proof read is replaced (`eval_ir_tests`' `a_mark_holds_until_a_method_it_read_is_replaced`, napes's trial on #3707). |
| `params` | Parametric types in a process (#1236, layer 2; `specs/Params.antt`): `Defs` holds the open store `g`, the `TypeVar`s made (`tvars`: name and bounds by identity), the declared type names and their wrappers. `type_var` is `Core.TypeVar(:T)`, `Core.TypeVar(:T, ub)` and `Core.TypeVar(:T, lb, ub)`, a `TyG` value of a `Free` node, printed as Julia's `show` of a `TypeVar` writes it (`T<:Integer`, `Int64<:T<:Real`, `T>:Int64`, #2585). `union_all_v` is `Core.UnionAll(tv, body)` (Julia's `jl_type_unionall`, `gstore::union_all`: `T where T<:S` is `S`, a body without the variable is the body); `eval_ir` calls `where_op` for a `Core.TypeVar` or `Core.UnionAll` callee (`is_where_op`), and so does a call of the builtin types' values, `TypeVar(:T)` and `UnionAll(T, body)` as a program writes them (#2585: operations `TypeVar` and `UnionAll` of `builtins.tsv`, which `builtins::value_op` gives those values, `reflect::call_defs` runs). `apply_open` is `Core.apply_type` of `Tuple`, `Union` or `Type` over a parameter with a variable in it (`reflect::apply_type_d`'s branch for parameters that aren't all Stage A types): `apply_tuple_g`, which normalizes each parameter as `jl_apply_type` does (so `Tuple{Tuple{T} where T<:Integer}` is `Tuple{Tuple{Integer}}`), `union_g`, and `Type{T}` of a variable (`Type{X}` of any other open `X` isn't supported yet). Each such value is `open_value`'s: a closed type is a Stage A value, so a type has one value whichever store made it, and an open one is printed by `gshow::show_open`, as rc1 prints it (`Tuple{T, Int64} where T<:Integer`, `Type{>:Int64}`). `declare_params` declares a struct with parameters, `declare_struct`'s last operands (`types::structs::declare_name`), and `eval_ir` binds the name to the wrapper, a `TyG` value printed `P`, when the name is free (`name_free`: a redefinition isn't supported yet). `apply_param` is `Core.apply_type(P, X…)` (`reflect::apply_type_d`'s open branch): the instance `instantiate_struct` finds or makes, printed `P{Int64}`, or Julia's `TypeError: in P, in T, expected T<:B, got Type{X}`; fewer parameters than the name has give Julia's `UnionAll` over the rest (`C{Int}` is `C{Int64, B} where B`, `types::structs::partial_struct_g`, #4641), and builtin wrappers aren't supported yet (no `builtin_supers` is passed). A name declared in another module than `Main` keeps that module and its path (`TypeName`'s `name_module` and `qual`), with which it and its instances print (`Main.M.P{Int64}`, `name_shown`). `NamedTuple` is bound in Base and Core (`base_type`, which `eval::base_value` and `eval_ir::core_value` read) to `named_head`, a `TyG` value at `NAMED_HEAD`, its wrapper's handle in the open store a process starts with (`process::start_g`, #2044), so it is an open type like a declared wrapper (a `TypeVar`'s bound, for one). `apply_param` sends that head to `apply_named`, `NamedTuple{names, T}` by `types::named::instantiate_named`, printed `@NamedTuple{a::Int64}`, with Julia 1.14's errors in rc1's order (`T` outside `T<:Tuple`, then each name in turn, then the lengths and a union `T`); the partial `NamedTuple{names}`, `T<:NamedTuple` and values aren't supported yet. `typeof_open` is `typeof` of an open type, by the kind its value carries (`types::gnodes::open_ref`, which every `TyG` value is made by, so `base`'s `type_of`, which messages use, agrees, #2518): `UnionAll` for a binder, `Union` for a union, `DataType` for a tuple or an applied type, `TypeEq` for a `Type{T}` with a free variable, `TypeVar` for a variable (the builtin declaration `TypeVar`, #2585); `isa` of an open type asks its kind (`types`' `typeof_in`, #2585); `isa` against one, `<:` and `fieldtype` of one aren't supported yet. `define_open` defines a method whose argument types have a variable in them (`eval_ir`'s `define_vals`, when `define::type_handles` finds one that isn't a Stage A type): its signature `Tuple{typeof(f), ts…}` made as `jl_method_def` makes it, by `apply_tuple_g`, so a bound that normalizes away leaves a closed signature (`f(x::Tuple{<:Integer})` is `Tuple{typeof(f), Tuple{Integer}}`, a Stage A entry) and one that doesn't stays open (`g(::Type{>:Int})`, an entry of `g`); dispatch asks an open entry in `Defs`' open store, and `Defs`' cache invariant covers that store, so every change to it empties the cache. `closest::open_reached` says whether the table holds an open entry that a call may reach (its signature's callee not closed, or above the call's; #2065): `MethodError`'s candidates and `MethodAmbiguity`'s list leave one out, so then both are refused (#2537). Dispatch gives up on a type argument against `Type{T}` (#1503), so such a method can't be called yet. A method with static parameters (#1236, layer 4: `eval_ir`'s `define_where`, `define_method f ts vs b` with the `TypeVar`s `vs`) is `define_open` with them: the signature wrapped in a `UnionAll` for each (`wrap_vars`), the first outermost, as `jl_method_def` wraps it (`where {T, S}` is `(… where S) where T`); a variable the signature doesn't use is refused, as `union_all` would drop its binder where Julia binds the parameter undefined. Base's builtin type names (#2355): `AbstractArray`, `AbstractVector`, `AbstractMatrix`, `AbstractRange`, `OrdinalRange`, `AbstractUnitRange` and `UnitRange` are their wrappers' `TyG` values (`head_value`, read by `base_type`), each a node of the open store a process starts with (`process::push_heads`, after `NamedTuple`'s), and `apply_param` of one is `apply_builtin`: `types::templates::instantiate` with `process::head_supers`' supertype templates, or over an open parameter (`AbstractVector{T}` of a method's static parameter) `open_builtin`, `types::gsettle::apply_g`'s open type; Core's array types (#2058, layer 2) are more of them: `DenseArray`, `Array` and the aliases `DenseVector`, `DenseMatrix`, `Vector` and `Matrix` (`process::push_arrays`), Core's abstract `Ref` (layer 3a, `MemoryRef`'s supertype; `Ref(x)` and `Ref{T}(x)`, which rc1 answers with a `RefValue`, are refused, R1591 and R1590, #3206: `eval_ir`'s `open_refusal` and `ctor_refusal`; so are a declared parametric struct's `P(x)` and `P{T}(x)`, whose default constructors lowering doesn't make yet, R1593 and R1592, #1703, and an open type argument a method over open types may take, `f(P)`, R1594, #1503), and Core's memory types (layer 3d-3, `process::push_memory`): `GenericMemory` and `GenericMemoryRef` and the aliases `Memory`, `AtomicMemory`, `MemoryRef` and `AtomicMemoryRef`, each of which fixes `isatomic` before its free `T` and `Core.CPU` after it (`head_wrapper`'s fixed parameters before and after, `with_fix`, `gfix`), so `Memory{Int}` is `GenericMemory{:not_atomic, Int64, Core.CPU}`, printed `Memory{Int64}`, a subtype of `DenseVector{Int64}`; so `Vector{Int}` is `Array{Int64, 1}`, printed `Vector{Int64}`, a subtype of `AbstractVector{Int64}`; Base's `Val` (#2607, `VAL_HEAD`, after the memory aliases), whose instance `types` makes with no fields, as rc1's `struct Val{x} end`; and Core's `Ptr` (#3380, `PTR_HEAD`, the last wrapper), whose instance `types` makes as a primitive of 8 bytes under `Ref{T}`, as rc2's `primitive type Ptr{T} <: Ref{T} 64 end` (no `Ptr` value yet); their parameters may be an `Int64` that isn't negative (`builtin_param`: `Array{Int, 3}`), a `Bool`, a `Symbol` or a `Char` (`Val{true}`, `Val{:a}`, `Val{'d'}`, a `Char` as `Bits(CHAR, …)`), and any other value, an `Int8`, a tuple or a negative `Int`, is refused (R3050). A `Val` instance's type called with no arguments is its instance (`eval_ir::construct`, `Construct.val_new`, rc1's `Val{x}() = new()`), and `Val(x)`, a call of the open callee `Val`, is `Val{x}` applied then constructed (`eval_ir::val_call`, as `NamedTuple{names}(args)` is `partial_new`): both are the host's, since the prelude can't hold an inner constructor outside its struct or a method of an open type yet. There are no array values yet (#2059, #2060). A parameter that is no type, one out of bounds, and a concrete instance that doesn't exist yet are refused (R3050–R3054). `core_type` is `base_type` without Base's own names (`Core.AbstractRange` is refused; `Core.Array`, `Core.DenseArray`, `Core.Ref` and the memory types are Core's). |
| `module_free` | Whether a process holds no module but under the names `holders`, and whether a code could bind a name in a run from there (#4386; `specs/ModuleFree.antt`): `process_free`, `clean` (a body), `top_clean` (a statement's code at top level) and `tidy` (the bodies to run it with, and what the shut ones said: `unshut` gives them back). A check for the premises of `lemmas/Unread.antt`: lower's `never_binds` calls it, no run does. |
| `modules` | Modules as values (#2352; `specs/Modules.antt`): a module's globals read by name (`module_get`, the newest binding, and `module_get_at`, the binding at a version through the partition that covers it, #2877, which `eval_ir::read_user` is; both by `module_from`. Main's from its bindings by `main_read`, which `eval_ir::read_global` is on a process's at a version; Base's by `base_name`, then Base's own bindings, and Core's by `core_get`, a name of theirs Verne holds no value for refused rather than called undefined), and the builtins that reflect on a module, on Main's bindings (`module_call`, which `reflect::run_builtin` and the tree evaluator's `named_call` run before any other process operation when `is_module_call`; the tree evaluator's bindings as a process holds them, `eval::state_globals`): `getproperty(M, :x)` (`M.x`), `getglobal(M, :x)`, `isdefined(M, :x)` and `isdefinedglobal(M, :x)` (a declared global holds no value; Base's names Main sees are defined), `isconst(M, :x)` (a constant, or a name of Base's that Main sees: every one Verne holds is a constant), `parentmodule`, `nameof` and `fullname` of `Main`, `Base` and `Core`; and Main's globals assigned through it, `setglobal!(M, :x, v)` with no order or `:monotonic` (`set_args`), which `M.x = v` reaches through rc1's `setproperty!(x::Module, …)` from the prelude after converting to `Core.get_binding_type(M, :x)` (#2975: `get_binding_type_m`, `Any` for an untyped global, a typed one's type by `rf.binding_type_p`, Base's and Core's refused) (`module_store`, which the state's bindings take: an untyped global that exists, assigned or only declared; 1.14's error for a constant; for a name Main has no binding for, or imports from Base, 1.14's import error when Base gives it (`Base.x`, for Core's names too), else that it doesn't exist (`unbound_blocks`, #2525), and refused for a name Base has that Verne doesn't hold; a typed global stored through the definitions, `typed_target`: `setglobal!` takes only a value of it, else 1.14's `TypeError` "in setglobal! of global binding `Main.x`", `rf.typed_store_p`; Base's and Core's globals refused), with Julia 1.14's `TypeError`s (`in getglobal, expected Module`, `expected Symbol`; `isdefinedglobal`'s under `isdefined`'s name) and `ArgumentError`s for a wrong count. `isdefined` of an instance goes to `reflect::call_process` (`named_tuples::isdefined_of`, #1851). An order argument, `isdefined` of a value that is neither a module nor an instance, and these functions' other methods are refused, each with its code (R4011–R4031, `tests/refusals/registry.tsv`). Modules the program makes (#2353): module `k ≥ 3` is the store's `modules`' record `k - 3` (`user_at`). Its globals are read as Main's (`user_read`: Base's names by its implicit `using Base`, and an `UndefVarError` naming the module, `VarScope::Module`), `isdefined` and `isconst` answer on its bindings, `parentmodule`, `nameof` and `fullname` come from its record (`about_user`), and it is assigned through with 1.14's errors, which name it by `nameof` (`binding_blocks`: `Global M.z does not exist…`, `…imported variable Base.sin from module M`, `invalid assignment to constant M.M.…`). `module_store` gives the module's index, and `Process.module_assign` takes it. Base's submodules (#2845) are such records too: `sys_modules`, which lower's `base_process` runs once Base's source has run, makes those of `src/sys_names.rt` (26, generated from rc1 by `tools/julia/sys_names.jl`) as `module n … end` makes them under Base or each other (`Base.Iterators`, `Base.Libc.Libdl`), with their exports and public names, the names each shares with Base bound to Base's values where Verne holds one (`Base.Iterators.first === first`), and another of them bound under a name (`Base.BinaryPlatforms.Libdl`); any other name of one is refused (`sys_lacks`, R4119), but a name Core exports, and in a submodule made by `module` one Base exports that every such submodule of rc1's binds to Base's value (`is_sub_shared`: `*`, which `Sys.WORD_SIZE` reads, #3152), reads as Main reads it, and so is an assignment through one (R4120). An import of a name rc1's module binds and Verne holds no value for binds, as rc1's does (#3152: `sys_holds`, the held names of `sys_names.rt`, `Base.Libc.Libdl.dlopen`, `Base.Filesystem.JL_O_CREAT`), so a package's `import Base.Libc.Libdl: dlopen, …` lets its body go on; a read of it is refused (R4119, `import_read`). `using` and `import` reach them as any module (`using Base.Iterators`, `import Base.Iterators: first`); a name both Base and a used submodule bind to Base's value is one binding, as rc1's `eq_bindings` sees it (`offers_base`: `using Base.GMP` and `BigInt`). What a used module offers is looked for at the reader's version, as its value is (`offers`, #3824): a constant made after a function was called isn't offered to it. An index that names no module is refused. Base's own bindings (#2065, `Store.base_globals`): what Base's source binds while it runs in Base (module 1, `module_bindings 1`), which a program never writes but for a function Base exports that a program's method makes Base's (#3247, `eval_ir::make_base_fn`). A read of Base's global (`base_read`) takes Verne's static name first and Base's own binding where the static table has none; Main and a user module see Base's own binding only for a name Base exports (`base_seen`), so a helper of Base's stays its own. Assignment through a module still answers by the static table alone. `Core._eval_using` and `Core._eval_import`, which lowering calls for a `using` or `import` inside a top-level statement (#3255), are refused (R4121, `bring_op`) until eval runs them as rc1's JuliaLowering `eval_using` and `eval_import` do. |
| `named_tuples` | NamedTuple values (#2044; `specs/NamedTuples.antt`): an instance of a declaration whose wrapper is `TYPENAME_NAMEDTUPLE` (`is_named`), its fields a tuple. Made by `NamedTuple{names, T}(t)` (`named_new`, through `eval_ir`'s constructor fallback, `Construct.convert_one`): `t`'s values converted to `T`'s (`reflect::convert_h`), Julia's `ArgumentError` for another length; another argument count, or one that isn't a tuple, refused (R4603, R4604). `call`, by which `reflect::run_builtin` and the tree evaluator's `named_call` run every builtin that is no process operation: on a NamedTuple first, Base's methods (`named_op`): `getindex` by index (`BoundsError` on its type) or by name (`FieldError` naming `NamedTuple`, `field_x`), `length`, `first` (`ArgumentError` when empty), `last`, `firstindex`, `lastindex`, `iterate`, `indexed_iterate`, `keys` (its names as symbols, `syms`) and `values` (its fields as a tuple; `builtins.tsv` rows of their own, whose `keys` of any other value is refused, R1014, and `values` gives the value, Base's `values(itr) = itr`); `isempty` (no fields; with `Base.diff_names`, a `builtins.tsv` row of a keyword sorter's, #1851, whose `isempty` of a tuple is rc1's and of anything else refused, R1470); `isdefined(nt, :k)` (whether `k` names a field, `isdefined_of`, R4610 for any other instance); `==` and `!=` (`compared`, `named_eq`, #2044 V2b): the fields compared as tuples by the builtin `==` for the same names (`types::instances::same_sym_lists`), `false` for other names or a value that is no NamedTuple; `print`, `println`, `string` and `repr` of one value (`printing`, `shown_call`) see their arguments through a view (`view`, `views`, #2044 V2): each NamedTuple inside them, its fields first, replaced by a type value printed as rc1's `show` writes it (`named_text`: `(a = 1, b = 2.0)`, `(a = 1,)`, `NamedTuple()`, and with a field type that isn't concrete `@NamedTuple{a, b::Real}((1, 2))`; a name in `var"…"` when it isn't valid, `sym_shown`, and refused, R4607, when it may be an operator), as `reflect::circular` makes one; a `Base.ComposedFunction` inside them likewise (`told`, `told_all`, #4641) by Base's `show_composed`'s text (`!iseven`, `sin ∘ cos`, parentheses where Base puts them; base/operators.jl:1125-1143); and a guard (`named_call`, `passes`): a NamedTuple anywhere else in the arguments, or given to any other builtin (which would read it as a plain instance: `isequal`, `<`), is refused (R4600, R4601), but for `===`, `!==` and `tuple` (`keeps`), which take any value. `reflect` names its type `NamedTuple` in `FieldError` and `setfield!`'s error (`label_of`, `type_label`). All of these stand in for rc1's `namedtuple.jl`, and retire as Base's source loads (#2065). |
| `pointers` | Core's `Ptr{T}` as a value (#3380, layer 2; ADR 0010 case 0007; `specs/Pointers.antt`): base's `Value::Ptr(decl, offset, (cell, name))`, a cell of none for a pointer into no cell. `bitcast(Int, p)` and `bitcast(UInt, p)` (`builtins::intrinsic_two`, `cast_from`) give its offset where it points into no cell (`ptr_int`), else R4822 (its address is the far side's, layer 4); `bitcast` of one to another type R4823. In the machine's runs with method bodies, both integer casts are exchanges with the binding (#3380 K2, the maintainer's answer to Q2; `eval_ir`'s `ptr_called`, through `s_builtin`): `bitcast(Int, p)` of a pointer into a cell asks its digits, `bitcast(Ptr{T}, k)` asks what `k` names, and a cast of 0 is `C_NULL`, pure. So do the machine's runs with no method bodies (`invoked`, by `ptr_or`) and both tree evaluators (#3380 K2, the trees): one classifier, `reflect::cast_asked` (`pointers::cast_of`), and eval's `named_call` and reval's `invoke_r` ask through their binding and deliver its reply as the machine does. R4822 is left to the builtin run on its own, with no binding, which no evaluator reaches. What needs no binding is every evaluator's (#3380 K3): `bitcast(Ptr{U}, p)` retypes a pointer, its cell and offset kept, and `bitcast(Ptr{U}, 0)` is `C_NULL` (`cast_to`, which `named_tuples::call` asks before Core's, since only the store says which `Ptr{U}` a type is); `add_ptr` and `sub_ptr` move one by bytes mod 2^64 (`arith`, through `int_intrinsics::call`), else R4835. It prints as `show_default` writes a primitive, `Ptr{Int64}(0x0000000000000008)` (`builtins::print_value`); its type, `===`, `hash` and `objectid` are types' and base's |
| `keywords` | A keyword call of a builtin (#2046; `specs/Keywords.antt`): `kw_call`, what `Core.kwcall(nt, f, args...)` gives from the callee's value, the keywords' NamedTuple (its names read from its declaration's fields) and the positional arguments. `eval_ir` (`kw_m`) and lowering's `reval` (`kw_res`) call it; the tree evaluator, frozen at M4, doesn't. One of Base's keyword methods runs: rc1's `string(n::Integer; base, pad)` for an `Int64` `n` with `Int64` keywords `base` and `pad`, by numtext's `write_int`, with rc1's `DomainError`s (a negative `n` at base 0, then a base outside `2 ≤ abs(base) ≤ 62`); any other argument list of `string` is refused (R4700), a pad past numtext's limit too (R4701). Any other callee throws `keywords::kw_error`'s exception. A stand-in for rc1's method in `intfuncs.jl`, to retire as Base's source loads (#2065). |
| `seen` | What Main sees by name (#2844; `specs/Seen.antt`), as rc1's `show_type_name` decides at each print (`isvisible(sym, parent, Main)`): `main_pairs` reads Main's bindings into pairs `(Main.M.x, x)`, one for each name Main sees as a user module's type or function of that own name (Main's own constant, an explicit import of a user module's constant, or the one binding the modules Main uses export, as `modules::offers` resolves it; nothing while the program has made no module); `rewrite` replaces each whole dotted name a pair names outside string and character literals (#3606). A bare operator can carry arbitrary text after a suffix character. In a type parameter or a partial `NamedTuple`, a double quote or `Main.` there is ambiguous (R3060, R3061), and `seen`/`seen_l` rewrite a value's type and instance texts, inside tuples and fields (a function's own value keeps its text: `print` writes its bare name, `show` its qualified one). `reflect::run_builtin` gives `print`, `println`, `string` and `repr` their arguments so (`run_viewed`, `Reflect.print_view`), so a later `using` that makes a name ambiguous, or Main's own binding of it, prints it qualified again. `report_view` (`seen_exc`, `seen_cands`) rewrites an uncaught exception's values and type texts the same way, as lower's `run::end_run` records it, so its report writes `MethodError: no method matching g(::S)` as rc1's `showerror` does; it is the exception itself when Main sees nothing by name. |
| `reflect` | The builtins that read the definitions and the heap, `typeof`, `isa`, `<:`, `getfield`, `setfield!`, `fieldtype`, `convert` and `typeassert`, `Core.sizeof` and `throw` (#740; `sizeof_of` as rc1's `jl_f_sizeof` for what Verne lays out: a primitive type or singleton (`types::layout::layout_of`), a value of one, a `String`'s or `Symbol`'s bytes, and rc1's error for an abstract type, `Any` and `Union{}`; a struct, kind, applied, tuple, union or open type is refused (R2049), #3152; operations by key, `ops::is_*`; `typeassert_of` the value itself when it `isa` the type, else Julia's `TypeError: in typeassert, expected T, got a value of type S`, #2080; `fieldtype_of` a struct's declared field type by position or name, a tuple's element, and a union's parts' in a union, with Julia's `BoundsError`, `FieldError` and `TypeError` (`ask` of each part's `field_in`, then `settle`, #836); `convert_of` the value itself when it `isa` the type, else `convert_num` among Int64, Float64 and Bool, and to the abstract types whose constructors make one (`makes_int`, `makes_float`), with Julia's `InexactError`s, `Union{Nothing, T}` as `T` (`convert_target`, #836), an integer to another integer type, `Unsigned` or `Signed` by `Builtins.int_target` (#1645: `T(x)`, `Unsigned(x)` and `Signed(x)` of `x`'s width) and one of another width than `Int64`'s to `Int64`, `Float64` or `Bool` by `fixed_convert`, anything else unsupported; `setfield!` (#2975, Core's builtin under rc1's `setproperty!`, which the prelude holds and which converts first) writes a mutable instance's field, by name or position, in its cell (`setfield_p`, `setfield_at`, `store_field`): the value if the field takes it (`field_value`: any value in an untyped field, a value of a typed one's type, else `setfield!`'s `TypeError` by `isa_in`), which is its value (`a.x = v`'s is `v`, lowering's `dot_node`, #826); an error leaves the cell as it was; a name that isn't there is `FieldError`; any other value Julia's immutable error (`immutable_error`, a tuple's too); a position past the fields and other values refused (R2044–R2048). A memory order (#3307: `getfield(x, f, order)`, `getfield(x, f, order, boundscheck)`, `setfield!(x, f, v, order)`, `isdefined(x, f, order)`, and through the prelude's `getproperty`/`setproperty!` that take one) is read as rc2's `jl_get_atomic_order` reads it (`atomic_order`, `order_arg`): a non-symbol is the builtin's `TypeError`, a name a load or store can't take is `ConcurrencyViolationError("invalid atomic ordering")` (`cve`, Base's type from the prelude), and an order on a field that isn't atomic is rc2's text for it (`order_misfit`, `misfit_text`). No field is atomic yet (`atomic_field`), so `:not_atomic` is the only order a field takes; an order with a field's position, an order on an immutable value's field and a symbol for `getfield`'s fourth argument are refused (R2054–R2057: compiled Julia answers some of them otherwise than the C builtin); `call_process` takes and returns the definitions and the heap, `call_defs` the operations on the definitions alone; `builtins::proc_op`; `getproperty` a struct's field by its name, `find_field` over its declaration's `fields_of`, and Julia's `FieldError` for a missing field, a tuple's (`index_names`) or a value with no fields; `getfield` of a symbol the same (`getfield_p`, #2731), the primitive that rc1's `getproperty` methods call, any other `getfield` Core's on the values alone; `getproperty` and `setproperty!` themselves are rc1's methods from the prelude, #2731, #2975): `call_process` (`typeof_of`: a value's type, interned and printed, a type's own type its kind, `Typeof.type_kind`: `DataType`, `Union`, `TypeEq` or `Core.TypeofBottom`; `isa_of` and `sub_of`, by `is_subtype`, with Julia's `TypeError` for a value that isn't a type; another number of arguments Julia's `ArgumentError` (`on1`, `arity2`, `Builtins.arity_thrown`, #2341: `isa: too few arguments (expected 2)`), but `fieldtype` of three or more and `convert` of other than two, refused), and `run_builtin`, by which `eval_ir`'s `invoke` and `reval`'s `invoke_r` run every builtin (the tree evaluator's `named_call` does the same on its `State`'s `defs`). `throw_p` (#2732): `throw` of an instance of Base's own `ErrorException` or `ArgumentError` (`base_exception`, its declaration Base's by `process::bases_decl`) is base's `ErrorException(msg)` or `ArgumentError(msg)`, the exception `error(msg)` throws, so the report is its own `showerror`; a message that isn't a `String` is refused (R2002); any other value, a program's own type of the same name too, is `builtins::throw_of`'s. Unset fields (#3214): `getfield` and `getproperty` of a field `new` left unset throw `UndefRefError` (`read_slot`, in `field_at` and `cell_field`), and `isdefined(x, :f)` / `isdefined(x, i)` of a struct's instance, immutable or mutable, say whether the field is set, `false` for one it hasn't (`isdefined_p`; `modules::instance_first` sends a mutable instance here too). |
| `process` | A Julia process (#367): `Process` is `{ store, trace, current }` (#2872), and its `Store` (#2868: `globals`, `base_globals`, `modules`, `defs`, `version`, `seals`, `bodies`, `heap`, `naming`, `space`, what the run has defined) holds Main's globals (`Global`, #2875: a name, a chain of partitions, each a dispatch `Range` of versions and a `PartKind`, and one value cell with no range, as 1.14 keeps a binding; one partition covering every version for now, `global_of`, `rebind`; a read is `kind_of`, at a version `kind_at`, a plain search of the chain; what it gives is a `BindingKind`: `Constant`, `Declared`, `Imported` (an explicit import, #2354: the module and name it reads, and whether `import` made it, whose function may take the program's methods), or `Typed`, a global, with its type's handle, `ANY_HANDLE` (`Any`) if it has no declared type (`untyped`, #3728), and maybe a value, #336, #2351; a strong untyped declaration is `untyped` with no value, and `declare` is `Core.declare_global(Main, :x, strong)`'s change, #2525), from the start `Core`, `Base` and `Main` as constants holding their modules (`module_globals`, #2352) and its `trace` of `Event`s (`Write(stream, bytes)`, `Uncaught(exception)`). `modules`, the modules the program made (#2353, `UserModule`: a name, its parent's index, its full name, its name as printed, `Main.M`, and its bindings); `new_module(p, name, parent)` makes one under Main or a user module, at index 3 + its place, its own name a constant of itself (`M.M === M`), and `module_assign` assigns a global of Main or of a user module. `cur_qual` is what the name of a type or function the current module declares prints after: `Main.M.` in user module `M`, as rc1 prints a type Main can't see by its name, and nothing in Main; a print writes one Main sees by its own name bare (`seen`, #2844). `Space` (#2354) holds a module's names as `export` and `public` declared them, Main's on the process and a user module's on its `UserModule`: `public_flag` tells how a name was declared (0, 1 public, 2 exported), and `declare_public` runs `export ns` or `public ns` in the current module as `jl_module_public` does, with rc1's `cannot declare M.a public; it is already declared exported` and the reverse, naming the module by its own name. `find`, `held`, `assignable`, `assign`, `emit` and `printed` (a builtin's output as a write; nothing printed is no event). The store's `seals` (#3426) are the images sealed so far, each a `Seal` (its `Image`, the store's version and the declarations' count when it closed), Base's first: `base_mark` reads Base's, `bases_decl(ss, k)` says whether declaration `k` is Core's or Base's (#2732), and `seal_base` pushes Base's (`push_seal`). |
| `binding` | The environment binding's operation for effects (#921, #2415: it was `process`'s `Observer`): the trait `Binding`, whose model is a foreign binding's (ADR 0010 case 0003; #2416, the maintainer's decision on #3370), recorded (#3370 item 4, the maintainer's decision C): a state `S` of its own, which sees no process and no trace, and what it keeps of each exchange (`keep`, a `specs/Binding.antt` `Keep`: its state after it gave a reply for an event). `tell(e)` gives one reply, `Wrote` (`wrote`, or `failed` with the bytes that got out and the error's code), and the reply is lawful (`bd.lawful`): only a write fails, and a failed write's bytes that got out begin its own. `hear(events)` keeps each as written (`bd.taken`). A run is proved to be the run under the replies it was given, relayed from a stream (`bd.relay`, `bd.Relayed`), so a binding with no model (the binary's) needs none. The history theorem (`tell_all-by_history`): a binding's answers are a function of its start state and of what has been said, so it is a host in napes's `Talk` form, and each `Talk` host is a binding (`talk_answer`). The collecting binding is `Vec<Event>`, which keeps them in order, so it ends with the trace (`proofs/Binding.antt`). The failing binding, `Failing` (#3371; its state `bd.Fails`), is a test's environment whose writes to one stream fail with a code, none of their bytes out, as a pipe's whose reader has closed (`Failing::new(Stream::Stdout, EPIPE)`: rc2's `IOError("write: broken pipe (EPIPE)", -32)`); it writes every other event, keeps what it is told outside its model, and its state never changes (`bd.taken-still`). Their regimes are proved (#3910): the collecting binding's is `bd.all_wrote` (keep `bd.collecting`), the failing binding's `bd.fails_by` (keep `bd.failing`), and a run told through either is the predicted one (`bd.relayed-determined`). eval's tests drive `IOError` through it on both roots. `Env<B, F>` is what a host gives a run (#2415): its `semantics`, the `binding` (a `Binding`) and the `foreign` binding (a `Foreign`). Which bindings a host puts in it is its effect mode, no longer a `Semantics` switch: the two stay separate parameters so each interface can come to ask proofs of its own. |
| `versions` | The one place where a changed body is entered (#4418; `specs/Versions.antt`): the trait `Versions`, a table of versions with the check that goes over to one, and `s_run_versions`, the machine's run that asks it before every turn. `s_eval_ir_in_at`, a statement's run on the machine, takes its table as a parameter and ends as the machine's run, whatever the table (`same`). Its callers give `NoVersions`, the empty table, for which that is `Lemmas.VersionsRun`'s `never-run`. What the check can't tell from the state is a no. |
| `ahead` | The machine's run with turns made ahead (#2907): before each turn of the loop an `Ahead` may make silent turns of its own, turns that tell nothing and ask nothing. Its contract is that they are the machine's own, so `s_run_ahead` has `s_run_to`'s contract, with the same fuel and the same backtrace. |
| `stretch` | The `Ahead` of the binary (#2907): a stretch of turns in which only the heap may change and the store only grows. It remembers what a global read and which body a call entered by its arguments' types, found again by a small table of hashes once there are more than 16, and stops before every statement that isn't an operand, a slot, a jump, a return, a builtin or intrinsic, by any of its names, that prints nothing, changes no more than the heap and the store's end, and gives a value (but not `swapfield!`, `replacefield!` or `pointerset`), `Core.apply_type` where the type is there or only closed types are put together, the making of an immutable struct, or a call of one of the program's methods or constructors. A name that a module holds without exporting it, such as `Core.ifelse`, is read by `getglobal`, and that ends one. |
| `store` | The binding store's readers and updaters over a `Process` (#2868, layer 1; `specs/Store.antt`): `globals_of`, `base_globals_of`, `modules_of`, `defs_of`, `bodies_of`, `heap_of`, `naming_of`, `space_of`, and `with_globals`, …, `with_space`; the version's reader `newest` and its one writer `append` (#2873). #2870 and #2871 moved eval's and lower's field sites to them, so #2872's move of the fields into `Process.store` changed only these. A site that needs a `&mut` to a field names it through the store (`&mut p.store.defs`). |
| `listed` | The listed binding (#3844; `specs/Listed.antt`): `Listed` implements both `Binding` and `Foreign`, its replies given beforehand, a list for the writes and one for the asks; past their ends it writes everything and answers as `Refusing`. The tree evaluators make each exchange by the traits' methods, a write by `tell`, `get_world_counter()` by `world`: `eval` runs under any two bindings (`State<O, F>`, `run_under`), and its `run_on` under two of these; so does lowering's `reval` (`reval_under`, `reval_run_on`). The machine runs under the same type (`lower`'s driver, `piped`). |
| `foreign` | The foreign-call binding (ADR 0010, #2479; `specs/Foreign.antt`), the environment's operation for `foreigncall` and `foreignglobal` beside `Binding`'s for effects. Eval hands a binding a `Request` (`call_request` from the statement's static parts and its operands' values, or `global_request`) and acts on its `Reply` (`outcome_of`: a value, an exception thrown, or a refusal, `ForeignUnbound` naming the entry). A request carries the buffers its pointer operands name (`Buffer`: a heap cell's place and its bytes; ADR 0010 case 0007), and a reply the entry's writes into them (`Write`); `taken` patches the writes into the buffers' bytes and reads each buffer back into its cell through the codec (`decode`: a cell's fields by its declaration's field types, each a primitive bits value read little-endian at its offset in the cell's layout, `types`' `fields_layout`, the padding not read (#3517); any other field or a `Bool` byte other than 0 or 1 is refused, R4813; `cell_bytes` writes a cell's bytes at the same offsets, the padding 0), refusing a write outside the buffers first (R4814; layer a's R4812, a blanket refusal of any write, is lifted). Only the named cells change (`lemmas/WriteBack.antt`'s frame rule), and only the heap. The trait `Foreign`'s model is `answer : S → Ask → Reply × S` over the binding's own state `S` (`state` reads it off the binding), where an `Ask` is a call (`Request`), an allocation (`Alloc`: a cell's declaration and size; ADR 0010 case 0004, #2881), a version's number (`world v`, #3540 B1: `Base.get_world_counter()` asks it of the newest version, and the program gets the binding's `Reply::Number`), or for a pointer (#3380 K2) an integer's place (`resolve k`: `Reply::Pointed(handle, offset)` or `Reply::Unmapped`) and a handle's digits (`address h`: a number), and `call`, `alloc`, `world`, `resolve` and `address` see no process (ADR 0010, case 0003). The digits are each binding's own: `address_in` and `resolve_in` number regions of 2^32 bytes in the order in which they are first asked (#4000, `specs/Regions.antt`), the bindings without a list of regions give no addresses (the digits 0, which eval refuses, and every integer in no cell), and the laws a binding keeps are `fx.Aligned` and those of `specs/AddressLaws.antt` (`lemmas/Regions.antt`); eval takes a resolved handle only if it is a cell of its heap and refuses any reply that doesn't fit (R4834), and `Moving`, the tests' other digits, moves the numbered ones up by `by`. Its laws are ghost members proved per impl (`proofs/Impls.antt`): a computed pointer and a name it doesn't `bind` are refused, a refusal changes nothing, and each ask is answered with a reply that fits it (`Fits`, `fx.fits`): an allocation with a handle (`Reply::Granted`) or out of memory, a version with a number; a call answered so is refused (R4815), and a version answered otherwise too (R4833, `world_outcome`). Every stock binding echoes a version's number; `Shifting`, the tests' renumbering, answers `v + by`, and `Ranking` (#3540 B3, `fx.ranking fx.refuse`), the tests' order-only binding, answers its rank among the versions asked so far. The tree evaluator and reval take the replies to their asks from a list (`Foreign.feed`, #3844), and past its end the answer is the refusing binding's; the world ask is caught before a builtin runs (`Reflect.world_ask`). Every binding allocates by counting (`count`, `fx.counted`): it grants 0, 1, 2…, at the last machine word out of memory. `Refusing` binds no name and counts from `next` (the maintainer's answer on #2881); `Poking`, the tests' writer through a `Ptr` (#3380), binds every name and writes byte 1 into the request's first buffer; nothing allocates through a binding yet (#2881, PR b); the reference platform's binding, and the recipe for adding an entry, are [`platform`](../platform)'s. A bound name called with another signature is refused too (`Refusal::Signature`). A foreign call halts or runs (ADR 0010, case 0006): its step reads the operands and asks with the request (`SControl::Ask`); the recursion answers in place (`answered`), and the machine pushes a request record (`State.pending`, a `Pending`) that its drivers serve at the next turn (`turn`, `serve`), with the same answer. Both run through any binding (#2479, layer 3c): the recursion's `run_from_to`, `eval_ir_with` and `eval_ir_in_with` take `env: &mut F` (`F: Foreign`) beside `obs`, and the machine's `s_run_with`, `s_listen_with`, `s_eval_ir_with` and `s_eval_ir_in_with` take it alone; the binding's state is threaded only through the drivers (the spec's `Machine × S`), and `move` never sees it. The roots without `_with` (`eval_ir_to`, `s_run`, `s_listen`, …) are these with `Refusing`, as lowering's proofs need. Equivalence of runs is defined once in `specs/Interaction.antt` (ADR 0010, case 0005; #3540, layer B2): a run's interaction is its exchanges (each ask, `fx.Ask`, and its reply; each event told and the environment binding's answer) and its ending, recorded by `recorded` (facts' Writer over State: `tell_at` on a log beside the binding's state) as the machine's root runs through a `Binding` (both channels' `Answers` and a start state; `run_of`, the recursion's too by `run_of-agrees` and `agree-under`); two runs are `Equivalent` when under every binding their interactions are `Alike`, the same up to a `Renaming` of versions (strictly increasing; a world ask's version and the ending's exception renamed, replies not; handles kept, since every binding counts). `rename-keep` and `rename-then` make renaming a monoid action, so `Alike` and `Equivalent` are reflexive and transitive. The order-only binding (`with_worlds`, `ranked`) is B3's, blind to the renaming (`lemmas/Worlds.antt`); a renamed run is `Alike` its original under it (`lemmas/WorldAgeEquivalent.antt`, #3540 B4); the tree evaluator and reval have no `run_of`, since they run under lists of replies (#3844); reval's law under the order-only binding is `lower`'s `trees-ranked-alike` (`proofs/TreesRenaming.antt`). |
| `eval_ir` | `run_ir(fuel, ci)` runs compiler code ([`xir`](../xir)'s `XCode`) as a program in a new process, and gives how it ended (`Run`: `Finished(outcome)` or `OutOfFuel`) and the process, whose trace ends with `Uncaught` if an exception ended it. `eval_ir(fuel, ci, p)` runs it in a given process. A foreign call or global (`ForeignCall`, `ForeignGlobal`, #2083) is never the evaluator's: it is a binding of Verne's environment, a seam like the pseudo-main's (#2473), and until an environment binds an entry each is refused with base's `ForeignUnbound(global, entry)` (`foreign::outcome_of`), after its operands are read in order (an operand that can't be read halts first). A method with static parameters (`DefineMethod` with `TypeVar` operands, #1236) is defined by `define_where` (`params::define_open`), its signature open, on the current module's function of that name or, with no name, on the callee its first type gives (`define_wtyped`, #2915: a callable struct's, a type's own). A `Frame` keeps one optional value per method parameter (`statics`, layer 4b): `s_apply` takes dispatch's for the method it enters (`statics_d`, `dispatch::static_slots`, outermost first, each present one a type as a value), and `StaticParam(k)` reads the `k`th (`static-read` in `lemmas/Statics.antt` preserves indices across missing slots); a missing one is refused (R1506). A `try`'s statements (`Enter`, `Leave`, `PopException`, `TheException`, #2091) run on both evaluators (#1637, RFC 02): `Enter` opens a handler (its catch block and the world), and its value is how many exceptions are being handled; `Leave` closes the innermost handlers, `PopException` drops the exceptions handled since its `Enter`; a throw, whatever made it (a step, a callee's throw or value delivered, the call-depth limit, a foreign answer), goes through one decision, `catch_in`: the innermost open handler catches it, unless its kind is one no program catches (a refusal, `Exhausted`, `StackOverflowError`, #2240), and an activation with none open passes it to its caller (`raised`, `spec.raise`). `TheException` gives the value a catch sees (`catch e`, `reflect::exception_value`, #2898): a thrown value as thrown, and Base's own instance for base's `ErrorException` and `ArgumentError` (of the declaration Base's source made); Verne's other exceptions have none yet (R1563, #2953). `Base.rethrow()` with no arguments, which lowering calls at the end of a `finally`'s handler, throws the newest exception being handled again (`spec.rethrow_m`, #2091); with none, it is refused (R1564). And code that lowering never makes, a `PopException` of a value no `Enter` gave or a `TheException` with none being handled, is refused (R1561). A `Machine` is a `Frame` (each slot's value, each statement's, and the static parameters') and the process; `run_from` steps from a statement with fuel. The recursion runs through a binding (#921, #3370): `run_from_to(…, obs, env, heed)` hears the machine's own events first (`spec.heard_first`), then tells each step's events to the `Binding` `obs` as the step ends (`tell_trace`, `spec.told_m`), so none waits for the run's or the statement's end, and leaves the machine quiet (`spec.quiet_m`); a write that fails ends the step with `IOError("write: …", c)` (`write_failed`). With `heed` false the binding only hears (`spec.heeded`: an answer that writes every event), which is how `eval_ir_with`, `eval_ir_in_with` and the collecting roots keep their contracts (`lemmas/Hearing.antt`); the `_under` roots heed. `eval_ir_told`, `eval_ir_in_told`, `s_eval_ir_told` and `s_eval_ir_in_told` (#3370) are the telling roots made public at the cli's call depth: the process's events so far heard first, then each step's told, heeded if `heed`, and the process comes back quiet (`proofs/Told.antt`). `eval_ir_to` and `eval_ir_in_to` are `eval_ir` and `eval_ir_in` so. Through the collecting binding they are `run_from` and `eval_ir_in`, which keep today's trace. A call's callee is Base's or Core's builtin, by its name (`by_name`, `builtin_call`), or a value read first: a global of Main (Main's binding, with Base's value behind a name Main doesn't bind or imports, #656) or a statement's value; a value a builtin runs is that builtin, by its name (#667, `s_user_call`); an instance, a closure's, is called by dispatch on `Tuple{T, …}`, `T` its type (#1578), with Julia's `MethodError` for one (`no method matching (::T)(…)`) not shown yet (`is_inst`). A function of Main (#654): `run_program(fuel, ci, bodies)` runs a program whose `define_method`s name `bodies`, and such a call dispatches in the frame's world (through dispatch's leaf cache, `dispatch_through`, #352: emptied when the store, the declarations or the table change, so its answer is the search's) and runs the method's body in a frame of its own, up to the `cli` profile's call depth ([`semantics`](../semantics), 200,000 today, #1254) (`StackOverflowError`, #663: the binary runs the session on a 1 GiB stack, about 2.3 KB a level), each with the fuel its caller has left (#664), so a method that doesn't end ends the run out of fuel; `run_ir` and `eval_ir` run code with no bodies; `eval_ir_in(fuel, ci, p)` runs it with the process's own `bodies` (#656, lowering's run: the run sees none in its process, and they come back after). The machine (#921, [the design](../../../docs/design/machine.md)) runs the same code with the callers as data, on the heap, in one loop: `s_eval_ir`, `s_eval_ir_in` and `s_run_program` are its roots, beside the recursion's. A host chooses by `Root` (`Recursion` or `Machine`): `eval_ir_by`, `eval_ir_in_by` and `run_program_by` have the recursion's contracts whichever runs, as the two agree (`lemmas/Agree.antt`). A host's `Semantics` sets the call depth through the `_under` roots (#2415): the recursion's `eval_ir_under(fuel, ci, p, env)` and `eval_ir_in_under` take what the host gives the run, an `Env` (`binding`), and run at `env.semantics.limits.call_depth`, its events to `env.binding` and its foreign calls to `env.foreign`; the machine's `s_eval_ir_under(sem, …)`, `s_eval_ir_in_under` take the `Semantics` and the foreign binding (its events stay in the process). The `_with` roots run as they do at the `cli` profile's depth. A machine's run can pause (#921): `s_listen(n, lim, ci, bodies, s)` makes up to `n` moves and stops early after the first one that leaves an event in the process's trace, the `State` kept to go on from; `take_events(s)` takes the events out (`spec.quiet`). What is left is the run from where it paused, and a run doesn't depend on its trace (`lemmas/Trace.antt`), so a host may perform each event before the next move and keep none: the default binding's eager writes (#367). `start_state` and `room` give a run's first state and its room for callers. `backtrace(s)` (#2899) is a state's waiting calls as data, outermost first: each caller's call, then the running activation's statement, a `TraceEntry` each (its code, 0 the run's own and `b + 1` the program's body `b`, and the statement). It is the record #1697's tail moves extend, and the development mode's frame trace (#2879) reads it. The drivers keep it: the state `s_run`, `s_run_with` or a stopped `s_listen` leaves holds the run's trace at its stop (`spec.s_trace_with`, the stopping turn's), which is where the uncaught exception was thrown, before any caller was asked to catch it (`raised` puts back the callers it popped): the state the turn moved from, at a foreign call for a request that throws, in the caller at its call when the caller's place refuses a callee's value. So `backtrace(&s)` after the run is an uncaught exception's waiting calls, innermost last. The recursion keeps the same record its own way: `run_traced_to(ci, kc, …, tr)` (`run_from_to` with a trace) appends, as a throw leaves each activation, the entries its callee's run left and then its own statement's, so `tr` holds the waiting calls innermost first (`spec.rtrace_from`); a run that returns or runs out of fuel appends none, and a throw its activation's handler takes drops the entries its callees left. A rethrown exception is traced at its `rethrow()` in both, not at rc1's original throw (#3193). Its limits are the recursion's: `StackOverflowError` past the profile's call depth of waiting callers, and each activation's own fuel, the caller's left at the call. The bodies are an `Option`: none before a program defines anything, when no call of a function is supported (as lowering's theorem has it); some, even empty, after, when a call dispatches. Its arguments are read left to right. `Core.kwcall(nt, f, args...)` (#379) reads the keyword values' tuple, then `f`'s value (a statement's, as lowering reads `Main.f` just before the call, #700), then the arguments, and calls `keywords::kw_call` on the process's declarations (`kw_m`, #2046): `string(n; base, pad)` runs; any other callee throws `kw_error`: Julia's `MethodError` naming a builtin as Julia does, for one whose Base function takes no keywords; of one whose function does (`kw_op`, #2559), refused (R4703); of an intrinsic's value, refused (R4702), as Julia names it `(::Core.IntrinsicFunction)`, #1607. `Core._apply_iterate(iterate, f, a…)` (#2084, `s_splat_m`), a splatted call's, reads `iterate`, `f` and the arguments, then calls `f`'s value on the values each argument gives (`splats`): a tuple's elements, a number's, a `Bool`'s or a `Char`'s own; `nothing`'s is `iterate`'s `MethodError`, and any other value's (a range, a string, an object with its own `iterate`) isn't supported yet. It calls a builtin by its name and a method by dispatch (`s_value_call`), as `s_user_call` does. `Core`'s builtins (`tuple`, `===`, `isa`, `typeof`, `getfield`, `fieldtype`, `<:`) read as their functions (`core_fn_of`), so `Core.tuple` can be the callee. `Core.declare_global(M, :x, strong)` (#2525, `declare_global_m`), the untyped declaration lowering makes, is `process::declare` on Main's globals, or a user module's (#2353, `module_declare`); a program can't read its value, and other arguments (Base, Core) are refused. `Core.declare_const(M, :x, v)` (#2877, `declare_const_call`), which a program calls, is the same kind of declaration: `v`, `M`'s `x` bound as a constant by `process::module_define_const` (Main's or a user module's, the version advanced as `const` advances it, #2876) when `modules::const_target` finds nothing blocking it; else the builtin's call (`modules::declare_const_m`), which gives rc2's `TypeError`s, `ArgumentError`s and `const`'s errors, and refuses a declaration it would make (R4124), as the tree evaluators, which run it as a builtin, hold only plain globals; lowering reads its path as Core's global (`core_path`), and a call through its value is the builtin's. A user module's global (`Module::User(k)`, #2353) is read as `getglobal` reads it (`module_get`), and assigned by a statement unless it is a constant or an import (`user_store_blocks`, rc1's errors naming the module); a name it doesn't bind is made, as Main's is. `Core.apply_type(Type, T)` (#655, `apply_type_m`) interns `Type{T}` and gives it as a value, printed `Type{…}`; any other application isn't supported yet. |
| `builtins` | `op_of(name)`: a builtin's operation by its name, 0 for any other name. Aliases share one: `÷` and `div`, `%` and `rem`, `⊻` and `xor`, `!=` and `≠`, `<=` and `≤`, `>=` and `≥`, `===` and `≡`, `!==` and `≢`; 31 to 35 are `tuple` (`Core.tuple`), `length`, `getindex`, `getfield` (`Core.getfield`) and `indexed_iterate`, which destructuring calls (#378); 36 to 39 are `:`, `first`, `last` and `iterate` (#338); 40 and 41 are `lastindex` and `firstindex`, which `x[end]` and `x[begin]` call (#417): a tuple's or range's length (and 1), a number's 1, and in a dimension `d` what Julia's `axes(x, d)` gives (`MethodError` on `axes` for a tuple or `nothing`; a `d` below 1 is unsupported). `call(name, values, out)` runs it, and appends what `print` and `println` write to `out`. The other functions are `apply` (an operation on the values), `binary` (on two of them), `equal` (`==`, element by element on tuples, so `(1, 2) == (1, 2.0)`) and `less` (#419: `<`, `<=`, `>` and `>=` with a tuple or a range, as Julia's generic ones: tuples at the first elements that aren't `==`, by those elements' `<`, else the shorter first; ranges as arrays, an empty one first, then by their firsts, then the shorter; `<=` is `(a < b) | (a == b)`; values with no order a `MethodError` naming `isless` and them). `length` counts a tuple's elements and is 1 for a number; `getindex` takes an `Int64` or a `Bool` position from 1, a number being its own one element, and throws `BoundsError` out of range (a float position into a tuple is made an `Int64` as `Int(x)` makes it, `InexactError` if it isn't one; into a number, a `MethodError`; into a range, Julia's `ArgumentError`, unsupported). With a range of positions (#425), `getindex` gives a tuple's elements there as a tuple, and a range's as a range (an empty range of positions gives one even out of range); out of range, a tuple's `BoundsError` names the first position, and a range's the range of positions. With `:` (#2555, `index_all`), `getindex` gives a tuple or a range itself, as Base's `getindex(t::Tuple, ::Colon)` and `getindex(r::AbstractRange, ::Colon)` do; anything else a `MethodError`. `indexed_iterate(x, i[, state])` gives a tuple's element and the next position, and `(x, nothing)` for a number, once; `getfield(t, i)` a tuple's element at an `Int64` position. Integers of every width (#1645, layer 4): an operation on two integers, one of another width than `Int64`'s (`fixeds`, `typed_op`), is base's `ints` method at their promoted type (`arith`, `divs`, `lt`, `shift`; `/` at the promoted type as `Int64`'s where an `Int64` holds both words, `quotient`), its result `values::of_typed`; with a float, as the `Int64` that holds the integer (`demote`); `==` by value (`fixed_equal`); `-x`, `~x` and the conversions `Float64`, `Int64` and `Bool` (`fixed_unary`, `fixed_convert`: `InexactError` out of range, `convert(Int64, x)` from a `UInt64` and `trunc(Int64, x)` from a 128-bit one). A wide integer with a float, `/` past `Int64`, `Float64(x)` past `Int64` and `^` of one are not supported yet. `codeunit(s, i)` (58, a `UInt8`, `BoundsError` out of range), `codepoint(c)` (59, a `UInt32`, `InvalidCharError` for a malformed character) and the integer types' constructors `UInt8` to `UInt128` (60 to 68; #1645, layer 5: `widths_call`, `int_ctor`, `to_kind`): of an integer or a `Bool` its value in the type, or Julia's `InexactError`, `convert` from a type of the same width and `trunc` from any other; of a character `T(codepoint(c))`; of a float, not supported yet; a type's value runs its constructor (`kind_op`). `prevind(s, i)` (69) and `isvalid(s, i)` (70, #2120) of a string and an `Int64`, by `Text`; `cmp` (71) of two strings or two characters, -1, 0 or 1; `startswith` (72) and `endswith` (73) of a string and a string or a character, by bytes but never at a piece of a character (`Text.starts`, `ends`); `occursin` (74) of a string or a character in a string, by characters for a one-character needle and by `find_bytes` otherwise (`str_occurs`, `Text.has_char`, `occurs`). Both directions of string search require whole characters at both ends of a byte match (`Text.match_at`, #2854); and `s ^ r` of a string or a character (`str_repeat`, `Text.rep`), refused for a negative `r` (Julia's `ArgumentError`) or past `REPEAT_MAX` bytes; `findfirst` (75) and `findnext` (76) of a string or a character in a string (`str_find`, `str_find_char`, `Text.find_char`, `find_bytes`): a string's match as a range, a character's as an index, or `nothing`, with `findnext`'s `BoundsError` and `StringIndexError`, and a byte search's out-of-range index refused (Julia's error there holds `codeunits(s)`); `findlast` and `findprev` (#2608), their mirror (`str_rfind`, `str_rfind_char`, `rfind_check`, `rfind_end`, `Text.rfind_char`, `rfind_bytes`): `findprev` answers `nothing` at 0 and one past the end, a `BoundsError` outside, no `StringIndexError` (from inside a character it looks back from there), and a longer needle looks from the end of `k`'s character, or from the end for any `k` past it, as rc1's `_rsearchindex` does; `s[a:z]` of a string and a range (`str_slice`: "" for an empty range, `BoundsError` with the range, `StringIndexError` at either end inside a character, else through the end of `z`'s character); `reverse` (77) by characters, last first (`Text.rev_upto`); and `Symbol(s)` (78; the type's call, as `Char(x)`'s is 57), a zero byte Julia's `ArgumentError` (`Symbol name may not contain \0`, #2341); `lpad` (79) and `rpad` (80) of a string or character, to a width in columns (`textwidth`, `lexer::widths::text_width`), with a string or character pad (a space by default), a wide pad's remainder cut after the character that reaches the width (`Text.pad_rem`, Julia's `_pad_remainder`); a pad of no width is Julia's `ArgumentError` (`zero_fill`, #2341: the pad as `repr` writes it, and for a pad of one byte how to pad by bytes), and a fill past `REPEAT_MAX` is refused; `escape_string(s)` (81), each character as `repr` writes it (syntax's `escape_char`) but `$` as itself (`Text.escape_str`), its `esc` and `keep` arguments not yet taken; `unescape_string(s)` (82), Base's escapes (`Text.unescape`: a step a byte or an escape, `unesc_one`, every escape being ASCII), its digits read by syntax's `hex_digits` and `oct_digits` and its letters by `c_escape`, but `\$`, `\'` and a backquote Julia's `ArgumentError`, as each bad escape is, with its message (`Text.unesc_bad`, #2341), its `keep` argument not yet taken; other arguments are refused. `typemax`, `typemin`, `floatmax` and `floatmin` (#2605, `bound_call`) transcribe Base's literals: each integer type's bounds, `Bool`'s, `Char`'s (`'\xff\xff\xff\xff'` and `'\0'`) and `Float64`'s (±Inf; `floatmax` and `floatmin` its largest finite and least normal), of a number its type's and of no argument `Float64`'s (`floatmax()`); Julia's `MethodError` for a value of no `Real` type, a seeded type with no method, two arguments or `typemax()`; `Float16`, `Float32`, a type the program made and a struct's instance are refused. `round`, `trunc`, `floor` and `ceil` (#2609, `round_call`) are Base's methods: of a `Float64` the mode's intrinsic (ties to even for `round`), of an integer or `Bool` itself, and `round(T, x)` `convert(T, round(x))` to `Float64`, `Int64` (`Integer` and `Signed` of a float), `Bool` and, of an integer, any integer type; a float to another integer width (#1868), `trunc(Int, x)` past the range, a value that is no number, and a `RoundingMode` (none is a value yet) are refused. `throw(v)` (#2732, `throw_of`), Core's builtin, a primitive: `v` thrown as it is, base's `Exception::Thrown(v)`, whatever it is (a string, a `BigInt`, a symbol, an instance; so it is among `text_refusing`'s and `big_refusal`'s readers), and rc1's `ArgumentError` (`throw: too few arguments (expected 1)`) for another count; a value holding a mutable instance is refused (R1015), as its report's `show` would need the heap. Quoted code (#1446): `QuoteNode(v)` and `LineNumberNode(l)`/`LineNumberNode(l, f)` (`quoted_call`; stand-ins for boot.jl:697-709, which need quote and `eval` to load) make Core's immutable instances (`quote_node`, `line_node`; a `String` file becomes a `Symbol`, any other but `nothing` is `new`'s `TypeError`; another call is refused, R1481). A value holding quoted code (`has_code`, `codes_in`) reaches only `===`, `!==`, `tuple`, `getfield`, a tuple's length, indexing and iteration, and the constructors (`code_op`); any other builtin refuses it (`code_refusing`, R1480), as `throw` does: printing, `==` and `hash` of it are Base's, not Verne's yet. |
| `parse` | `parse_call(tried, vs)` (#2612; `specs/Parse.antt`): Julia 1.14's `parse(T, s)` and `tryparse(T, s)` (`tried`) of a fixed-width integer type, `Bool`, `Float64` or `BigInt` and a `String` or `SubString`, over numtext's `read_int`, `read_bool`, `read_f64` and `read_big` (#2002; `BigInt`'s, rc1's preamble then GMP's `mpz_set_str`, #1450), an integer's base from a prefix or 10. A failure is `nothing` for `tryparse`; for `parse`, rc1's `ArgumentError` or `OverflowError`, its message from numtext's `IntError` and the string's `repr` (`int_message`, `int_failure`), and for `Float64` every failure (bad text, overflow, underflow) is rc1's `cannot parse "…" as Float64` (`float_message`). `parse` of an integer type or `Bool` and a `Char` is rc1's digit `parse` in base 10 (`char_parse`: the digit, `invalid base 10 digit` for a letter, `invalid digit` for any other character, `InexactError` for a `Bool` past 1; `big_char` for `BigInt`). A second argument rc1 has no method for (a number, `nothing`, a tuple, a `Char` for `tryparse` or `Float64`) is its `MethodError` under the called name. Refused: another type (`Float32`, `BigFloat`; R4520), another second argument (a user's instance might be a string; R4521), a text of 2^60 bytes or more for `Float64` (R4522), and keyword calls (`base = 16`, #2046). A stand-in for Base's `parse` methods: each type's arm is one rc1 method. |
| `int_intrinsics` | `call(k, vs)` (#2733; `specs/IntIntrinsics.antt`): `Core.Intrinsics`' integer functions, intrinsics 22 on (`add_int` to `not_int`, the shifts `shl_int`, `lshr_int`, `ashr_int`, `checked_sadd_int` to `checked_urem_int`, and `flipsign_int`, 22 + 35, #3800), on two integers of one type (a shift's count of any integer type) or one integer: rc1's C on the type's bits, `base::ints`' `same_int`, `cmp_int`, `unary`, `shift_bits` and `overflows` over its `Word`s, a `Bool` one bit wide. Operands of two integer types are rc1's `ErrorException`, a checked division by zero or of `typemin` by -1 `DivideError`; refused (#2747): an operand that is no integer, the `Bool` cases where rc1's compiled code and C differ, and a division by zero or of `typemin` by -1. `builtins::intrinsic` calls it once the count of arguments is checked. Intrinsics 22 + 33 and 34, `add_ptr` and `sub_ptr`, are `pointers::arith`'s (#3380 K3). The conversions (layer 3) take a type first: `trunc_int`, `sext_int`, `zext_int` and `uitofp` (36 to 39), and `convert_call(c, vs)` for the float block's `sitofp` and `bitcast`, to an integer type, `Float64` or (`bitcast`) `Char`, by C's bit sizes (a `Bool` a byte: where compiled code's one bit answers otherwise, refused), C's `ErrorException` where the widths don't fit, `uitofp`/`sitofp` rounded by `nat`'s `to_f64_bits`; `fpiseq` (40) of two floats. A pointer's `bitcast` is `pointers::cast_from` (#3380). |
| `casts` | `call(k, v)` and `fptoi(signed, h, v)` (#4424; `specs/Casts.antt`): the intrinsics that count an integer's bits or turn its bytes around (`ctlz_int`, `cttz_int`, `ctpop_int`, `bswap_int`), at the type's width and of its type, and `fptoui` and `fptosi`: a `Float64`'s whole part as an integer type, refused (R4570) where the type doesn't hold it, which rc2 leaves undefined. `max_float` and `min_float` are `builtins`' `pick_float`, and `Core.ifelse` is `reflect::ifelse_of` and `Core.Typeof` `reflect::core_typeof_of` (#4641: the type by which a call looks a value up, interned; refused for an open type, R4836). |
| `apart_names` | `is_apart(n)` (#4424; `specs/ApartNames.antt`, both generated by `tools/julia/apart_names.jl`): the names that the prelude binds in Base though rc2's `Base` has none of that name, the helpers of its submodules (`Base.Math.two_mul`). Base's source reads them; a program's `Base.two_mul` is refused. |

**Splatted type parameters** (#2787). `Tuple{Int, xs...}` arrives as a splatted call of the global
`Core.apply_type`. It has no function value here, so `s_splat` recognizes that operand by module and
name. For either kind of call, `s_splat_args` reads every group before expanding any of them.
`s_splat` then passes the values to the direct call's `apply_type` or calls the ordinary callee.
The same iteration limits apply to both. A range, a string or a program's own iterator is still refused.

**What a call gives**, as Julia does:
- **Integers:** `Int64` arithmetic, comparison and bit operations, through `base::int64`.
- **`Bool`s:**
  - A `Bool` among numbers is 0 or 1 (`true + true` is `2`).
  - On two `Bool`s, `*`, `&`, `|` and `⊻` give a `Bool`; `div`, `fld` and `cld` give the left one, `rem` and `mod` give `false`, and a `false` divisor throws `DivideError`.
  - `+(true)` and `-(true)` are `Int64`s.
  - `!` and `~` negate a `Bool`; `~` also inverts an `Int64`'s bits.
- **Equality:** `==` compares numbers by value, and anything else as `===`.
- **Comparison chains:** `a < b < c` is Julia's `a < b && b < c`: each comparison before the last must
  give a `Bool` (else `TypeError`), and the last one's value is the chain's, as it is (`1 < 2 < missing`
  is `missing` in Julia 1.14). With M4's builtins every comparison gives a `Bool`, so this shows only in
  the proof that the lowering agrees with `eval` (#336).
- **Several arguments:** `+`, `*`, `&`, `|` and `⊻` fold any number from two, from the left.
- **Floats:**
  - A `Float64` meets an `Int64` or a `Bool` as Julia promotes them, for `+ - * /`.
  - `/` always gives a float, `Int64`s included.
  - Comparisons with a float are exact (`9007199254740993 > 9007199254740992.0`).
  - `^` (#940) is base's `int_power`: an `Int64`'s power wraps, a `Bool`'s is a `Bool`, and a negative power of
    anything but 1, -1 and `true` is a `DomainError`. Not yet: a power of a float or by one (#793). A literal
    negative exponent, however written (`2^-1`, `^(2, -1)`, `2^(-1)`: `ast::literal_power`), is
    `Base.literal_pow`'s in Julia (`2^-1` is `0.5`): `eval` calls the builtin below on `^`'s value, `x`'s and the
    exponent's (`lit_call`), as lowering does.
  - `literal_pow(f, x, p)` (#940) is `Base.literal_pow(^, x, Val(p))` for Base's `^` (`literal_pow_of`): -1 is
    `inv(x)` (`1/x`) and -2 its square on an `Int64` or a `Float64`; any negative power of a `Bool` is `inv(x)`,
    1.0 or Inf (`false^-1` is Inf). `/` and `*` run under the name it was called by, so a `MethodError` keeps
    it (`literal_pow_of-named`). Not yet: other negative powers (`Float64 ^ Integer`, #793), another `^` (Julia
    calls `f(x, p)`), and a power of 0 or more, which lowering never sends; a program can't name it (`nofn`).
  - `false * x` is a zero with `x`'s sign, even for NaN and the infinities (Julia's strong zero), and
    `false + x` is `x` itself, `-0.0` too (`ifelse(b, 1 + x, x)`).
- **Keyword arguments:** a call with keyword arguments runs as `Core.kwcall` does in the other evaluators
  (`kwcall`, #2046): its compound arguments in source order (`prep_e`), then the keywords' NamedTuple type
  built and interned (`kw_type_e`, as `reval` does), then the keyword values that are names, then the
  positional names (`args_e`, #307), then `f`'s value, then `Keywords.kw_call`: `string(n; base, pad)`
  runs; another callee throws `kw_error`'s exception, a `MethodError` (its arguments and keywords not
  shown yet, #420), or a refusal for a builtin whose Base function takes keywords (`kw_op`, #2559, R4703).
  A keyword name that isn't a plain name is refused (R2517), as is an argument read later that isn't a
  name or a literal (R2516; `prep_e` never leaves one).
- **Conversions:** `Float64(x)`, `Int64(x)` and `Bool(x)` of one value: exact, or `InexactError`
  (`Int64(2.5)`, `Bool(2)`); `nothing` is a `MethodError`.
  - Unary `-` negates; `print` writes Julia's shortest digits (`base::print::print_float`).
  - `rem` and `mod` of floats are Julia's (`base::float64::frem`, `fmod`), and `div`, `fld` and `cld`
    are `round(x / y - rem(x, y, mode) / y)` as in Julia 1.14 (#323, #366: 1.13 had
    `round((x - rem) / y)`, which differs on signed zeros and NaN payloads); bit operations on a float are a
    `MethodError`.
- **Errors:**
  - The wrong number of arguments, or a non-number, is a `MethodError`. It carries the method and the
    arguments that Julia reports (`b.reported`, #367): an alias under the function's own name (`%` is
    `rem`), and a generic method's callee where Julia's calls one: `a > b` is `isless(b, a)`,
    `first(x)` is `iterate(x)`, `last(x)` is `lastindex(x)`, `a, b = x` is `iterate(x)`. Not yet:
    `div`'s `RoundingMode` argument, and a keyword call's keywords (both empty for now).
  - A comparison of one argument (a function in Julia) is `Unsupported`. `===` of any but two is Julia's `ArgumentError` (`b.egal_arity`, #2341: `===: too few arguments (expected 2)`), as `arity_thrown` writes a builtin's.
  - So is a name outside the table.
  - `length`, `getindex`, `first`, `last`, `iterate`, `lastindex`, `firstindex` and destructuring take
    a number (its own one element), a tuple, a range, a string or a character. Of a struct's instance,
    a symbol, a type or a function they are Julia's `MethodError` (`b.no_scalar`, #2057), not the
    number's answer; but `first(x, n)` and `last(x, n)` of a negative `n` are Julia's `ArgumentError` for
    any `x` (`b.take_negative`, #2341).
  - Calls Julia has a method for and the table lacks are `Unsupported` (`b.kind_refusing`, #2057,
    #2144), not a `MethodError`: `T[…]` (a `Vector{T}`, #2061: R1018) and `vect`, which lowering calls
    for `[…]` (a vector, #2060: R1017), each with its code (`b.refusal`); `+`, `-`, `*`, `/` and `mod` with a
    range; `x % T`; `!f`; an index, a count or a state of another width than
    `Int64`'s except when indexing a number or a range. A number accepts any integers equal to one.
    A range rejects `Bool`. Several indices convert to `Int64` and each after the first must be one.
    A single index keeps its type in a bounds error (#3605), and one of any type reaches every element, a
    negative one too (#4451, ADR 0001 case 0018). A stepped range needs a different
    representation and stops at the three-argument colon (R1474).

## Specs

| File | What it defines |
|---|---|
| [`BaseMethods.antt`](specs/BaseMethods.antt) | Base's methods of the builtin operators and constructors, as tables (#1682, `src/base_methods.rt`, generated by `tools/julia/base_methods.jl` from Julia's own methods and `showerror`): `TEXT` (a pool of the lines' bytes), `CANDS` (each candidate's text before and after its two slots, where it is, and each slot's text when matched and not, the kinds that match it, whether it matches only the first argument's kind, its weight and its bonus) and `ROWS` (for a function and 0, 1 or 2 arguments, its candidates and which tuples of kinds are listed); `row` finds a row and `many` says when more arguments read the row of two. |
| [`Candidates.antt`](specs/Candidates.antt) | Julia's closest candidates for a builtin's `MethodError`, from `BaseMethods`' tables (#1682): `kind` (0 to 10 for the kinds the tables know, 11 for an instance), `in_mask`, `score` and `line` of a candidate for two kinds, `cands`, `listed` (`listed_kinds`, `known_all`, `row_count`), `closest` (the first three by `Closest.ranked`) and `strings` (when Julia hints at `*` after `+`). `"a" < 'b'`, `"a" * 1`, `nothing - 1` and `Int64(1, 2)` print as Julia does; a call whose list names a standard library's file (`1 - 'a'`), and `div`, `fld` and `cld` of two (whose error is another call's), aren't listed. |
| [`BaseNames.antt`](specs/BaseNames.antt) | `in_flat` and `is_base_export`: the names Base and Core export, Julia's own, and `eval` and `include`, which every module binds for itself (#2563); `is_core_export`, Core's own, which a `baremodule` sees (#2353); `is_base_public`, the names Base makes public without exporting them, which no module sees (#3302); `is_type_export`, those that name a type (#2910); `is_func_export`, those that are Base's own generic functions (#3247); `is_sub_shared`, those every one of Base's submodules made by `module` binds to Base's own value (#3152) (`src/base_names.rt`, generated by `tools/julia/base_names.jl`, #513). |
| [`PreludeMethods.antt`](specs/PreludeMethods.antt) | `is_partial`: the functions of Base the prelude holds only some of the reference's methods of, whose closest candidates the command line refuses to print (#3298) (`src/prelude_methods.rt`, generated by `tools/julia/prelude_methods.jl`). |
| [`OwnText.antt`](specs/OwnText.antt) | `is_own`: the types for which Base has a `print`, `string`, `show`, `repr`, `showerror` or `summary` of its own (#1071) (`src/own_text.rt`, generated by `tools/julia/own_text.jl`) |
| [`DefaultText.antt`](specs/DefaultText.antt) | `own_value`: whether a value, or one inside it, is an instance below such a type, which the builtins would write by the default text (#1071) (`src/default_text.rt`) |
| [`Crossed.antt`](specs/Crossed.antt) | `whose`: whose method a call would run, asked where Base has constructors that Verne can't hold: `Crossed` where the reference finds the program's constructor ambiguous with Base's for every number or character, or runs Base's (#1066), refused as R1584 (`src/crossed.rt`) |
| [`Ops.antt`](specs/Ops.antt) | Generated from `builtins.tsv` (#1766), and passed on by `Builtins.antt`: the `Builtin` record, the `table` with `lookup` and `op_of`, `OPS`, `fn_names`, `intrinsic_names`, `canon`, `is_intrinsic_op`, `proc_op`, `core_op` and `fn_op` (`src/ops.rt` the same in code). |
| `eval::broadcast_name` | Dotted operator calls such as `x .+ y` need broadcast lowering. Until #2093 the tree evaluator and lowering both refuse them before name lookup (#2706). |
| [`Eval.antt`](specs/Eval.antt) | `State` and `Binding`, `lookup`, `bind`, `read_var` (a global, or Base's `nothing`, `Inf` and `NaN`, or a type a program can name as a value, `Typeof.type_value`, #655; any other name Base or Core exports is `Unsupported`, not `UndefVarError`, #513), `lit_value` (with `float_lit`: a float literal's exact value `m × base^±e` rounded once by RattleIeee's `round`, through `nat`'s `ratio_to_f64_bits`; a zero first; `Float32`, and a net exponent past 5000, unsupported; a string `str` of its bytes and a character `chr` in Julia's layout, as the parser decoded them, #744; an integer by `int_lit`, #1645: a decimal one an `Int64` if that holds it and else an `Int128`, a hex, binary or octal one unsigned and `uint_bits` wide, as JuliaSyntax sizes it: hex and binary by the digits written, octal by the digits and the value, `BigInt`s past 128 bits unsupported; the value `nothing` of `(return nothing)`, #296 layer 6), the spine's `head_of` and `callee`, the folds `seq`, `values`, `chain` (`first`, `link`, `test`, `compared`, `finish`), `call` (a name Main binds isn't called, `value_call`, #656, #667: a call reads its callee's value first, then the arguments, as 1.14 does), `assign`, `short`, `node`, and `eval` and `run`. `eval (suc f)` gives `eval f` to the folds, so the spec isn't recursive except in `eval`. |
| [`Builtins.antt`](specs/Builtins.antt) | The builtins' `table` (#350): each `Builtin`'s name (aliases share an operation), operation, whether it prints, whether it never throws, and how many arguments it takes (`min`, and `max` or none); `op_of` looks a name up in it. The builtins as values (#667): `fn_names` and `canon` (each operation's function as Julia prints it, aliases sharing one), `fn_op` (which operations are functions a program can read), `fn_decls` (their declarations, `typeof(NAME)`, seeded after types' builtins so that operation `k`'s is at `builtins-COUNT + k - 1`), `shown` (`Colon()` for `:`), `fn_decl_of`, `fn_of_op`, `op_decl`, `value_op` (the operation behind a value a call can run, a builtin's function or a type that converts) and `builtin_of` (that builtin's name, if any: the one test the three evaluators share, #706). Then `as_int`, `equal`, `ints`, `on_ints`, `bools`, `numbers`, `binary`, `unary`, `fold`, `is_nary`, `arity_error`, `apply`, `close`, `print_value` with `elems` and `more` (a tuple's elements, a `mutual` block; each element as `show` writes it, `show_pick` of what `print_value` writes, so a symbol prints `x` alone and `:x` inside a tuple or a struct, `show_elem`, #740, and a string or a character its bytes alone and Julia's `repr` inside one, `"a\n"` and `'\''`, with `syntax`'s `repr_invalid` and `repr_char`, #744), `print_all`, `any_float`, `call` (the outcome) and `printed` (the bytes). A call refuses what it would answer wrongly (`refusing`): `print_refusing`, and `big_refusal` (#1450: a `BigInt` given to any operation but `==`, `!=`, `===`, `!==`, `print`, `println`, `tuple`, `getfield`, `typeof`, `isa`, `string` and `repr` is refused with R1450, but a tuple's `length`, indexing and iteration take one as an element; `===`, `!==`, and `==` of two instances, compare one by its integer wherever it is held (the maintainer's decision on #1450, option (B): rc1 compares two `BigInt`s' addresses, so `big(2) === big(2)` is a known difference; R1451, which refused these, is retired); `big_hold` says where a value holds one, `big_equal` is `==` of one by value; the arithmetic (layer 3) takes one, but not inside a tuple or an instance, `big_arith`, `nested_in`; `big` and `BigInt` of other than one argument, R1454). `BigInt` arithmetic (#1450, layer 3) is `bigs`, on bigint's contracts: two integers of any types promoted to `BigInt` (`big_ints`: `+ - *`, `& \| ⊻`, the divisions by `big_divs` with `big_division`'s rounding and Julia's `DivideError` by 0, the shifts by `big_shift`, a negative count the other way, a count out of the range operators.jl converts it to (`count_out`: past `typemax(UInt)` for an `Unsigned` count, `unsigned_count`, outside `Int`'s for another) answered without shifting by `out_shift` (#2826), and a left one of 2^24 bits or more R1453, and the comparisons); a `BigInt` and a float compared exactly and never true of a NaN (`big_float_op`), their arithmetic and `/` a `BigFloat`, R1452; `big_unary` for one; `big_of` for `big(x)` and `BigInt(x)` (`InexactError` for a float with a fraction, of what is no number R1454); `big` of a float a `BigFloat` (#1450, layer 5b: `big_of_float`, exactly at 256 bits, made by `bigf_value`, which refuses one past numtext's limits with R1457), printed by `print_bigfloat`, `==` with any number by `bigf_equal` (each side exact, IEEE's `==`), `===` by its contents; any other operation on one R1456 (`bigf_in`, and `getfield` of one); and `typemax` and the other bounds of `BigInt` and `BigFloat` R1455 (`no_bound`), and `text_refusing` (#744), a string or a character given to any operation but `==`, `!=`, `===`, `!==`, `print`, `println`, `tuple`, `string` and `repr` (`text_op`), or `*` of strings and characters alone (`concat_call`); but a call that has no method in Julia and whose candidates `Candidates` lists throws its `MethodError` first (`text_no_method`: one bit of `call_mask`, whether a value is text, then the opaque `listed_rest`, so that a call of another function, or of numbers alone, computes to false; #1675, #1682: `"a" - "b"`, `"a" < 'b'`, `-("a", "b", "c")`); `Float64`, `Int64` and `Bool` (28 to 30, `conversion`, #1649) take any argument: a listed call (`Candidates.listed`), Julia's `MethodError` for a type, `construct_error`; of one number, `convert`; any other call refused; `isless` of one is refused too (`no_isless`), where Julia orders them. `string` (50) is `string_of`, what `print` writes of each argument as a string, and `repr` (51) is `repr_of`, what `show` writes; of a mutable instance, both are refused until they read the heap. The float intrinsics (#1539, operations `INTRINSIC_BASE` to `INTRINSIC_BASE + 21`, 1000 to 1021 since #2376, each spec taking its index from 0, after `OPS` and a gap that builtins with function values grow into, so with no function value or declaration): `add_float`, `sub_float`, `mul_float`, `div_float`, `neg_float`, `abs_float`, `copysign_float`, `sqrt_llvm`, `ceil_llvm`, `floor_llvm`, `trunc_llvm`, `rint_llvm`, `fma_float`, `muladd_float`, `fptosi`, `sitofp`, `bitcast`, `have_fma`, `eq_float`, `ne_float`, `lt_float`, `le_float`, each [`base`](../base)'s spec on bits (`intrinsic`: `intrinsic_arity`, `float1`, `float2`, `intrinsic_one` to `intrinsic_three`; another number of arguments or other operands unsupported). A program calls them by their paths, `Core.Intrinsics.x(…)` or `Base.x(…)`, which lowering reads as the name (#1595); Main doesn't see them unqualified. As values (#1607) they are `Core.IntrinsicFunction`s, a primitive type under `Core.Builtin` declared after the operations' functions (`intrinsic_decl`, at `INTRINSIC_DECL`): `intrinsic_value` holds the name in a one-symbol instance, which `intrinsic_of` gives for an intrinsic's name, so `===`, `typeof`, `isa` and dispatch are Julia's; `print_value` writes the name and `show_pick` the path, `Core.Intrinsics.add_float`. `canon` of an intrinsic's operation is that path, which the table also holds (`intrinsic_names`), so `value_op` and `builtin_of` call through a value by it. `core_type_of` gives the types a program names by a `Core.` path alone (#1650): `Core.Builtin` (types' builtin) and `Core.IntrinsicFunction`, whose node a process's store holds from the start, at `INTRINSIC_TYPE` (`Process.start_defs`), so its type value needs no interning. Julia's interpreter, which runs a call through a value, calls C, with other answers than compiled code on some arguments (ADR 0008's note on #923): `intrinsic_named` refuses those (`interp_differs`: a signalling NaN's `ceil_llvm` and kin, `fma_float` and `muladd_float` of a NaN, a `muladd_float` that fusing changes, an `fptosi` out of range) when the call is by the path, and calls by the bare name keep compiled code's answers. Lowering calls a top-level direct call by the path too, as Julia interprets it (#1648), and a method body's by the name. Integers of every width (#1645, layer 4): `is_fixed`, `fits64`, `demote`, `wide_float`, `fixed_float_equal`, `fixed_equal`, `arith_code`, `divs_code`, `shifted_bits`, `shifted_signed`, `quotient`, `typed_op`, `fixed_other`, `fixeds`, `fixed_convert`, `fixed_unary`. Layer 5: `kind_op`, `ctor_kind`, `to_kind`, `int_ctor`, `int_name`, `to_int_type`, `int_target`, `widths_call`.. `SubString{String}` (#2199): `SubString(…)` and `String(…)` (`substring_call`, `string_ctor`, `sub_new`, `sub_of`), and the operations whose answer is a view's text alone read it as a `String` (`view_op`, `viewed`, `flat`); layer 3: indexing, `iterate`, `thisind`, `nextind`, `prevind`, `codeunit`, `findnext` and `findprev` of a view (`index_op`, `indexing`, `sub_index`): `s[k]` and `iterate(s, k)` read the parent at `offset + k` (`sub_getindex`, `sub_iterate`), `s[r]` is a view, and the rest are of the view's text, their errors naming the view (`relabel`); `call_full` is `sub_index` where `indexing`, else `call_plain` of `viewed`. Layer 4: `strip`, `lstrip`, `rstrip`, `chop` and `chomp` of one `String` or `SubString` (builtins 85 to 89, `strip_op`, `strip_call`, `trim`): views made by `sub_cut` (`SubString(s, i, j)`), `whole` (`SubString(s)`) and `raw_prefix` (`raw_substring(s, 1, k)`, at the view's own offset), from `Text`'s `first_kept`, `last_kept` and `chomp_len` and `Chars`' `is_space` (Julia's `isspace`); layer 5: `strip(s, chars)`, `lstrip` and `rstrip` with `chars` a `Char` or a tuple of them (`strip_with`, `Chars`' `dropped` and `in_chars`); a string's `chars` with a string is Julia's `ArgumentError` (`both_strings`, #2341); the predicate forms and `chop`'s keywords are refused (#2333). The others refuse a view. `setindex!` (#2090, `setindex_call`): Julia's `MethodError` for every value eval has (none is a mutable container), naming the call; refused for a range, a number or a type (`unsettable`), where rc1 says more, and with no arguments. A program's own type meets its methods first (`EvalIr`'s `opens`, and `fresh`, #2082) |
| [`Text.antt`](specs/Text.antt) | A string's bytes by index (#744), as Julia 1.14's `base/strings/string.jl` reads a `String`, test for test: `at` (byte `i`, 1-based), `thisind_in`, `nextind_in`, `iterate_in` (the character's word and the next index), `getindex_in` (none inside a character, Julia's `StringIndexError`, which `str_index` throws with the string and the index, #1581), `inbounds`, `isvalid` (in bounds and a character's start, for cli's `StringIndexError` text) and `last_index`; the code is `src/text.rt`. `Builtins`' `text_call` runs `length` (lexer's `char_count`), `ncodeunits` (52), `getindex`, `iterate`, `lastindex`, `firstindex`, `thisind` (53) and `nextind` (54) on them, for the shapes `text_shape` names; and orders two strings (`bytes_less`, Julia's `cmp`) or two characters (by their words) for `<`, `<=`, `>`, `>=` and `isless` (56), and answers `isequal` (55) of a string or a character as `===` (`text_call2`). Symbols compare by bytes (#2925). On tuples of symbols, Bool, Int64 and nested tuples of these, `isequal` and `isless` agree with ordinary equality and order. Other tuple elements are refused (R1473). |
| [`Chars.antt`](specs/Chars.antt) | A `Char`'s code point and arithmetic (#1582), as Julia 1.14's `base/char.jl` computes them on the character's word, test for test: `codepoint` (`UInt32(c::Char)`: an ASCII byte, else the seven-bit groups of the `payload` after `malformed`'s tests: `lead_ones`, `zero_bytes`, `bad_cont`), `char_of_point` (`Char(u::UInt32)`), `char_of_int`, `char_of_s32`, and `char_shift` (`+%` and `-%` of a character and an `Int64` or a `Bool`: an ASCII character adds as `Int32(u) ± y`, any other as `Int32`s); each a `Coded`, the word or the exception Julia throws (#1643): `InvalidCharError`, `CodePointError`, and `InexactError`s named `trunc(UInt32, z)`, `trunc(Int32, y)` and `convert(UInt32, s)`. The code is `src/chars.rt`. `Builtins`' `text_call2` runs `c + y`, `y + c` and `c - y` for an `Int64` or `Bool` `y` (`char_shift_out`) and `c - d` (`char_diff`), and `text_call` runs `Int64(c)` and `Float64(c)` (`char_number`). `Char` is builtin 57, a type that converts as `Float64`, `Int64` and `Bool` do (`value_op`): `Char(n)` of an `Int64` is `char_of_int`, of a `Float64` `char_of_float` (`UInt32(x)`'s `InexactError` unless it is whole, from 0, below 2^32), of a `Bool` its 0 or 1, of a character itself, of another integer type `Char(UInt32(x))` (`char_of_u32` of `to_kind`'s `UInt32`, its `InexactError` as it is; #2720) (`char_call`). The general category (`category`, Julia's `category_code`: 31 for a malformed character, else `unicode`'s table at the code point, #1757) and `is_space` (Julia's `isspace`, on the category; `strip`'s white space and builtin `isspace`). Refused: `Char` of anything else (Julia's `MethodError` lists Base's constructors, one at a path in Julia's installation), `codeunit`, `UInt32(c)` and `'a':'c'`. |
| [`Classes.antt`](specs/Classes.antt) | The character classes of a `Char` (#1757), each Julia 1.14's definition on the character's word: `category_in` (`Chars`' `category` in a range) for `is_print` (Lu to Zs), `is_letter` (Lu to Lo), `is_numeric` (Nd to No) and `is_punct` (Pc to Po); and words compared as Julia compares `Char`s for `is_digit`, `is_xdigit`, `is_cntrl` (to `'\x1f'`, and `'\x7f'` to `'\u9f'`) and `is_ascii` (`bswap(u) < 0x80`). A malformed character is in no class; an overlong one is read as Julia reads it (an overlong NUL is `iscntrl`, its word between `'\x7f'` and `'\u9f'`). The code is `src/classes.rt`. `Builtins`' `class_op`, `char_class` and `class_call` run them as the builtins `isspace`, `isprint`, `isletter`, `isnumeric`, `ispunct`, `isdigit`, `isxdigit`, `iscntrl` and `isascii` of one `Char`; of anything else they are refused (`isascii` of a string is not here yet). And `textwidth(c::Char)` (`width`, #1757 layer 2): ASCII's fast path (`bswap(u) < 0x7f`: a control 0, the rest 1), 1 for a malformed or an overlong character (`overlong`, Julia's `is_overlong_enc`), else `unicode`'s width of the code point; `Builtins`' `textwidth_call` runs it on a `Char`, and on a `String` or a `SubString` as lexer's `text_width`, the sum over its characters. |
| [`Parse.antt`](specs/Parse.antt) | `parse(T, s)` and `tryparse(T, s)` of the fixed-width integer types, `Bool`, `Float64` (#2612) and `BigInt` (#1450): `int_width` (a type handle's width and signedness, `Bool` as 1), `word_of` (a sign and magnitude as a two's complement word), `int_message` (rc1's message for each of numtext's `IntError`s, with `repr(s)`, and `char_repr` for the bad digit), `int_failure` (`OverflowError` or `ArgumentError`), `failed`, `bool_answer`, `int_answer`, `parse_of`; `is_float64`, `float_message` (rc1's `_parse_failure`), `float_answer` and `float_of` over numtext's `read_f64`; `within`, `digit_of`, `digit_value`, `char_failure`, `char_parse` (rc1's `parse(T, c::AbstractChar)`), `no_text_method`, `no_method`, `other_arg` and `int_arg`; `is_bigint`, `int_of`, `big_answer`, `big_text`, `big_char` and `big_arg` over numtext's `read_big`; `typed_parse` and `parse_call`. |
| [`IntIntrinsics.antt`](specs/IntIntrinsics.antt) | `Core.Intrinsics`' integer functions (#2733), by their index `k` in the block from `add_int` (0): `same_int` (0 to 9) and `cmp_int` (10 to 15) of `base`'s `Intrinsics.antt` on two words of one type, `neg_int` (16) and `not_int` (17); `shift_words` (18 to 20); `checked_pair` (21 to 26: the word and `overflows`) and `checked_div_error` (27 to 30); `word_value` (a word as an integer value, a `Bool` for width 1), `two_words` (the mismatch error, then the refusals: `bool_refused`, `div_refused`), `two_ints`, `one` and `call`. The conversions (layer 3): `target`, `cbits` (C's bits, a `Bool` 8), `cast_words` (`cast_differs`, `cast_fits`, `cast_word`), `itofp_words`, `bits_of` and `bitcast_bits`, `convert` and `convert_args` (36 to 39, and the float block's `sitofp` and `bitcast`); `fpiseq` (40); `two`. |
| [`Process.antt`](specs/Process.antt) | The process model (#367): `Stream`, `Event`, `BindingKind`, `Global` (#2875: `PartKind`, `Partition`, `split`, `join`, `global_of`, `rebind`, `kind_of`, `kind_in`, `kind_at`; `find_at`, a read at a version, #2877), `Process`, `start`, `find`, `held`, `assignable`, `assign`, `emit`, `printed`; `Defs` (#654: the type store, the declarations, the method table, the world counter; in code also dispatch's leaf cache, #352, which the model leaves out and the invariant `fresh` keeps holding for the other three), `start_defs` (its store `seeded`, so that a type's name is its handle, #655, then `Core.IntrinsicFunction`'s node at `INTRINSIC_TYPE`, #1650, and `Union{}`'s at `BOTTOM_TYPE`, #2044; its open store `start_g`: `Union{}`, `Any` and `Tuple` as closed nodes, then `NamedTuple`'s wrapper at `NAMED_HEAD`, built as `declare_name` builds a declared one, #2044), `define_const`, `set_defs`; the program's method `bodies` (#656), `with_bodies`; Main's naming state (`naming`, a `Gen`: lowering's counter and reserved bindings, #1578), `gen0`, `set_naming`. The `heap` of `Cell`s (#740: a mutable instance's declaration, name and fields), empty at the start; `alloc` adds one, which a mutable struct's `new` does (`EvalIr`'s `new_cell`, `Define`'s `new_ref`), giving a `Ref` to it. `print` and `println` of a value holding a `Ref` read its fields from the heap first (`Reflect`'s `heap_args`: `materialize` makes each ref an immutable instance of the same declaration, name and fields, which `print_value` prints as Julia prints a mutable one; a cycle, or running out of `print_fuel`, isn't supported). `Builtins`' `print_refusing` (over `has_ref`) keeps a ref from reaching `print_value` at all; `printed_raw` is the text, `printed` the guard on it. Bindings (#921): `hear_all` (what an observer keeps after hearing a list of events: std's `foldl`, Writer's `tell` into any state, of which the trace is the free one), `hear_all-++` (`foldl-append`), `foldl-snoc` (shared with the cli's collecting binding), `hear_all-append` (the collecting observer appends), and `quiet_p` (a process without its events). |
| [`Store.antt`](specs/Store.antt) | The binding store (#2868; ADR 0010 case 0001's layer 2): the record `Store` (`globals`, `base_globals`, `modules`, `defs`, `version`, `seals`, `bodies`, `heap`, `naming`, `space`: what a run has defined), declared in `Process.antt` beside `Process`, which holds it with the trace and the current module (#2872); `store_of` and `put_store`, the projection and the record update; each field's reader (`globals_of p`) and updater (`with_globals g p`) over a `Process`; and the version (#2873), world age: `Version`, its reader `newest`, and `append`, the only thing that advances it; `VersionRange`, dispatch's `Range` (#2874), and `holds`. |
| [`Define.antt`](specs/Define.antt) | Defining functions (#654): `type_handles` (the argument types, read as values: each a type, #655), `sig_of` (`Tuple{typeof(f), T…}` of their handles), `declare_defs`, `define_defs`, `with_store`, `binding_case`, `fn_decl`; a supertype Julia refuses, by rc1's words (`super_error`, `super_word`, `a_word`, `decl_word`, `g_word`, `peel`, `body_word`, `all_word`, `body_shown`, #3249). |
| [`Ambiguity.antt`](specs/Ambiguity.antt) | An ambiguous call's report (#642), as Julia 1.14's `showerror_ambiguous` prints it: the candidates (`unbeaten`: the applicable entries no other applicable one beats, the latest defined first), each its signature with its parameters' names (`param_names`, `params_text`; an `Any` left unwritten) and its definition's site; and, when the intersection of their signatures (`meet_all`, types' `intersect`) is a tuple more specific than each, "Possible fix, define" and the call (`fix_tail`), else Julia's advice. `ambiguity` gives them, with the store the intersection was interned into. |
| [`ModuleFree.antt`](specs/ModuleFree.antt) | No value here is a module (#4386): `holders`, `process_free`, `clean`, `top_clean`, which lets a statement at top level also declare another name (`declares`), and `tidy`, the bodies with each one that isn't clean shut |
| [`Shut.antt`](specs/Shut.antt) | A program with some of its bodies shut (#4386): `shut_but keep`, each other body's statements `unreachable`, and `unsupported_end`, how a run that enters one ends |
| [`Reads.antt`](specs/Reads.antt) | The operands whose values a statement reads (`operands`, #4386) |
| [`Seen.antt`](specs/Seen.antt) | What Main sees by name (#2844): the pairs (`user_named`, `pair_of`, `const_pair`, `held_pair`, `own_pairs`, `one_offer`, `implicit_pair`, `export_pairs`, `used_pairs`, `main_pairs`), a text rewritten name by name (`word_byte`, `subst`, `step`, `rewrite`, a `foldl`), a value (`seen`/`seens`), and an uncaught exception (`seen_cands`, `seen_exc`, `report_view`). `Reflect.print_view` applies them to a print's arguments, and is the arguments themselves when Main sees nothing by name, so the tree evaluator's call is unchanged. |
| [`NamedTuples.antt`](specs/NamedTuples.antt) | NamedTuple values (#2044): `is_named`, `label_of`, `type_label`, `has_named`/`any_named`/`named_in` (a NamedTuple anywhere in values), `find_field`, `fields_of`, `fields_in`, Base's methods on one (`bounds_at`, `field_k`, `field_x`, `index_by`, `indexed_k`, `iterate_k`, `iterate_by`, `indexed_by`, `first_of`, `named_op`), the guard (`keeps`, `passes`, `named_held`, `named_call`), `==` (`named_of`, `inner`, `named_eq`, `not_outcome`, `equality`, `compared`), `syms`, printing (`named_t`, `sym_shown`, `pairs_text`, `named_text`, `shown_as`, `view`/`views`/`views_l`, `printing`, `shown_call`), `==` of types (`has_type`, `type_in`, `align`, `aligned`, #4069), the call every evaluator makes of a builtin (`plain_call`, and with `==`'s arguments aligned `call_full` and `printed`, on the store and the declarations, shut so that a proof about a call on unknown values meets one unknown, as it met `Builtins.call_full`), and the type a constructor call names (`named_at`, `named_type`). |
| [`Reflect.antt`](specs/Reflect.antt) | `call_process` (a process operation on `Defs`: outcome and definitions after) and `run_builtin` (the one function every evaluator runs a builtin by, so that lowering's refinement theorem and Front split on it once, #740). And `Core.apply_type` on `Defs` (`apply_type_d`: `Type{T}`, `Union{…}`, `Tuple{…}`; `made`, `shown_type`), which `EvalIr.antt`'s `apply_type_m` runs on the process's definitions, and a curly value will (#740, layer 4). `print`'s arguments as Julia's `print(io, f::Function)` takes them (`heap_args`, `print_args`, #1578): from the heap, then each by `fn_view`, a closure's instance as a function named by its type name's `singletonname` (`demangle`, Julia's `jl_demangle_typename`: `#1#2` is `#1`, `#outer##0#outer##1` is `#outer##0`, `#sq#sq##0` is `sq`; `hash_in`, `hash_from`, `demangle_end`, `demangle_len`, `canonical`, `is_digit`), with `fn_views` and `after`. |
| [`Construct.antt`](specs/Construct.antt) | A type called as a constructor where no method body runs (#2435): `lacks_node`, `lacks_ctors`, `tuple_node`, `num_ctor`, `call_type`, `dispatch_type` (`call_type`, or none for a call whose callee is an open type, or that has an open type argument while the table holds a method over open types, which could tell it from its kind: `open_call`, #2585) and `is_typ` (moved from `EvalIr.antt`, which passes them on), and `bare_ctor`, a type called in a run with no method bodies: `s_apply`'s `NoMethod` arm with no bodies for the candidates, in the newest world (`convert(T, x)` for a type under `Number` or a tuple type, rc1's `MethodError`, or unsupported). `eval_ir` (`bare_m`), the tree evaluator (`value_call`) and lowering's `reval` (`bare_m`, by `Calls.chosen`) all call it; the code is `eval_ir::bare_ctor`. |
| [`Keywords.antt`](specs/Keywords.antt) | A keyword call of a builtin (#2046): `kw_call` (`string`'s keyword method by `string_kw`: `one_int`, `base_pad` over the NamedTuple's names, `string_with` and `written` over numtext's `write_int`; else its `kw_error`), which `EvalIr`'s `kw_m` and lowering's `reval` share. |
| [`Code.antt`](specs/Code.antt) | The code a run holds, `Code`, and an accessor for each of its fields: `statements`, `slotnames`, `nargs`, `isva` and `site`. Every read goes through them (#2412). |
| [`EvalIr.antt`](specs/EvalIr.antt) | `eval_ir` (#336): `Frame`, `Machine`, `entry`, `read` (a slot, an `SSAValue`, a global of Main with Base's names behind it, a global of Core with a value here (`core_value`, read by `core_name`: a type Core names, #655, a type only its path names, #1650, or an intrinsic's value, #1607), a literal), `callee_m`, `invoke`, `is_apply_type`, `apply_type_m`, `is_kwcall`, `kwcall_m` (its call `kw_m`, `Keywords.kw_call`), `is_apply_iterate`, `splat_v`, `splats` (a splatted call, #2084), `Control`, `decide`, `store`, `step`, `Result`, `run_from`, `eval_ir`, `ending` and `run_ir`, written with `Monad.antt`'s `MS`. Calls into code (#654): `call_type`, `apply` (`s_apply`'s dispatch, then `run_called`: the body found by `body_at`, run), `run_control` (a push run so: one step, two drivers, #921), `define_typed` (a `define_method` with no name: the first operand's value the callee's type, a closure's, #1578, or `Type{P}`, a method of the type `P`, #1700: `typed_callee`), `define_wtyped` (the same with static parameters, #2915), `call_entry`, `returned_from`, `runner` (a body run one level down; opaque to the tactic), the evaluator `…_with` a runner and the bodies, `out_of_calls` and `run_program`. The machine (#921, [the design](../../../docs/design/machine.md)), which runs calls with the callers as data: `Called`, `entry_frame`, `s_apply` (dispatch, then the body's entry, not run), `s_user_call`, `s_value_call` and `s_splat_m`, `s_call_with`, `s_rhs_with`, `Dest`, `deliver`, `SControl`, `s_step` (one statement, frame-local), `Suspended`, `State` (each activation with its own fuel), `move` (a step, a push or a pop), `cost`, `waiting` and `weight` (the measure every move that goes on lowers), `s_go`, `s_run` (the run to its end, its limits the recursion's: `depth` callers, each activation's fuel), `heard`, `s_listen` (up to `n` moves, to the first event, #921) and `quiet` (the state with its events taken out), `trace_m` and `quiet_m` (a machine's events, and the machine without them), `TraceEntry`, `caller_entry` and `backtrace` (a state's waiting calls, #2899), and the machine's roots `s_eval_ir`, `s_eval_ir_in` and `s_run_program`. |
| [`Terminates.antt`](specs/Terminates.antt) | When a body terminates (#3931): `at_limit` (a run that ended at one of the two limits, fuel and call depth), `run_body`, and `Terminates fa bs P b`: from every start in `P` there are a depth and a fuel at which `b` ends, and not at a limit. At larger limits it is the same run (`larger`), and the run has one answer (`Answer`, `answer`, `answer-one`). |
| [`Versions.antt`](specs/Versions.antt) | The machine's run with versions of bodies (#4418): before each turn a check (`Check`, `State → Option State`) may go on from another state, in changed code. `frame_code` finds a frame's code in the program's bodies, then in the versions; a call finds the program's bodies alone. `versions_run` and `sized_run` are the run as `versions::s_run_versions` makes it; `Blind` is what its check owes and `Falls` what its measure owes. |
| [`Applied.antt`](specs/Applied.antt) | `Core.apply_type` where it makes no instance (#2907): `param_there`, the instance and its type read from the definitions, or none. |
| [`Stretch.antt`](specs/Stretch.antt) | What a stretch of turns ahead remembers (#2907): a global's value, and a call's body with the keys of its callee and arguments: a value's declaration, or a type itself. |
| [`Monad.antt`](specs/Monad.antt) | The evaluator's effects as a monad (#347): `MS S A`, a step over a state `S` that gives an `A` or stops with an exception, keeping the state either way (`ExceptT Exception (State S)`)`). Since #838 it is facts' `State` (`St S Exception`; `Step`'s constructors `done` and `stop`): `pure`, `bind`, `throw` and `traverse` are aliases of `ret`, `bind`, `throw` and `each` that eval_ir's spec and the Rattle code's models use. Base's `Outcome` is `Step Exception Value` (#864), so the tree evaluator's steps are the same monad, and a builtin's outcome is a step as it is; the laws are facts' (`step-cases`, `right-id`, `assoc`, `mapM-snoc`). |
| [`Marks.antt`](specs/Marks.antt) | Whether a body's mark (`xir`'s `Mark`, #3912) holds at a world (`holds_at`): every reading of its proof finds there what it found (`reads_alike`). A method lookup is dispatched again (`found`: dispatch's answer as the entries it found, `found_of`; none for a give-up, or a store that isn't addressable and well formed; a reading's is `found_concrete`, none for a call type that isn't concrete, too); a global is read again (`reach`, #3952: how the name is found, as `Modules.main_from` and `module_from` find it, and the first world of the partition reached; none for a read it doesn't follow). A global's function is read again (`function_of`: the read, `EvalIr.read_in`, finds a function of the same declaration; `function_of-ok` says what one that holds found, #3914). A call may use a mark (`usable`) that holds at its world when its type is a subtype of the mark's `entry` (`admits`). The readings as a proof makes them (`lookup_reading`, `global_reading`, `function_reading`) hold at their own world (`reads-lookup_reading`, `reads-global_reading`, `reads-function_reading`). `src/marks.rt` computes each, equal to its spec. What each effect a mark names says of a run is E2's (#3911). |
| [`Lib.antt`](specs/Lib.antt) | The crate's spec modules. |

## Exported lemmas (`lemmas/Walk.antt`, #336)

For lowering's proofs, which run one segment of lowered code at a time: `Rattle.eval.specs.Lemmas.Walk`.

| Name | Says |
|---|---|
| `walk ci k i m` | `k` statements from statement `i`, each going where it sends control, or to the catch block of what it throws (RFC 02): `at j m'`, or `ended r m'`. |
| `run_from-walk` | A run with `k + f` fuel is `walk` for `k` statements, then the rest with `f` (`resume`). |
| `walk-append` | Walks compose: `j + k` statements are `j`, then `k` (`then_walk`). |
| `run_from-mono` | A run with no method bodies that ended (its result isn't `out_of_fuel`) ends the same, in the same machine, with more fuel (#346). |
| `eval_ir-mono` | So `eval_ir g` is `eval_ir f`, result and process, for any `g ≥ f`, wherever `eval_ir f` didn't run out. |

## Exported lemmas (`lemmas/Counted.antt`, `Turns.antt`, `Returning.antt`, #4578)

From a run that ends to the machine's turns: `Rattle.eval.specs.Lemmas.Counted`, `.Turns` and `.Returning`.

| Name | Says |
|---|---|
| `count`, `Asks`, `counted-turn` | Bindings whose state counts the questions; a turn that serves a question adds one to the count or ends the run. |
| `walk-silent` | If a walk of the machine ends with the count that it started with, all its turns were silent. |
| `turns fa bs d c f i t` | How many turns the machine makes for a run of the body `c`, its calls included. |
| `counted-sim`, `in-above` | The machine's walk of that many turns ends where the run does, above any callers. |
| `run-returns` | A call's run that returns, with the caller waiting: `turns` silent turns lead exactly to the caller's next place. |

## Exported lemmas (`lemmas/Effects.antt`, `specs/Effects.antt`, #3911)

E2's effects, each a condition on how a call ends from how it started (`Post`, the after-condition of Lift's
`lift`), that a set of bodies meets through a binding at every depth and fuel (`Has`):
`Rattle.eval.specs.Effects` and `Rattle.eval.specs.Lemmas.Effects`. xir's `Effect` names them (#3912).

| Name | Says |
|---|---|
| `Post`, `Has` | An after-condition; a body set has it when every call from `P` ends in it. |
| `NoThrow`, `throws_catchable` | `nothrow`: no catchable throw (a limit, a refusal, no fuel are allowed). |
| `nothrow-overflow`, `nothrow-fuel`, `nothrow-unsupported` | The limits' ends throw nothing catchable. |
| `lift-nothrow` | **`nothrow` through calls**: from each statement's step alone, given calls that throw nothing catchable. |
| `KeptBy`, `lift-kept` | A measure of the machine as at the start; through calls, from facts at the places that keep it and each step. |
| `HeapKept`, `HandlersKept` | `heap_kept` (the heap's length) and `handlers_kept` (the open handlers): `KeptBy` cases. |
| `LogGrew`, `Logged` | Through the recording binding (`Interaction.recorded`): the log at a call's end is the start's and exchanges of a kind `X`. |
| `Quiet`, `NoForeign`, `AsksNew` | `quiet` (no event told; asks free), no foreign request, no ask but for a new cell: `Logged` of `Untold`, `NoCall`, `NewOnly`. |
| `loggrew-closed`, `loggrew-mono`, `loggrew-same`, `lift-logged` | `LogGrew X` is a preorder, widens with `X`, holds of an unchanged log; through calls as `lift-kept`. |
| `told_m-recorded`, `told_m-silent` | A step's telling adds told events alone (`Unasked`), and none when the step wrote none (any binding). |
| `ask_of`, `answered-logged`, `run_control-logged`, `step_with-logged` | A question adds its one ask (`ask_of`); a step adds its telling's, then its callee's or its ask (`AsksIn X`). |
| `has-logged-at`, `EntersIn`, `calls-enters`, `has-logged`, `has-quiet`, `has-noforeign`, `has-asksnew`, `CallsIn`, `RunsLogged`, `after-with` | **A body set says only `X`**: the bodies `B`, when each of their steps' telling and asks do and each body a step enters is in `B` (`EntersIn`; for bodies every call stays in, `CallsIn`); the three effects from each step's events or asks alone. |
| `InRegime`, `Within`, `Under` | A binding's replies in a regime; one regime within another; **an effect under a regime** (every binding in it). |
| `RegimeBasis`, `may_drop` | A binding's regime is `regime_proved` (with its proof) or `regime_trusted` (an embedder's statement at the environment level, never the user API); a check may be dropped only under a proved one. |
| `within-refl`, `within-trans`, `within-lawful`, `in-within` | `Within` is a preorder, with the default regime on top. |
| `under-within`, `under-lawful`, `under-any`, `under-proved`, `may_drop-proved` | An effect holds under any regime within its own; a basis gives the effect only when proved. |
| `SilentIn`, `AlikeOn`, `told_m-env`, `run_called-env`, `run_control-env`, `step_with-env`, `on-env`, `run_from_with-env` | A step that writes no event runs alike through any two environment bindings beside one foreign binding; so does a body of a set whose calls stay in it. |
| `quiet-env-free`, `quiet-every-env` | **A quiet run doesn't hear the environment binding**: bodies whose steps write no event run alike under any environment binding, so what holds under one holds under every regime. |
| `WorldStable`, `lift-world` | `world_stable`: no `latestworld`, the frame's version as at the start (`KeptBy frame_at`); through calls by `lift-kept`. |
| `Anchored`, `anchored-none`, `Steady`, `steady-closed`, `steady-of`, `steady-s_step` | Every open handler's world is the frame's version (`Anchored`; so with none open). `Steady`: the version kept and the handlers anchored if they were, a preorder; a `frame_only` statement's step is steady (`enter` opens a handler at the running world). |
| `told_m-steady`, `returned_from-steady`, `run_called-steady`, `answered-steady`, `run_control-steady`, `step_with-steady`, `LocalIn` | A step's telling, a callee's run (the caller's frame given back) and an answer delivered in the frame (`LocalIn`) are steady. |
| `catch-steady`, `caught-steady`, `WorldAt`, `has-world` | **`world_stable` from each step**: a catch from anchored handlers goes back to the frame's version; so bodies whose statements are `frame_only`, their controls' destinations in the frame, keep the version from an anchored start. Nothing is asked of the bodies called. |
| `AllocOnly`, `HeapGrew`, `definitions`, `defined`, `FreeFrom`, `EffectFree` (specs) | **`effect_free`**: no event told and no ask but for new cells, the heap only grown (no cell there at the start written), nothing defined (`defined`: the store but the heap and the type store, and the current module) but the types a call interns (the maintainer's choice on #3914), the type store only grown (`types_of`, `TypesGrew`: the old store a prefix of the new, #4389), so a pass that drops such a call renames types at most (#4297). |
| `alloconly-untold`, `alloconly-newonly`, `effectfree-quiet`, `effectfree-asksnew` | `effect_free` is `quiet` and `AsksNew`. |
| `heapgrew-closed`, `freefrom-closed`, `closed-then`, `lift-rel`, `lift-effectfree` | `HeapGrew` and `FreeFrom` are preorders; `lift-rel` lifts any preorder on states through calls (`lift-kept`, `lift-logged`, `lift-footprint` have its shape). |
| `MachFree`, `told_m-free`, `run_control-free`, `answered-free`, `catch-process`, `step_with-free`, `RunsFree`, `has-effectfree-at`, `has-effectfree` | **`effect_free` from each step**: the bodies `B`, which every call stays in, when each step writes no event, on the machine only grows the heap and defines nothing (`MachFree`), and asks for nothing but a new cell delivered in the frame. A catch moves the frame alone (`catch-process`). |
| `told_m-free-at`, `RunsFreeAt`, `EntersAt`, `run_control-free-at`, `step_with-free-at` | The same, step by step, with each callee's start known (#3914, E4 layer 3b): a step `MachFree` on the quiet machine it starts from (a call's callee is read there), and each body a control enters starting, in its first frame, in `B`. |
| `Gives`, `Yields`, `yields-bind`, `yields-plain`, `local-s_step`, `told_m-gives`, `has-world-frame` | An action's values in `X`, through a sequence; a `frame_only` statement's controls go to the frame (`LocalIn`), so **`world_stable` from `frame_only` alone**. |
| `Somes`, `every-take`, `every-get` | `Every` of a prefix, and of an element got. |
| `cell_at`, `grant_of`, `Ungrants`, `WroteOnly`, `Footprint`, `wroteonly-closed`, `every-split`, `lift-footprint` | `footprint`: every cell not granted in the call's exchanges is as it was, a preorder; through calls as `lift-logged`. |

## Exported lemmas (`lemmas/Calling.antt`, #3914)

A call through a global that holds a function no builtin runs (E4 layer 3b): the step changes only the type store, which only grows (#4389), and enters at the caller's world, in a frame with no handler open.

| Lemma | What it says |
|---|---|
| `untyped`, `TypesOnly`, `typesonly-refl`, `typesonly-eq`, `typesonly-store`, `typesonly-trans`, `typesonly-world` | The machine with its type store emptied; from `m` to `n` only the type store changed, and only grew (`TypesGrew`), as putting a grown store in place does; it keeps the frame's world. |
| `prefixb`, `prefixb-prefix`, `prefix-prefixb`, `dispatch_type-prefix`, `statics_at-prefix`, `meet_all-prefix`, `ambiguity-prefix`, `apply_a`, `apply-grew` | What `s_apply` interns on a function's call keeps every handle (#4389): the call type, its entry's static parameters (types' `Lemmas/Growing`, dispatch's `static_slots-prefix`), an ambiguity's intersection. `prefixb` decides `Prefix`, so `grind` carries it through `s_apply`'s cases. |
| `CalledAt`, `CallEnd`, `callend-of`, `callend-shift`, `callend-cond`, `callend-bind` | A call's result from `m`: `TypesOnly`, nothing asked, a body entered at `m`'s world; built from its forms, through a branch, after reads. |
| `apply-fn`, `probe-types`, `s_fn-fn`, `user-call-fn`, `call-fn` | Dispatch's call of a function (`s_apply`, `s_fn`), and a call of Main's global that reads one whose declaration no builtin has (`op_decl` false), end so. |
| `bound_reading`, `bound_readings`, `reads-defined`, `reads-typesonly` | Readings of bindings alone (no lookup) find the same in processes with the same `defined`, so a call that only interns types, grows the heap or tells keeps a mark's readings. |

## Exported lemmas (`lemmas/Dispatching.antt`, #3914)

A call that dispatch runs one method for (E4 layer 4, option A of the note on #3914): a mark's `calls_entry` reading (`Marks`' `calls_one`) that holds pins a call of a Main global on literal arguments. The call's type is interned already, dispatch at the frame's world runs the entry, and the entry has a Stage A signature (no static parameters). So the call enters a body in its first frame or stops with a refusal, and leaves the machine as it was. It never ends in a `MethodError`.

| Lemma | What it says |
|---|---|
| `OneFacts`, `calls-facts`, `calls-type`, `calls-store`, `stage-statics`, `runs_entry-runs` | What a `calls_one` that holds says, in `s_apply`'s terms: the call's type `ct` with the store as it was, the store's guards, `Runs j`, and static parameters that intern nothing. |
| `EntryAt`, `OneEnd`, `oneend-of` | A pinned call's result: a body entered (`body_at` gives it; it takes the values, `args_for`; its first frame, at the caller's world, no handler open), or a stop no handler catches; the machine as it was either way. |
| `one-apply`, `one-probe`, `one-fn` | `s_apply`, `probe` and `s_fn` of a pinned call. |
| `literals`, `traverse-literals`, `entry_of-fn`, `one-call` | A call statement whose arguments are all literals: `one-call` gives the function the global holds and the pinned call's `OneEnd`. |

## Exported lemmas (`lemmas/FieldTypes.antt`, #1237)

What `new` makes has fields of the types that its struct declares, as far as a declaration without subtypes says it
(`Define.field_ok`): a field declared `Int64` holds an `Int64` or is unset.

| Name | Says |
|---|---|
| `Typed`, `Made` | The fields `fs` of declaration `k` are each of its declared type; an instance with such fields. |
| `new_of-typed`, `new_ref-typed` | An instance that `new` makes is `Made`; a mutable struct's cell has `Typed` fields. |

## Exported lemmas (`lemmas/ValidSlot.antt`, #4391)

From "dispatch chose `f(x::Int64)`" to "slot `x` holds an `Int64`", for a method with a closed signature that isn't a
vararg one.

| Name | Says |
|---|---|
| `entered-int` | **A call that enters a method whose parameter `i` is declared `Int64` has an `int` in that slot.** Premises: the callee and the arguments are valid (`Valid`'s `fits_l`), and `CallOk`, `IntColumn`. |
| `CallOk`, `IntColumn` | The call's store is well formed and has the types among the arguments, and nothing is below `Int64`; the chosen entry's signature has `Int64` at place `i`. |
| `entered-valid` (`ValidEnter`) | **The same from any valid machine** (`ValidM`, which every step of a program keeps), with no premise on the store or the table: `IntColumn` alone, for the entry that dispatch chose. |
| `leaf-own` (`ValidEnter`) | Nothing is below a primitive builtin type in a table that has the rows (`Rows`), so along every run. |
| `chosen-int`, `frame-int` | Its two halves: from dispatch's answer to the argument, and from there to the frame. |
| `int-form`, `bool-form` | A valid value of declaration `Int64` is an `int`, one of `Bool` a `bool`. |
| `start-leaf` | Nothing is below `Int64` in the table every process starts with. |

## Exported lemmas (`lemmas/IntColumns.antt`, #4391)

The same for all that a process may call, as a check of its table that calls keep.

| Name | Says |
|---|---|
| `ints_declared A bs p` | The check: each method in `p`'s table whose body is `b` declares `Int64` at each place of `A b`, and isn't a vararg one. A body with two methods passes only if both declare it. |
| `declared-kept` | A step that adds types and defines nothing else keeps it. |
| `call-ints` | **A call of a function that isn't a builtin's, from a valid machine whose methods pass, gives an `int` in each such slot** of the body that it enters (`Ints`). |

## Exported lemmas (`lemmas/Lift.antt`, #3907)

What eval's closure lemmas share (E1 of #3687): `Rattle.eval.specs.Lemmas.Lift`. The lift is napes's (#3687), with a before and an after for each body.

| Name | Says |
|---|---|
| `Closed R`, `closed-step`, `closed-bind`, `closed-each`, `closed-cond` | `R` is a preorder on states (facts' `Pre`), so facts' `Keeps R` holds of a sequence when it holds of its parts; a branch has any property both its arms have. `Plain`'s `Same`, `HeapRun`'s `Keeps`, `FrameRun`'s `Stable` and `CounterRun`'s `Holds` are its instances, and `Trace`'s `blind-cond` is `closed-cond`. |
| `Kept N`, `kept-closed`; `Implies J`, `implies-closed` | A measure of the state unchanged, of any type; a fact of the state kept. |
| `After I E i x`, `after-everywhere` | Where a step leaves the run: a place with its fact, or an end in `E`; a fact kept everywhere. |
| `run-ok` | One body, by facts at its places, at every fuel. |
| `lift`, `Meets` | `P b` before body `b`, `Q b s` after it at every end (a value, a throw, no fuel), `I b s` at its places: if each statement keeps to them, given calls that do, and `Q` allows the ends at the limits, every call that starts in `P` ends in `Q`, at every depth and fuel, through any binding. `CounterRun`'s `track-runner` is its case with `Tracks` everywhere. Not from it: `terminates`, and `Trace`'s `Blind`, which relates two runs. |

## Exported lemmas (`lemmas/Plain.antt`, #1637)

Code walked from no open handler (RFC 02, after napes's): `Rattle.eval.specs.Lemmas.Plain`. Lowering's
simulation was by `plain_walk`; since #3710 it is by `Catching.antt`'s `around`.

| Name | Says |
|---|---|
| `plain_walk ci k i m` | `walk`, a throw ending it, as before `try` ran, and an `enter` stopping it out of fuel (which no proof claims of a walk). `plain_walk-append`, `then_plain`: they compose. |
| `plain-ends`, `run_from-plain` | From no open handler, a plain walk that ends with an outcome is a walk, and a run, that ends so. |
| `Same k`, `same-bind`, `same-each`, `same-cond`, `same-s_step` | `k` leaves the handlers as they were; built from parts, as `Trace.antt`'s `Blind`; every statement but `enter` and `leave` does (a new statement needs one line in `same-s_step`). |
| `step-shut` | From no open handler, a step that is no `enter` leaves none open. |

## Exported lemmas (`lemmas/Replies.antt`, `lemmas/Catching.antt`, `lemmas/Listing.antt`, #3710, #3844)

Code run under any binding (`fa : Answers S`, #3852): what it answers to the writes, and to the asks of the foreign
binding, each from its state `S`. A `Heard S` is a machine beside that state. Two streams of replies are one such
binding (`Eval.streams`): `Binding.stream` to the writes and `Foreign.feed` to the asks, past whose ends every write is
written and `Refusing` answers.

| Name | Says |
|---|---|
| `heard_step ca ci i st m` | One statement's step, by what the run is given for its calls (`Calls S`, below; `bodiless fa` with no method bodies): a write of its own that the binding fails throws from it (`EvalIr.told_since`: what the trace gained, told), and an ask of its own takes the binding's reply. `step_with-heard`: the recursion's driver through `fa` runs it so. `told_m-since`: the machine's telling is `told_since`. |
| `Foreign.feed-fits`, `feed-pointer`, `feed-keeps`, `feed-blind`, `feed-replay` (`specs/Foreign.antt`) | A stream of replies keeps the laws of a foreign binding. The stream's answer to a version ask doesn't depend on the version asked with; a run's answers, given again as a stream, are given again, whatever versions it asks with. |
| `above ca d ci k i m` | `k` statements, a throw going to the handlers above the lowest `d`. `above-append`: they compose. `above-seen`: a walk one handler deeper, seen from here. |
| `around ca ci k i m` | `above` from the handlers open at `m`, leaving as many. `around-then`: they compose. |
| `run-above` | A walk from no open handler that ends with an outcome is a run that ends so, the binding left in the same state. |
| `run-above-calls` (`lemmas/Flight.antt`, #2813) | The same with method bodies: a run whose fuel has room for the walk's `k` statements and for one call's. Its premises: no exception is in flight where the run starts, and the walk's end isn't `exhausted`, which `not-exhausted` gives for every end that a run's root reports. |
| `run-more` | A run that ended, its result not `out_of_fuel`, ends the same with more fuel. |
| `run-listed` (`lemmas/Listing.antt`) | A root's run under any lawful bindings is its run under the lists of the replies that they gave, whatever replies follow in them. |

## Exported lemmas (`lemmas/Machine.antt`, #921)

About the machine that keeps callers as data ([the design](../../../docs/design/machine.md)):
`Rattle.eval.specs.Lemmas.Machine`.

| Name | Says |
|---|---|
| `s_step-none` | With no method bodies, the machine's step is `step`. |
| `s_run-flat`, `s_eval_ir-flat`, `s_eval_ir_under-flat` | With no bodies and no callers, `s_run` is `run_from` at any room, and `s_eval_ir` is `eval_ir` (`s_eval_ir_under d` is `eval_ir_under d` through any binding, at any depth `d`). Lowering's theorem is stated over `s_eval_ir` and proved through these. |
| `move-weight`, `serve-weight`, `turn-weight`, `s_run_with-going`, `s_run_with-stopped` | Every turn that goes on (a move, or the serving of a request record) makes the state's `weight` smaller, so `s_run_with` is the run to its end one turn at a time, through any binding: what the code's loop rests on. `s_go-stable`, `s_go-weight`: past the weight, more turns change nothing. |
| `move-above`, `s_walk-above` | A move, or a walk still running, with callers `k` below its own (`above`) is the same with `length k` more room; a return from the bottom returns into `k`, and a throw that leaves it goes to `k`'s callers (`lifted`). What a proof about calls needs. |
| `raise-done`, `raise-stop`, `raise-above`, `unwind-above`, `raise-pop`, `raise-weight` | A throw (`raise`, RFC 02): caught by the running activation, or passed down its callers (`unwind`), each asked by `catch_in`; the same above any stack; popping one caller that doesn't catch is what the code's loop does (`raised`); and the measure falls. |
| `s_listen-going`, `s_listen-stopped`, `s_listen-weight` | A run paused by `s_listen` (#921) has left the run from where it paused, or has ended as the run ends; and a pause after at least one move has a smaller `weight`, so a host that pauses at every event can't stand still. |

## Exported lemmas (`lemmas/Laws.antt`, #1637)

The laws of catching (RFC 02): what `catch_in`, which both evaluators share, does. Their agreement can't say
it, since a bug in it would be in both. `Rattle.eval.specs.Lemmas.Laws`.

| Name | Says |
|---|---|
| `uncatchable-kinds` | What no handler takes is decided by the exception's kind alone: a refusal (`Unsupported`), running out of fuel (`Exhausted`) or the call-depth limit (`StackOverflowError`, #2240). |
| `catch-limit`, `refused-never`, `unbound-never`, `unsupported-never`, `fuel-never`, `overflow-never` | Such an exception leaves the activation, the machine as it was, whatever handlers are open. |
| `catch-catches`, `catch-none` | Anything else is caught by the innermost open handler; with none open, nothing is caught. |
| `catch-stale` | A catch whose world's globals Verne doesn't hold (`stale`, #3140: its `try` may have rebound a name, or the current module gained a binding) is refused (R1565), the machine as it was. |
| `catch-is`, `catch-parts`, `catch-closes`, `catch-handles` | All that a catch does: the innermost handler, closed (so no handler takes a second throw), its world back, the exception the newest being handled, the rest as it was. |
| `catch-leaves` | What isn't caught is the exception itself or a stale catch's refusal, and leaves the machine as it was. |

## Exported lemmas (`lemmas/Agree.antt`, #921)

The two evaluators agree: `Rattle.eval.specs.Lemmas.Agree`.

| Name | Says |
|---|---|
| `s_eval_ir_in_under-agrees`, `s_eval_ir_in_with-agrees` | At any call depth `d` (a host's `Semantics`, #2415), through any binding's model `fa` and from any state `s` it starts in, the machine's root is the recursion's, exactly: `s_eval_ir_in_under d fa ≡ eval_ir_in_under d fa` (result, process and the binding's state after); `s_eval_ir_in_with-agrees` at the `cli` profile's depth; `Interaction.agree-under`: at every depth, under every `Interaction.Binding` (#2479, layer 3c). |
| `s_run_program-agrees`, `s_eval_ir_in-agrees` | The machine's roots are the recursion's, exactly: `s_run_program ≡ run_program`, `s_eval_ir_in ≡ eval_ir_in` (result and process). With `s_eval_ir-flat`, every root; so either evaluator can stand for the other in a proof. |
| `s_eval_ir_in-heard` | So through any binding both hear the same events, in order: whatever a binding keeps of them (`hear_all f h`), the machine's run gives it what the recursion's does (#921). |
| `s_run-agrees` | A run of the machine with room for `depth` agrees with the recursion's at `depth` levels: the result up to `out_of_calls` (a callee out of fuel is `exhausted` in each recursive caller, and out of fuel on the machine), and the process. |
| `sim` | How: code run by the recursion with `k` levels of calls left ends as the machine's run of it with no caller below and room for `k` (`Ends`: some moves that go on, then one that stops), by induction on `k` (`ends-above` lifts a callee's walk over its caller) and on the fuel. |
| `Ends`, `ends-now`, `ends-step`, `walk-ends`, `ends-run`, `ends-above` | Runs to an end, and that one is `s_run`. |
| `occ-ok`, `occ-thrown`, `occ-same`, `deliver-next` | What the recursion's results say: `out_of_calls` keeps an `ok` and makes no other, and a throw is the machine's or its end out of fuel; a delivered value goes on to the next statement or throws. |
| `go_on`, `Reach`, `raise-reach` | A throw does the same on both (RFC 02, after napes's): caught in the activation, both go on at the catch block; else both end with what leaves. |

## Exported lemmas (`lemmas/Limits.antt`, #1454)

Build with `bazel build //crates/verne/eval`. Import `Rattle.eval.specs.Lemmas.Limits`.
Keep the same code, bodies, process, binding model and initial binding state. A failed
write can be caught. The event trace records the attempted write even then.

| Name | Says |
|---|---|
| `machine-until`, `machine-limits` | Give the machine more room for callers and each activation up to `d` more steps. The whole answer stays equal, or the small run ends at a raised limit. Then the larger run reaches its process and binding state, so the small trace is a prefix. Requests may be pending. |
| `recursion-limits`, `eval_ir_in_under-limits` | The same equality or prefix for the recursive evaluator with bodies. Compare the result after `out_of_calls`, the process and the binding state, not the flight. |
| `eval_ir_in-mono`, `run_program-mono` | More fuel at the built-in depth keeps every answer except `out_of_fuel`, including an overflow. |
| `eval_ir_in_under-mono`, `program-mono` | Raise both bounds and exclude both limit results to get equality. `program depth` is `run_program`. |
| `program-prefix`, `run_program-prefix` | Even at a limit, all stdout bytes remain a prefix. Finalization can add an uncaught exception that disappears with more depth. |
| `escapes`, `reply-overflow` | No handler catches a limit or refusal. An overflow can come from a foreign reply, so its tag alone cannot identify a depth check. |

### What a run is given for its calls (`specs/Calls.antt`, #2813)

A walk follows one activation's statements, so it runs a call to its end in one step. `Calls S` is what that takes: the
binding (`answers`), the program's method bodies or none (`bodies`), the room for callers (`levels`) and the fuel of each
call (`fuel`). `callee_run ca` runs a body with them. A run counts fuel in each activation alone, and every call gets what
its caller has left, so a walk of `k` statements whose calls need at most `F` is a run at `k + F` and any more.

`perform ca pick w p s` makes one call, chosen by `pick`, for a caller that is a version and a process and has no frame. That
is how lowering's trees make one. The machine makes one from a frame, and the two are the same call:

| Name (`lemmas/Local.antt`, `lemmas/Perform.antt`) | Says |
|---|---|
| `Local k` | `k` reads and changes the process and the version alone: from a machine with an empty frame it does the same. `local-named`, `local-keyed`, `local-choose`: every choice of a call is so, with method bodies or none. |
| `heard-call` | A statement whose call is chosen so steps as `perform` at the statement's version and process: a value is stored as the statement's, a throw is the statement's. |
| `walked-call` | A walk of that one statement goes on with the value, or ends with the throw. |
| `perform-more` | A call with more fuel gives the same, unless its fuel ended (`runner_more` in `lemmas/Fuel.antt`, for a body's run). |
| `perform-since`, `perform-grown` (`lemmas/AheadRun.antt`) | What a call told and asked is added to what was there; and with more fuel it goes on from where less stopped, whether that ended or ran out (`run-grown`, for a body's run). |
| `perform-ages` (`lemmas/AgedCalls.antt`) | A call keeps world age's invariant, its version no older, at every depth and fuel (`runner-ages`, for a body's run). |
| `perform-same` (`lemmas/SameAnswers.antt`) | Through two bindings that answer alike, a call is the same. |

`Since` (`lemmas/Ahead.antt`) says that one state is reached from another by exchanges with the binding, told or asked. Both
of lowering's tree evaluators use it too.

In code it is `eval_ir::perform_to(pick, at, p, depth, bodies, fuel, obs, env)`: `p` is a process with no event left to tell, the
binding `obs` is told each event as it happens, and `env` answers what the call asks. Its contract is `perform` under the
replies given (`Binding.Relayed`). It leaves `p` with no event, so a caller that keeps its events, as lowering's `reval`
does, gives it a binding that notes what it is told and what the reply was (`binding::Noting`, the spec's `noting`):

| Name | Says |
|---|---|
| `performed-noted` (`lemmas/Noted.antt`) | A call performed through a noting binding notes the events that its process holds, and one reply for each. |
| `performed-runs` (`lemmas/Perform.antt`) | The call from a process with its events set aside, then those put back before the noted ones: `perform` from the process as it was, in any run whose replies begin with those given. |

## Exported lemmas (`lemmas/Fuel.antt`, #1454)

`Rattle.eval.specs.Lemmas.Fuel` compares `run_from_with` from any statement.
`run_more_under` raises both bounds and `run_more` raises fuel alone.
Apply `out_of_calls` to the premise because a callee's fuel failure comes back
as `exhausted`. The equality keeps the raw result and the entire final frame,
even when a call failed. `loaded_more` specializes this to `run_alone`.

## Exported lemmas (`lemmas/Terminates.antt`, `lemmas/AnyBinding.antt`, `lemmas/TerminatesExamples.antt`, #3931)

That a body terminates, and what a pass may take from it: `Rattle.eval.specs.Lemmas.Terminates`. Each lemma speaks of one
binding `fa` and one program's method bodies `bs`, both arbitrary; a start holds the binding's state. `AnyBinding` compares
runs through two bindings.

| Name | Says |
|---|---|
| `lift-terminates`, `ends` | The measure rule. `P`, `Q` and `I` are `Lift`'s; `m` is a number for each start and `v` one for each place. If each call goes to a start in `P` with a smaller `m`, or to a body already known to end (`Covered`), and each step inside a body makes `v` smaller, then every body terminates from `P` and ends in `Q`. An order on pairs is written as one number (`count`'s `v`). |
| `never`, `never-terminates` | The rule that refutes it: places that no step leaves, given calls that end at a limit, so every run ends at one. |
| `callee`, `step-one` | The one body that a step runs, and its start; runners that agree there make the same step. |
| `cut-off`, `cut-after` | A step whose call ended at a limit ends there: no `catch` takes a limit. |
| `computed-ahead` | For a call computed ahead (#3919): if the call's body once ran to an end, then at any other limits the statement does what that answer does, or a limit ends the program there. The run ahead has the same binding, the same state of it, and the call's own frame, process and flight. |
| `any-binding` (`AnyBinding`) | A run that asks its binding nothing and tells it nothing is the same run through every binding, from any state of it: the same ending and machine, and the state left as it was. The evidence is one run, recorded (`Interaction.recorded`), whose log stayed empty. |
| `folded-anywhere` (`AnyBinding`) | `computed-ahead` with that run, for a fold at compile time (#3919): the run ahead may have had another binding. It still starts from the call's own frame, process and flight; for another process the call has to be `:consistent` (#3918). |
| `not-held-up` | For a statement removed (#3917): if its call's body terminates, then from some limits on the statement does what the one answer does; below them it does the same, or a limit ends the program there. |

`TerminatesExamples` has the first programs: `pred-ends` (no call), `down-ends` (`down`, and `ev` and `od`, which call each
other), `count-ends` (a `while` loop), `down-anywhere` (`down(3)` through every binding), and the refutations `r-refuted`
(`r() = r()`) and `spin-refuted` (`while true end`).

## Exported lemmas (`lemmas/Output.antt`, #3370)

For a binding that can fail, use `Rattle.eval.specs.Lemmas.Output`.
`Records fa out` says foreign replies leave `out` alone and events append
the stdout bytes reported written. A failed write contributes its accepted
part. `recording fa` adds this log to any model. `machine-output` and
`eval_ir_in_under-output` give the prefix law for that log, including across
a caught write failure. What the operating system did is outside the model.

## Exported lemmas (`lemmas/Trace.antt`, #921)

A run doesn't depend on its trace: `Rattle.eval.specs.Lemmas.Trace` (re-ported from #1165).

| Name | Says |
|---|---|
| `after t p`, `after_m`, `after_s` | A process, a machine or a state with the events `t` before its own. |
| `Blind g k`, `left_after` | The action `k` doesn't see what `g` changes: from `g s` it gives the same, and leaves `g` of what it leaves. `blind-bind`, `blind-each`, `blind-cond` and `blind-zoom` build it from parts; a new statement needs one line in `blind-s_step`. |
| `move-after`, `s_go-after`, `s_run-after` | The machine is blind to `after t`. |
| `quiet-after`, `s_run-quiet` | A state is its events before its quiet self (`quiet`), so the run from it is the run from the quiet state with those events in front: why a host may take them out at a pause. |
| `blind-took` | Taking a foreign reply (`took`, #3378) reads the definitions and the heap and writes the heap: blind to the trace. |
| `blind-catch`, `blind-caught`, `under-after`, `unwind-after`, `raise-after` | A catch, and a throw's way down the callers, don't see the trace (RFC 02). |
| `BlindRunner`, `blind-run_called`, `blind-run_control`, `blind-step_with`, `blind-run_from_with`, `blind-runner` | The recursion is blind to `after t` too: a step with any blind runner, a run whose runners all are, and its own runner at every depth and fuel. |
| `run_from_with-after`, `eval_ir_under-after`, `eval_ir_in_under-after`, `run_alone-after`, `eval_ir-after`, `eval_ir_in-after` | So are the recursion's roots, through any binding and with or without bodies: from a process with events `t` before its own, the same result and binding's state, and `t` before the process left. Lower's statements are blind through these, with no agreement with the machine. |
| `after_m-after_m`, `quiet_m-after`, `quiet_m-quiet`, `run_from_with-quiet`, `step_with-quiet` | A machine is its events before its quiet self (`quiet_m`), so the recursion from it is the recursion from the quiet machine with those events in front: why it can hand each step's events to a binding and go on. |

## Exported lemmas (`lemmas/Shortcut.antt`, `lemmas/ShortcutRun.antt`, #2917)

When a stretch of a machine run may be replaced by its result, the contract of RFC 10: the run makes the same exchanges
with the binding, in the same order, and ends the same way. Nothing in the evaluator uses a shortcut yet.

| Name | Says |
|---|---|
| `Silent k st t`, `Sound sc` | `k` moves by `move_plain` lead from `st` to exactly `t` (fuel, handlers and exceptions included). Each goes on, with no request before or after it and no event in the trace. A table of shortcuts is sound if each skips at least one turn, and only such turns. |
| `move-silent` | Such a move is the same through every binding, and leaves the binding's state as it was. |
| `run_by-agrees`, `run_trace_by-agrees` | The whole run, `s_run_with`, which `s_run_to` drives: with sound shortcuts it has the same result, machine, binding state and backtrace. `silent-run` and `silent-trace` say it for one stretch, and `silent-weight` that the stretch makes the measure smaller. |
| `same-interaction` | So, with every exchange recorded, the same `Interaction`. |
| `listen_by-agrees`, `trace_by-agrees` | The same for the listener, `s_listen_with`, which counts turns: a shortcut is taken only if it fits in what is left. |
| `lap-sound`, `catch-silent` | Examples: a lap of two jumps, and a throw that is caught without an event. A caught write failure leaves an event, so no shortcut skips it. |

They say nothing about speed, or about a host that interrupts inside a shortcut.

## Exported lemmas (`lemmas/SilentTurns.antt`, `lemmas/Pinned.antt`, `lemmas/Operating.antt`, `lemmas/Appending.antt`, `lemmas/Applying.antt`, `lemmas/Changing.antt`, `lemmas/Quiet.antt`, `lemmas/Stretch.antt`, #2907)

For turns made ahead of the machine's loop (`src/ahead.rt`, `src/stretch.rt`). `SilentTurns`: silent turns one after another, and that
each makes the run's weight fall. `Pinned`: a call, of a function or of a type, enters the same body as long as the process, the world
and the keys of its callee and arguments are the same. `Operating`: an operator of scalars gives what `s_builtin` says, whatever the process. `Quiet`: so does every builtin and intrinsic, by any of its names, that neither
changes the process nor prints, where none of the machine's tests stops the call and the answer is a value, and every one that writes
the heap or adds types, with the process it leaves. `Appending`: these builtins change nothing else, and nothing at all where they
throw, but for types added. `Applying`: where `Applied` finds a type, `Core.apply_type` gives it and changes nothing, and `Type`, `Union` and
`Tuple` of closed types at most add types to the store. `Changing`: what a stretch remembers holds on in a process with another heap and with more types. `Stretch`: each
kind of statement that a stretch goes over, as one silent turn.

## Exported lemmas (`lemmas/Stands.antt`, `lemmas/Written.antt`, #2907)

What it takes for a changed body to be right (RFC 10, RFC 15), and one call written in place that is. Nothing in the
evaluator uses these.

| Name | Says |
|---|---|
| `Fast`, `fast-run` | An engine with states of its own, and which state of the machine each stands for. If each of its turns stands for some of the machine's, its whole run ends the same way, or the machine's is cut at a limit. |
| `Promise`, `Follows`, `follows-run` | What is owed for a changed state: from it the machine ends as from the state it had (result, process, binding), or from that one it is cut at a limit. Both are runs of one machine over one table of bodies. There is one thing to prove: what a turn from the changed state comes to. |
| `enter_version`, `version-right` | The promise for a call written in place, for one loop written by hand, in a table of exactly three bodies: the loop, its callee, and the version, which has the callee's body in it. The check gives the version's state at the loop's head, or none. The version has more slots and twice the fuel; the limit is the end of fuel. Two premises, which the check doesn't test: `Known` and `KnownW`, what the process answers of the operators and that a call of the callee enters its body. They are about that table, and the binary's begins with Base's bodies, so no program it runs meets them yet. |
| `head-run` | The same with no premise left: the machine makes the process from `add(a, b) = a + b; add(1, 2)`. The state at the loop's entry, with `n = 3`, is written by hand (`total` isn't defined there); from it the machine gets to the loop's head, where the check says yes. |

One method, changed by hand: no pass makes such a body yet. The process of `head-run` starts empty, not with Base's prelude.

## Exported lemmas (`lemmas/Telling.antt`, `lemmas/Hearing.antt`, #3370)

Both drivers tell each step's events to the environment binding (`told_m`; the machine's, `move_told`): `Rattle.eval.specs.Lemmas.Telling` and `Rattle.eval.specs.Lemmas.Hearing`.

| Name | Says |
|---|---|
| `step_with-told`, `step_trace-quiet`, `called_trace-quiet` | A statement from a quiet machine is its step, its events told, then (no write failed) the rest from the quiet machine, with those events in front. |
| `Went`, `went-start`, `went-next`, `went-on`, `went-end` | A run part-way through: the whole run is the events told so far before what the rest gives (`run_traced_to`'s loop invariant), from the start, through each step, to the end. |
| `tell-on` | One event told in `tell_trace`'s loop: the first failed write is kept, and the rest told ends as all of them would. |
| `Hears`, `run-hears`, `RootHears`, `under-hears`, `in_under-hears` | A binding that writes every event (`writes_all g`) only hears the run: the run through it and `fa` is the run through `calls fa`, and the binding heard the whole trace. Why the roots that hear keep their contracts. |
| `move-hushed`, `turn-hushed`, `turn_told`, `serve-told` | The machine's drivers (#3370): from a quiet state, a move through the pair of bindings with its end `hushed` (its events taken out) is the drivers' `move_told`, its step's events told as the step ends; a turn is that or a request record served, the environment binding's state kept. |
| `turned-going`, `turned-stopped`, `s_run_with-start`, `s_trace_with-start` | `s_run_to`'s loop: the whole run is the events told so far (`Went`) before the run from the hushed state, from the start to the stop; the trace at the stop doesn't see them. |
| `THears`, `turn-hears`, `s_run_with-hears`, `s_trace_with-hears`, `s_under-hears`, `s_in_under-hears` | The machine's `Hears`: through a binding that writes every event, a turn and a run are the ones through `calls fa`, the binding having heard their events. Why `s_run` and the machine's `_with` roots keep their contracts. |
| `turn-heard`, `s_listen_with-heard`, `s_listen_with-heard-stopped`, `heard-some`, `heard-none` | `s_listen_with`'s loop through the collecting binding: a turn from the events collected before a quiet state is the turn through `calls fa` with them in front, so the walk pauses where the old one did. |

## Exported lemmas (`lemmas/Store.antt`, #2868)

The binding store as a part of a process: `Rattle.eval.specs.Lemmas.Store`. Each is facts' `Lens`, its laws its fields, by `refl` or by `compose`.

| Name | Says |
|---|---|
| `process_store` | `store_of` and `put_store` are a lens: the store in a process, its laws by definition (`Process.store` and its update, #2872). |
| `store_globals`, `store_base_globals`, `store_modules`, `store_defs`, `store_bodies`, `store_heap`, `store_naming`, `store_space` | Each field of the store is a lens into it: its record field and record update. |
| `process_globals`, `process_base_globals`, `process_modules`, `process_defs`, `process_bodies`, `process_heap`, `process_naming`, `process_space` | Each field of the store a process holds: facts' `compose` of `process_store` and the field's lens, so `zoom` and `keeps-zoom` apply to an action on one field. Its `-get` and `-set` (`process_globals-get`, …) say it reads and writes as the field's reader and updater, by `refl`. |
| `set_globals-with`, `set_base_globals-with`, `set_modules-with`, `set_defs-with`, `with_bodies-with`, `set_naming-with`, `set_space-with`, `alloc-with`, `set_dh-with` | `Process.antt`'s updaters are the store's, by definition. |
| `store_of-emit`, `store_of-emit_all`, `store_of-set_current`, `store_of-quiet_p` | The trace and the current module are no part of the store. |

## Exported lemmas (`lemmas/Partitions.antt`, #2875)

Binding partitions (`Process.antt`'s `Global`: a chain of partitions, each a `Range` and a `PartKind`, and one value cell): `Rattle.eval.specs.Lemmas.Partitions`. While every binding has one partition covering every version, a read gives what it was made.

| Name | Says |
|---|---|
| `join-split` | A `BindingKind` taken apart into a partition's kind and the cell (`split`) and read back (`join`) is itself. |
| `kind_of-global_of`, `kind_at-global_of` | The binding `global_of n k` reads as `k`: its newest partition (`kind_of`), and at every version (`kind_at`, the plain search of the chain). |
| `old_find`, `wholes`, `find-wholes` | Over bindings with one whole partition, `find` is the lookup of `(name, kind)` pairs it was before the partitions. |
| `Whole`, `AllWhole`, `global_of-whole`, `set_kind-whole`, `assign-set_kind`, `define_const-set_kind`, `assign-whole`, `define_const-whole` | `assign` and `define_const` are `set_kind`, and it keeps every binding one whole partition. |
| `kind_at-whole`, `find_at-whole`, `wholes-whole`, `find_at-wholes` | A read at a version (`find_at`, #2877) over bindings that are each one whole partition is the read of the newest (`find`), and over `wholes` the old lookup (`old_find`). |
| `AllWhole-append`, `module_globals-whole` | Lists of whole bindings joined are whole; so are Main's module constants. |

## Exported lemmas (`lemmas/WorldAge.antt`, #2880)

World age's laws, as laws of the store (ADR 0010 case 0001): `Rattle.eval.specs.Lemmas.WorldAge`. The store's
version (`Store.newest`) is world age, and `append` advances it.

| Name | Says |
|---|---|
| `newest-grows`, `put_defined-newest`, `put_defined-made` | Versions only grow: `append` is one version on, and a definition's update of the process advances it only when it defined. |
| `define-past`, `def_put-past`, `SameAt` | The past is fixed: a method defined at the newest version is live from the next, so no dispatch at the newest or before changes (dispatch's `world-frame`; dispatch reads a view, `world-frame-all`). |
| `append-reads`, `put_defined-reads` | Nor does any binding's read at any version (`find_at`). |
| `global-cell`, `kind_in-global`, `join-global` | A global's value has no version: read as a global at two versions, whatever its type at each, it is the one cell's value, or none, at both. |
| `run-ranges`, `run-globals`, `run-asc` | Over every run (#3375), at its end: every range's first version is at most `newest` (the table's entries, in order of their first versions, and every binding's partitions). |
| `run-handle`, `run-mok`, `start-sok` | A frame's handle is at most `newest` at a run's end; a run from `start` begins in a state that holds the invariant. |
| `run-newest-wins`, `run-older-loses` | The newest wins among equal signatures in the run's table (`Aged`'s `newest-wins`, `older-loses`). |

## Exported lemmas (`lemmas/Renaming.antt`, #3540, layers A1 and A2)

Versions renamed: world ages are kept only up to a strictly increasing renaming `σ` (facts' `Mono`), so the
law (layers A2 to A4) is that every step commutes with renaming its state's versions.
`Rattle.eval.specs.Lemmas.Renaming` is what that stands on: the action and how the store's primitives commute
with it.

| Name | Says |
|---|---|
| `rn`, `rn_store`, `rn_globals`, `rn_global`, `rn_parts`, `rn_part`, `rn_modules`, `rn_module`, `rn_defs`, `rn_seals`, `rn_seal`; `rn_machine`, `rn_frame`, `rn_handlers`, `rn_handler`, `rn_exc`, `rn_scope` | The action (each list by `map`, so std's, native's and facts' `map` lemmas apply): every partition's range, the table's ranges (dispatch's `rn_table`), the store's version and the seals' versions; on a machine also the frame's handle, each open handler's world, and the read's version in a pending "may be too new" `UndefVarError` (`too_new_scope`). |
| `newest-rn`, `kind_in-rn`, `kind_at-rn`, `find-rn`, `find_at-rn`, `oldest-rn`, `seen_at-rn`, `look_at-rn`, `moves-rn`, `chain-rn` | Reads commute: a read at `σ v` of the renamed bindings is the read at `v`. |
| `close_at-rn`, `global_at-rn`, `rebind_at-rn`, `set_kind-rn`, `assign-rn`, `define_const-rn`, `declare-rn` | A binding's write closing at `σ w` is the write at `w` renamed by `σ`, given `σ (w + 1) ≡ σ w + 1` (facts' `TailShift` past the newest gives it). |
| `append-rn`, `rn-append`, `put_defined-rn`, `with_defs-rn`, `define_defs-rn`, `def_put-rn` | `append` and a definition's update commute with `σ`, given `σ (v + 1) ≡ σ v + 1` at the newest `v`; the definitions' 2^64 check given room in the renamed state (`suc (σ v) < 2 ^ 64`). |
| `global_of-rn`, `module_globals-rn` | A binding made at every version (its range from 0) is its own renaming when `σ 0 ≡ 0`. |
| `room-rn`, `stamp-rn`, `bump-rn` | The 2^64 checks compare a version with a count, not with another version: room in the renamed state gives room in the first (`mono-ge`), and then `stamp` and `bump` commute. |
| `push_seal-rn`, `open_base-rn`, `next_seal-rn`, `seals_ok-rn`, `base_mark-rn` (`rn_mark`), `sealed-rn`, `bases_decl-rn`, `own_entry-rn`, `own_in-rn`, `own_method-rn` | The seals and a program's own methods commute. |
| `frame_at-rn`, `with_world-rn`, `entry-rn` | The machine's handle, a move to a version, and a new run's frame commute. |
| `statics_at-rn`, `too_new-rn`, `scored_entry-rn`, `scored-rn`, `closest-rn`, `inst_error-rn`, `open_any-rn`, `open_by_any-rn`, `open_reached-rn`, `dispatch_type-rn`, `probe-rn` | Layer A2b: what a call step reads of the table at the frame's version, at `σ w` over the renamed table, is the read at `w` (with dispatch's `dispatch-rn`): the static parameters, the `MethodError`'s candidates and their "too new" note (`mono-ltb`); the open-type tests read signatures only. |
| `rn_od`, `with_store-rn`, `convert_h-rn`, `convert_of-rn`, `convert_only-rn`, `named_new-rn`, `convert_one-rn`, `partial_then-rn`, `named_with-rn`, `partial_typed-rn`, `partial_new-rn`, `no_method_ctor-rn`, `bare_ctor-rn` | A type called with no method bodies (`bare_ctor`) at `σ w` over the renamed definitions gives what it gives at `w`, the definitions after it renamed (`rn_od`); the conversions it falls back on carry the table untouched. |
| `rn_l`, `rn_out`, `md_too_new-rn`, `fresh_or-rn`, `main_from-rn`, `base_from-rn`, `user_from-rn`, `module_from-rn`, `module_get_at-rn`, `md_global_at-rn`, `getglobal_m-rn`; `read_global-rn`, `read_base-rn`, `read_user-rn`, `unheld_base-fix`, `read-rn` | Layer A2c: a partition read at `σ v` of the renamed bindings, Main's, Base's, Core's or a user module's (and `getglobal`), is the read at `v`, its outcome renamed (`rn_out`): only a "may be too new" `UndefVarError` carries the read's version. So is an operand's read on the renamed machine (`read-rn`, for layer A3). |
| `look_of-rn`, `user_at-rn`, `base_read-rn`, `base_seen-rn`, `base_lacks-rn`, `core_sub_from-rn`, `core_read-rn`, `import_read-rn`, `imp_value-rn`, `main_found-rn`, `offers-rn`, `offers_now-rn`, `offered-rn`, `offers_base-rn`, `ambiguous-rn`, `used_read-rn`, `seen_found-rn`, `bare_seen_found-rn`, `from_main-rn`, `user_found-rn`; #3812's `main_defined-rn`, `bare_defined-rn`, `kind_const-rn`, `main_const-rn`, `bare_const-rn`, `via_using-rn`, `sys_lacks-rn`, `sure-rn`, `module_defined-rn`, `module_const-rn`, `isdefined_m-rn`, `isdefinedglobal_m-rn`, `isconst_m-rn` | The reads below `too_new`, and `isdefined` and `isconst` at the caller's version, are the same on the renamed inputs. |
| `base_value-fix`, `base_name-fix`, `base_found-fix`, `base_read-fix`, `base_seen-fix`, `held_there-fix`, `core_name-fix`, `core_get-fix`, `core_read-fix`, `import_read-fix`, `imp_value-fix`, `main_found-fix`, `bare_seen-fix`, `bare_unbound-fix`, `bare_found-fix`, `offered-fix`, `ambiguous-fix`, `used_read-fix`, `seen_found-fix`, `bare_seen_found-fix`, `from_main-fix`, `user_found-fix`; `in_module-rn`, `known-rn` | Their outcomes carry no version: each is its own renaming (`rn_out σ o ≡ o`); `in_module` and `known` commute with renaming any outcome. |
| `map-fixed`, `rn_last-id`, `rn_range-id`, `rn_entry-id`, `rn_table-id`, `rn_part-id`, `rn_global-id`, `rn_globals-id`, `rn_module-id`, `rn_defs-id`, `rn_seals-id`, `rn_store-id`, `rn-id`, `rn_scope-id`, `rn_exc-id`, `rn_out-id` | **The identity renames nothing** (#3540 B4, the trees, part 2): a law of a renamed run, at `λ x. x`, is a law of the run itself. |
| `win_ids-rn`, `own_at-rn`, `all_own-rn`, `win_own-rn`, `own_call-rn`, `am_beaten-rn`, `unbeaten-rn`, `candidate-rn`, `candidates-rn`, `sigs_of-rn`, `ambiguity-rn` | A call's other reads of the renamed table and seals (`Unheld`'s, `Ambiguity`'s, for layer A3) are the same. |

Not yet (A4): the module writers are layer A4a's (`lemmas/EquivariantWrites.antt`, below), the calls and
the whole step layer A4b's (`lemmas/EquivariantCalls.antt`, below), the machine's run with its suspended
callers layer A4c's (`lemmas/EquivariantRun.antt`, below), the tree evaluator's and reval's runs layer A4d's
(`lemmas/EquivariantTree.antt`, below; lower's `lemmas/EquivariantReval.antt`). On the machine `get_world_counter()` is
the binding's world ask since layer B1 (`world_ask`, `invoked`, `builtin_called`), so its number is the
binding's answer. The tree evaluator and reval ask theirs too (`Eval.world_t`; reval's in lower's `BareCalls.world_r`, #3844): under
`Listed` the next of its `asks` answers, and only past their end the refusing binding's model, which echoes the
version's count.
So do a pointer's casts (#3380 K2, `Eval.cast_t`, `BareCalls.cast_r`): their replies carry no version, so a renamed run
takes them again unchanged (`cast_t-over`, `cast_r-over`).

## Exported lemmas (`lemmas/Equivariant.antt`, #3540, layer A3)

A step commutes with renaming its state's versions: `Rattle.eval.specs.Lemmas.Equivariant`, the relation and
its rules, built as `Aged`'s `Ok` is, and the machine's local steps that touch a version.

| Name | Says |
|---|---|
| `Eqv`, `EqvOk`, `rn_step`, `rn_out-step`, `RoomPost` | `Eqv σ rx k k'`: from the renamed machine, `k'` (`k` with its arguments renamed) gives `k`'s outcome renamed (`rn_step`) and its machine renamed; asked of a machine that holds `mok`, a renaming one past its newest (facts' `TailShift`), and room after the step in the renamed state. `EqvOk` adds `k`'s `Ok`. |
| `eqv-pure`, `eqv-throw`, `eqv-cond`, `eqv-bind`, `eqv-after_bind`, `after_bind-rn`; `eqvok-pure`, `eqvok-throw`, `eqvok-cond`, `eqvok-bind`, `eqvok-after_bind` | Its rules. A bind's middle state has room (`room-down`) and the shift (`tail-up`) from the two parts' `Grow` (`Aged`'s `kept-grow-of`); `EqvOk`'s rules build the `Ok` half with `Aged`'s, so a continuation needs no `Ok` lemma of its own. |
| `read-eqvok`, `latestworld-eqvok`, `enter-eqvok`, `leave-eqvok`, `pop_to-eqvok`, `pop_exception-eqvok`, `the_exception-rn`, `the_exception-eqvok` | The local steps that read or move a version, or open, close or read a handler. |
| `top-map`, `rest-map`, `module_bindings-rn`, `cur_count-rn`, `catchable-rn`, `handling-rn`, `stale-rn`, `catch_in-rn`, `catch_in-eqvok` | A catch commutes with no hypothesis at all: its handler's world is renamed with the frame, and the binding count it compares is kept. |
| `base_of-rn`, `io_instance-rn`, `exception_value-rn` | The value a catch block sees reads the seals' and declarations' non-version fields: the same on the renamed state. |

## Exported lemmas (`lemmas/EquivariantWrites.antt`, #3540, layer A4a)

The machine's writing steps commute with renaming its state's versions: `Rattle.eval.specs.Lemmas.EquivariantWrites`,
the module writers, declarations, definitions, types and an assignment's store, and with them every arm of
`local_step`.

| Name | Says |
|---|---|
| `user_upd-rn`, `user_set_kind-rn`, `user_assign-rn`, `user_declare-rn`, `user_define_const-rn`, `user_moves-rn`, `declare_moves-rn`, `user_declare_moves-rn`; `set_globals-rn`, `set_base_globals-rn`, `set_modules-rn` | A user module's bindings rewritten at its place commute with `σ` as the bindings' writers do; whether a write moves a binding is read alike. |
| `stamp-sh`, `bump_at-rn`, `module_set_kind-rn`, `module_define_const-rn`, `module_assign-rn`, `module_declare-rn`, `cur_define_const-rn` | The module writers, given only the shift `σ (newest p + 1) ≡ σ (newest p) + 1` and room at `p`'s newest in the renamed state: the stamp is the newest, renamed, and `bump` commutes. |
| `bump-le`, `module_set_kind-le`, `module_define_const-le`, `module_assign-le`, `module_declare-le`, `cur_declare_const-le`, `type_const-le`, `cur_declare_const-rn`, `type_const-rn` | No writer makes the version older, so two writers in turn take the second's hypotheses from the run's tail shift and the room after both. |
| `grow-room`, `EqvAt`, `eqvok-at`, `PEqv`, `eqvok-zoom` | The rule for a writing step: its `Ok` gives the room before it from the room after; a process action as the machine's. |
| `cur_find-rn`, `cur_qual-rn`, `module_shown-rn`, `cur_bare-rn`, `cur_const_error-rn`, `decl_qual-rn`, `passes_any-rn`, `types_kind-rn`, `types_name-rn`, `types_any-rn`, `md_sees_type-rn`, `sees_type-rn`, `extend_error-rn`, `module_publics-rn`, `cur_name-rn` | The current module's reads are the same on the renamed process. |
| `extend_error-fix`, `const_error-fix`, `const_error_in-fix`, `cur_const_error-fix`, `super_error-fix`, `type_error_of-fix`, `assign_error-fix`, `kind_blocks-fix`, `user_store_blocks-fix`, `declare_global_t-fix`, `declare_params-fix`, `convert_num-fix`, `convert_elem-fix`, `convert_from-fix`, `convert_elems-fix`, `convert_tuple-fix`, `convert_h-fix`, `store_typed-fix`, `go_on-fix`, `decide-fix` | The errors these steps throw carry no version: each is its own renaming. |
| `declare_defs-rn`, `with_defs_of-rn`, `with_decls-rn`, `make_base_fn-rn`, `declare_imported-rn`, `declare_p`, `declare_p-peqv`, `declare_m-eqvok` | `declare_function`: a new function's declaration and constant, or an explicit import's. |
| `def_entry-rn`, `def_args-rn`, `def_fh-rn`, `define_open-rn`, `define_gopen-rn`, `made_holds-rn`, `made_decl-rn`, `sorts_made-rn`, `reached-rn`, `typed_callee-rn`, `open_callee-rn` | A method's entry over open types is renamed as `def_put-rn`'s; whether a call finds it reads the seals', bindings' and definitions' non-version fields. |
| `define_vals-eqvok`, `define_wvals-eqvok`, `define_gvals-eqvok`, `define_typed-eqvok`, `define_wtyped-eqvok`, `read_define-eqvok`, `define_import-eqvok`, `define_m-eqvok`, `define_where-eqvok`; `each-eqvok`, `reads-eqvok` | A method defined at the newest version, its entry live from the next, renamed; operands read in turn. |
| `new_type-eqvok`, `declared_type-eqvok`, `declare_const-eqvok`, `declare_global_t-rn`, `declare_global-eqvok`, `declare_type-eqvok`, `declare_params-rn`, `declare_param-eqvok`, `declare_struct-eqvok`, `reserved_type-eqvok`, `reserve_struct-eqvok`, `filled-eqvok`, `fill_at-eqvok`, `fill_struct-eqvok` | Types and constants: the declarations' and stores' writes carry no version, and a name bound is a module writer's. |
| `stored-eqvok`, `branch-eqvok`, `local_step-eqvok` | **Every arm of `local_step`** commutes (a call's and an assignment's are `s_step`'s, `EquivariantCalls`). |
| `convert_h-fix`, `store_typed-rn`, `fresh_main-rn`, `fresh_user-rn`, `user_store_blocks-rn`, `module_assign_moves-rn`, `store-eqvok`, `deliver-eqvok`, `new_cell-eqv` | An assignment's store, Main's (a typed global's value converted) or a user module's, and the move to the newest it makes, decided alike; a value delivered; a cell's request. |
| `put_initial-rn`, `module_put_initial-rn`, `parent_names-rn`, `new_module-rn`, `new_root-rn` | Bindings and modules made mid-run, live from version 0: their own renaming given `σ 0 ≡ 0`, the only lemmas that take it. |
| `cur_unbare-rn`, `cur_unbare-newest`, `add_using-rn`, `cur_set_publics-rn`, `cur_set_publics-newest`, `declare_public-rn` | `using` and `export`: users and names carry no version; the version advances as the writers' does. |

## Exported lemmas (`lemmas/Valid.antt`, `ValidTable.antt`, `ValidProcess.antt`, #4391)

A valid value claims a primitive builtin type only by having its form: no instance, mutable instance, function
or pointer in it, at any depth, carries the declaration of `Int64`, `Bool`, `Char` or another primitive builtin
type (`own`). So a valid value whose type is `Int64` is an `int`. The builtins on values, and a builtin's step on
the definitions and the heap, answer and store valid values given valid ones.

| Name | Says |
|---|---|
| `own`, `fits`, `fits_vs`, `fits_l`, `fits_x`, `fits_o` | A primitive builtin type's declaration; a valid value, field list, argument list, exception and outcome. |
| `new_nothing`, `new_int` | Which types it is about, by two programs: the model's `new` does make an instance with `Nothing`'s declaration, and refuses `Int64`. |
| `call_full-fit` | **The builtins on values:** `fits_o (b.call_full n vs) ≡ true` given `fits_l vs ≡ true`. |
| `Rows`, `rows-start`, `rows-grow`, `not-own`, `own-new` (`ValidTable`) | The primitive builtins' rows in a table of declarations, which every table that grew from the first has (types' `Appends`): a declaration of another kind, and a new one, isn't `own`. |
| `Good`, `apply_param-good`, `apply_open-good`, `named_with-good`, `where_op-good` (`ValidTable`) | An answer that is valid with a table that has the rows; the type operations give one. |
| `fits_h`, `GoodH`, `call_process-good` (`ValidProcess`) | A heap of valid cells; **the builtins on the definitions and the heap** (`Reflect.call_process`: `new`, `getfield`, `setfield!`, `convert`, `throw` and the others) keep heap and table so, and answer validly. |

## Exported lemmas (`lemmas/ValidRun.antt` and what it stands on, #4391)

Every run keeps the values valid: through each statement, call and answer of a binding, at every depth and fuel,
with `catch`. The premises are that the literals of the code are valid, and that what the binding replies to a
call is. lower's `program-valid` meets the first for every lowered program, from `base_process`.

| Name | Says |
|---|---|
| `valid-program` (`ValidRun`) | **A program**, `run_program f ci bs`: its result, its globals and its heap are valid at the end. |
| `valid-top`, `valid-from` | The same for a statement at top level from a valid process, and for a body from its first statement, through any binding. |
| `valid-runner` | Every call of a body, at every depth and fuel (`Lift`'s `lift`). |

### The fields of an instance (`lemmas/ValidFields.antt`, #1237)

`Allowed` (`ValidNames`) may name a table of declarations and its store (`typed_by`). Then a valid instance of an immutable
struct of that table has as many fields as the struct declares, and a field whose type has no subtypes (`Int64`,
`Complex{Int64}`) holds a value of that type, or is unset. Every lemma above holds for each such table, since `new` refuses
another value (R1598) and a declaration whose fields are known stays as it is.

| Name | Says |
|---|---|
| `field-type`, `field-count` | **What a valid instance says** of its field `i`, and of their number. |
| `typed-start` | A valid process that passes `typed_ok`, a check on the values that it holds, is valid by its own table. |
| `typed-run` | **A run from there keeps it**, and answers a value that is valid by the same table. |

A struct that the run itself declares isn't in the table that the process had when it started: take the process after the
declaration. The fields of a mutable instance are the heap's, and not in it yet.
| `BindingFits fa G`, `counted-valid`, `both-fits` | The premise on the binding: its replies to calls are valid from the states in `G`, which its answers stay in. A counted binding meets it if its replies do; beside an environment binding it still does. |
| `refusing-fits` | The stock binding that refuses, from any state. platform's `reference-valid` and cli's `hosted-valid` are the others. |
| `CodeFits`, `BodiesFit`, `fits_code`, `code-fits`, `fits_sts` | The premise on the literals, and a test that computes it. |
| `sound-s_step` (`ValidStmt`) | **Every statement:** from a valid machine, a valid one, and a value, frame, ask or exception that is valid. |
| `sound-call_with`, `sound-apply`, `sound-invoke` (`ValidApply`) | A call statement, dispatch's answer, and a builtin. |
| `ValidM`, `Sound`, `sound-bind`, `fits_st` (`ValidStep`) | A valid machine; an action that keeps it so, and a sequence of them; a statement whose literals are valid. |
| `run_builtin-valid` (`ValidModules`), `ValidP`, `start-valid` (`ValidStore`) | Every builtin on the process; a valid process, which the first one is. |

## Exported lemmas (`lemmas/Unversioned.antt`, #3540, layer A4b2)

No builtin on values gives a version: `Rattle.eval.specs.Lemmas.Unversioned`, that Core's and Base's builtins
(`Builtins.call_full`) never give `too_new`'s `UndefVarError`, which only `Modules.too_new` makes. A lemma per
helper that makes an outcome, by `grind`; the long `cond` chains (`call`'s dispatch, `call_plain`) are spelled
out with `cond-unv1`, past `grind`'s depth.

| Name | Says |
|---|---|
| `unv`, `cond-unv1` | Whether an outcome carries no version: all but the "may be too new" `UndefVarError` (`too_new_scope`); a `cond` of two such outcomes is one. |
| `call_full-unv` | **The builtins on values:** `unv (b.call_full n vs) ≡ true`, for every name and arguments. |
| `call_plain-unv`, `call-unv`, `sub_index-unv` (and `sub_one-unv` … `sub_three-unv`, `relabel-unv`) | Its parts: a call past the refusals (`fill-unv`), `call`'s dispatch, a `SubString`'s index operations. |
| `apply-unv`, `fold-unv`, `unary-unv`, `binary-unv`, `less-unv`, `text_call-unv`, `unesc_go-unv`, `substring_call-unv`, `strip_call-unv`, `index_of-unv`, `not_index_in-unv`, `parse_call-unv`, `intrinsic_named-unv`, and the other `-unv` lemmas of `call`'s branches | Each branch's outcome carries no version; the recursive helpers by induction (`fold`, `less`/`less_all`, `unesc_go`, `not_index_in`). |

## Exported lemmas (`lemmas/TypeEquality.antt`, #4069)

`==` of two types is 1.14's `jl_types_equal`: `Rattle.eval.specs.Lemmas.TypeEquality`. `Builtins.equal` compares two
types' handles and has no store to ask for more, so `NamedTuples.call_full` first writes `==`'s second argument with
the first one's types where the two are equal (`align`).

| Lemma | Says |
|---|---|
| `types-equal` | In a `Good` store, `==` of two closed types that it holds is whether each is a subtype of the other. |
| `aligned-tuple` | Two tuples are aligned element by element, so their `==` compares the types in them the same way. |
| `align-typeless` | Arguments of which the first holds no type are what they were. |

## Exported lemmas (`lemmas/EquivariantCalls.antt`, #3540, layer A4b)

The machine's step commutes with renaming its state's versions: `Rattle.eval.specs.Lemmas.EquivariantCalls`,
the calls and builtins, and with them every statement (`s_step-eqvok`). That Core's and Base's builtins on
values (`Builtins.call_full`) never give `too_new`'s `UndefVarError` is `Unversioned.antt`'s (layer A4b2).

| Name | Says |
|---|---|
| `rn_asked`, `rn_called`, `rn_scontrol`, `ok-any`, `ready-step`, `plain-step`, `eqvok-ready`, `eqvok-plain` | What a call gives, renamed: only a world ask and a callee's first frame carry a version. `ok-any` weakens `Aged`'s `called_ok` and `sctl_ok` to the `any` that `EqvOk` asks. |
| `on_called-eqvok`, `rethrow-eqvok`, `foreign_global-eqvok`, `new_m-eqvok`, `replied-eqvok`, `s_foreign-eqvok`; `user_bare-rn`, `bare_into-rn`, `own_missing-rn`, `own_entry-rn`, `own_entry-fix`, `buffers_of-rn`, `call_request-rn` | A call's result delivered, a callee entered or a question asked; `rethrow`; a foreign global; a new struct; a foreign call, which eval answers itself or asks the binding. |
| `held_pair-rn`, `own_pairs-rn`, `implicit_pair-rn`, `export_pairs-rn`, `used_pairs-rn`, `any_made-rn`, `main_pairs-rn` | Main's pairs, by which a print sees a value's names, read no version. |
| `unv-fix`, `fix-unv`, `unv_opt`, `unv_exc`, `cond-unv`, `eqvok-throw-fix` | An outcome is its own renaming unless it is `too_new`'s `UndefVarError` (`unv`, `Unversioned.antt`), which only `Modules.too_new` makes; one that a shift of versions leaves alone is one. |
| `nt_call_full-unv`, `named_call-unv`, `named_held-unv`, `named_op-unv`, `passes-unv`, `named_eq-unv`, `compared-unv`, `call_process-unv` and its parts (`getfield_p-unv`, `replacefield_p-unv`, `call_defs-unv`, `isa_of-unv`, `fieldtype_of-unv`, `ask-unv`, `found-unv`, `convert_of-unv`, `on1-unv`, `on2-unv`, …), `kw_call-unv`, `const_fields-unv`, `where_op-unv`, `val_call-unv`; `bare_ctor-fix`, `no_method_ctor-fix`, `partial_new-fix`, `apply_type_d-fix`, `convert_one-fix`, `open_refusal-fix`, `ctor_refusal-fix`, `inst_error-fix`, `not_callable-fix`, `unmatched-fix`, `met-fix`, `splat_v-fix`, `splats-fix` | Every other builtin's and construction's outcome carries no version, from `call_full-unv`. |
| `binding_blocks-rn`, `module_blocks-rn`, `kind_blocks-fx`, `binding_blocks-fx`, `module_blocks-fx`, `set_out-rn`, `setglobal_m-rn`, `about-rn`, `binding_type_at-rn`, `get_binding_type_m-rn`, `const_out-rn`, `declare_const_m-rn`, `sure-fix` … `isconst_m-fix`, `module_call-rn`, `typed_target-rn`, `module_store-rn`, `const_target-rn` | A call on a module past the partition reads: what it reads is renamed with the store, and its outcome is its own renaming. |
| `cond-par`, `rn_dh`, `getfield-rn` (and `getfield2-rn` … `getfield4-rn`), `throw-rn`, `isdefined_p-rn`, `load-rn`, `store-rn`, `setfield-rn`, `swapfield-rn`, `replacefield-rn` (and its parts), `call_process-rn` | The process operations on the definitions and heap: the seals' and the table's versions are never read, so renaming the definitions commutes with them. |
| `wt`, `par-rn`, `par-table`, `par-rn1`, `wt-eta`, the `-par` lemmas (`call_defs-par`, `apply_type_d-par`, `where_op-par`, `const_fields-par`, `val_call-par`, `apply_param-par`, …), `call_defs-rn`, `apply_type_d-rn`, `where_op-rn`, `const_fields-rn`, `val_call-rn` | The definitions' actions are table-parametric (`f (wt t d)` replaces the table and nothing else), so they commute with `rn_defs` (`par-rn1`), and keep the table (`par-table`). |
| `isa_h-fix`, `typed_store_p-rn` | `setglobal!` and `get_binding_type` of Main's typed global. |
| `RnView`, `proc_at-rn`, `plain_at-rn`, `thrown_or-rn`, `run_builtin_at-rn`, `printed-rn`, `process_rnview`, `not_world` | A builtin on any state seen as a store (`Reflect.View`): one record of what the view's renaming must do, one field per part (`write_printed` its own field, used by `plain_at-rn` alone, its failure renamed as an exception, #3710); the process's view is one. `proc_at-rn` asks `world_ask n vs ≡ false`. |
| `Comm`, `CommAt`, `comm-at`, `eqvok-comm`, `invoke-rn`, `invoke-eqvok`, `world_ask-not`, `kwcall-not_world`, `declare_const-not_world` | A call step from the renamed machine (`CommAt` adds the room a builtin's write needs); a builtin applied, the world ask excepted, which `builtin_run`, `invoked` and `builtin_called` decide before it. |
| `on_defs`, `on_defs-rn`, `on_defs-eqvok`, `ready-rn`, `ready-commat`, `ctor_convert-rn`, `partial_m-rn`, `val_m-rn`, `apply_type-eqvok`, `where-eqvok`, `constfields-eqvok`, `world_m-eqvok`, `invoked-eqvok`, `kw_m-rn`, `kw_m-eqvok`, `kwcall-eqvok`, `bare-eqvok`, `declare_global_m-eqvok`, `declare_const_call-eqvok`, `decl_op-eqvok` | The definitions' actions on the machine, the world ask, keyword calls and declarations as builtins. |
| `entry_frame-rn`, `s_apply-rn` | A callee's method: dispatch reads the table's signatures and the frame's version alike, and the entered frame is at the renamed version. |
| `base_value-rn`, `any_base-rn`, `made_value-rn`, `made_any-rn`, `has_base-rn`, `any_base_of-rn`, `bases_in-rn`, `own_fn-rn`, `eq_inside-rn`, `base_entry-rn`, `owned_entry-rn`, `probe-newest`, `probe-then-rn`, `probe-then-comm` | The program's methods of Base's functions: what the guards read of the seals and definitions is read alike; `probe` keeps the newest. |
| `made_found-rn`, `s_fn-rn`, `hidden-rn`, `deferred_found-rn`, `deferred-rn`, `settled-rn`, `ptr_or-rn`, `invoke_settled-rn`, `builtin_run-rn`, `guarded-rn`, `s_found-rn`, `s_base-rn`, `kw_values-rn`, `s_kw_found-rn`, `s_kw-rn`, `s_builtin-rn`, `s_builtin-eqvok`, `s_fn-eqvok`, `s_kw-eqvok` | The call steps with the program's methods; a pointer cast's value or ask (`ptr_or`, #3380 K2a). |
| `eqvok-ext`, `reads-cons`, `reads-cons-eqvok`, `callee_read`, `callee-eqvok`, `call_arms-eqvok`, `builtin_call-eqvok`, `builtin_called-eqvok`, `s_named-eqvok`, `s_value_call-eqvok`, `s_user_call-eqvok`, `step-eqvok`, `s_splat_args-eqvok`, `s_splat-eqvok`, `s_call_with-eqvok`, `s_rhs_with-eqvok` | The call statement: by name (a builtin's own call, `own_op`, or `invoked` as a value's call is), by value, splatted, keyword. |
| `s_step_julia-eqvok`, `s_step-eqvok` | **The machine's step** commutes, every statement: `EqvOk σ (rn_scontrol σ) (s_step bs ci j st) (s_step bs ci j st)`, given `StrictMono σ`. |

## Exported lemmas (`lemmas/EquivariantRun.antt`, #3540, layer A4c)

The machine's run commutes with renaming its versions: `Rattle.eval.specs.Lemmas.EquivariantRun`, through a
binding that can't tell the renaming apart, up to a relation on its states. Hypotheses: `Aged`'s invariant and
the tail shift at the start, and room at the original run's last machine.

| Name | Says |
|---|---|
| `rn_suspended`, `rn_callers`, `rn_pending`, `rn_state`, `rn_result`, `rn_moved`, `moved_m` | A machine state renamed: a suspended caller's frame, a request record's ask, the machine, an ending's exception. |
| `rn_ask`, `rn_reply`, `BlindAsk`, `BlindTell`, `Blind`, `blind_tell-eq` | **A binding blind to `σ` up to `R`:** from related states, a renamed ask's reply is the ask's, renamed (a world ask's version; a thrown exception's), an event's reply is the same, and the states after are related. Every environment binding is blind with `R` equality. |
| `RnAt`, `RnMoved`, `RnRun` | The relations a renamed action, move and run keep: outcome and machine renamed, binding's states related. |
| `catch_in-process`, `under-process`, `unwind-process`, `raise-process`, `room-of`, `moved-le` | A catch keeps the process, so a throw's room is its machine's; a move's machine is no older than `moved_ok`'s bound. |
| `resumed-rn`, `under-rn`, `unwind-rn`, `raise-rn`, `served-rn`; `returned_to-rn`, `moved-rn`, `stepped-le`, `stepped-rn` | The moves: a throw through the callers, with no hypothesis; a return, a call, a request pushed, with the step's room. |
| `tell_all-blind`, `failure-fix`, `told-rn` | A step's events told: the same events, so the same replies, and related states. |
| `wrote-rn`, `taken-rn`, `decode_at-rn`, `decode-rn`, `took-rn`, `grant-eqv`, `replied-eqv`, `world_outcome-rn`, `answered-rn` | A request answered from related states: a call's reply taken, a new cell granted, a version's number. |
| `serve-rn`, `step-rn`, `move-rn`, `turn-rn`, `s_go-rn`, `waiting-rn`, `pend-rn`, `weight-rn` | A request served, a move, a turn, and the turns, by induction carrying `sok`, the tail shift and `R`. |
| `s_run_with-rn` | **The run law:** `RnRun σ R (s_run_with fa lim ci bs st s) (s_run_with fa lim ci bs (rn_state σ st) s')`, given `StrictMono σ`, `Blind σ fa R`, `R s s'`, `sok st`, `TailShift` at `st`'s newest and `RoomPost` at the run's last machine. |
| `out_of_calls-rn`, `eval_ir_in_under-rn` | The recursion's root (`eval_ir_in_under`) alike, through `Agree`'s `s_eval_ir_in_under-agrees`, room asked of its last process. |

## Exported lemmas (`lemmas/EquivariantTree.antt`, #3540, layer A4d)

The tree evaluator's run commutes with renaming its versions, over the world asks' replies it took:
`Rattle.eval.specs.Lemmas.EquivariantTree`. Hypotheses (`Hyp`): `StrictMono σ`, `TailShift` at the
start's version, and room at the run's last version: every renaming the machine's law covers (#3871). The law is
said at the stream instance (`Eval.streams`, #3852): a state is the tree's (`rn_t` renames it) with its binding's
replies, the asks' replaced (`rn_tstate`). The tree's view puts Main's module constants live from the state's ghost
`origin` (`Eval.state_globals`), which `rn_t` renames as `rn` renames the process's. Lowering's reval uses the
same kit (`lower`'s `lemmas/EquivariantReval.antt`).

| Name | Says |
|---|---|
| `Hyp`, `Over`, `TOver` | **The law's shape:** a run's growth (its version no older), the replies it took (`taken`), and, for every `σ` with `Hyp` and room, the renamed run from the state renamed with `taken ++ rest` ends as the run, renamed, with `rest` left. |
| `over-leaf`, `over-pure`, `over-cond`, `over-at`, `over-bind`, `over-then`, `over-map`, `over-pre`, `ro`, `ro-out`, `le-self`, `le-tr` | The kit: an action that takes no reply, a branch, a bind (the replies taken in order), a state changed first. |
| `world_outcome-fix`, `fails-fix`, `failure-fix` | A version's number and a builtin's failure carry no version, nor does a failed write the binding said. |
| `declare_t-rn`, `store_var-over`, `assign-over`, `node-over` | A global declared and stored, an assignment, a node by its head. |
| `hyp-id`, `room-id`, `rn_t-id`, `rn_tstate-id`, `eval-retake` | **At the identity** (#3540 B4, the trees, part 2): `Hyp` holds of `λ x. x`, room for `σ` is room for it, and so a run under the replies it took, then any, ends as it did (`eval-retake`): one list of replies runs a tree and its renamed copy. |
| `eval-over`, `eval-rn` | **The law:** every run is `Over` its replies, by induction on the fuel; as an equation, `tv.eval f e (rn_tstate σ (taken ++ rest) s) ≡ (rn_out σ o, rn_tstate σ rest s')`. |

## Exported lemmas (`lemmas/TreeStreams.antt`, #3852)

The tree evaluator at its stream instance (`Eval.streams`: `Binding.stream` for the writes, `Foreign.feed` for the
asks): `Rattle.eval.specs.Lemmas.TreeStreams`.

| Name | Says |
|---|---|
| `told-streams`, `told-streams-nil` | A print told to the streams, the replies past event `k` left: the failure `Binding.fails` gives by position, the trace with the write, and the replies past it. Under no replies, none fails. |
| `feed-world-n`, `feed-resolve-n`, `feed-address-n` | An ask that isn't an allocation keeps the count the binding answers an allocation from. |

## Exported lemmas (`lemmas/Hosted.antt`, `lemmas/SameTrees.antt`, #3852)

The tree evaluator under a host's bindings, `eval.rt`'s `State<O, F>`. It keeps the replies given so far, and each of its
functions promises `Eval.Runs`: whatever the run's whole list of replies is, if it begins with those given up to the
step's end, the spec's step goes from the state before to the state after. Two steps then join as two equations.

| Name | Says |
|---|---|
| `Hosted.begins-self`, `Hosted.begins-push` | The replies given so far begin a run's, and so do those before the last one, which is the next to come. |
| `Hosted.told-nothing`, `Hosted.told-hosted` | A print told to the binding that relays its replies. |
| `Hosted.runs-relayed` | A run from no replies given that keeps `Runs` keeps `Binding.Relayed`, the contract of a driver under a host. |
| `SameTrees.eval-same` | One program through two bindings that answer alike (`fa`, `fb`, and `h` from the one's state to the other's): the same outcome and tree state, and `h` of the binding's. |
| `SameTrees.listed-run` | Under the listed binding a program runs as under the replies it holds, so `run_on` is `run_under` with two of them. |

## Exported lemmas (`lemmas/SameAnswers.antt`, #3852)

One run through two bindings that answer alike: `Rattle.eval.specs.Lemmas.SameAnswers`. Its parameters are `fa : Answers S`,
`fb : Answers T` and `h : S → T`, such that `fb` from `h s` replies as `fa` from `s` and goes on from `h`'s next state.

| Name | Says |
|---|---|
| `eval_ir_in_under-same` | The same with the process's method bodies, a call of one at any depth (#4386). |
| `tell_all-same`, `answered-same`, `control-same`, `step_with-same`, `runner-same`, `run_from-same`, `eval_ir_under-same`, `perform-same` | A code's run through `fb` from `h s` is its run through `fa` from `s`, whatever bodies, depth and fuel its calls have: the same result and process, `h` of the state left. So is one call. |
| `bare`, `no-replies` | The streams with no reply left (`Eval.streams` from `bare n`) are the refusing binding from the count `n`. So a program's run (`eval_ir`) is a run under the streams. |

## Exported lemmas (`lemmas/Digits.antt`, #3380 K2)

A region's digits: `Rattle.eval.specs.Lemmas.Digits`.

| Name | Says |
|---|---|
| `digits-aligned` | They are aligned to 16. |

## Exported lemmas (`lemmas/Marks.antt`, #3952)

What a body's mark is good for: `Rattle.eval.specs.Lemmas.Marks`.

| Name | Says |
|---|---|
| `went`, `main-reach`, `user-reach` | Where `reach` says that a read of a name ends, the machine's read gives what it says: for Main, and for a module made by `module`. |
| `answers`, `admits-verdict`, `admits-value`, `admits-narrower` | The guard is the relation dispatch puts a call under a signature with; each valid value of an admitted call's type is one of the entry; a narrower call is admitted too. |
| `rn_body_mark`, `reach-rn`, `holds_at-rn`, `usable-rn` | A mark with its worlds renamed by a strictly increasing `σ` holds, and may be used, in the renamed process exactly when the mark does. |

## Exported lemmas (`lemmas/Later.antt`, #4337)

What a run keeps of its bindings' partitions, for a process with a version left (`room`):
`Rattle.eval.specs.Lemmas.Later`.

| Name | Says |
|---|---|
| `Dated` | The first worlds in each name's chain strictly descend, from at most the newest version: a version opens at most one partition of a name. |
| `Later`, `Carried`, `later-trans` | Each partition of a name in the first process is one in the second, with the same first world and a kind that `same_part` can't tell from it. |
| `Step`, `step-refl`, `step-trans`, `up-step`, `same-step` | A change that keeps `Dated` and makes a later process, a preorder; one that leaves the bindings alone is such. |
| `write-step`, `module_set_kind-step`, `module_define_const-step`, `module_declare-step`, `module_assign-step`, `module_put_initial-step`, `new_module-step`, `new_root-step`, `cur_set_publics-step`, `add_using-step`, `append-step` | So is each writer of a binding, of a module's record or of the version. |

## Exported lemmas (`lemmas/EqualReadings.antt`, #4337)

What equal readings of a global say, for a process and a later one of the same run:
`Rattle.eval.specs.Lemmas.EqualReadings`.

| Name | Says |
|---|---|
| `spot`, `found_kind`, `reach-lands` | The partition that a reading names, by its first world alone, is the one the read finds. |
| `same-partition`, `same-constant`, `same-type` | Two reads whose readings are equal and name a partition find one of the same kind: the same constant up to `identical`, or a global of the same declared type. |
| `constant-read`, `equal-constants` | A read that ends at a constant gives it, unless it is refused for its name (`apart`), so the machine's two reads give `identical` values. |
| `nothing-read`, `equal-nothing` | Two reads whose equal readings name no partition have the same outcome, but for the words of an `UndefVarError`; for one of Core's names, where no module was made in Core between them (`SameCore`, `core-made`, `core-changed`). |

## Exported lemmas (`lemmas/Settled.antt`, #4337)

A reading of a global (`read_global`; an assignment can end a `read_function`) stays right while the process grows, for a process with a version left:
`Rattle.eval.specs.Lemmas.Settled`.

| Name | Says |
|---|---|
| `PastAt`, `ListPast`, `cover`, `Alike` | At a version, a name's covering partition is the same in both lists: the same first world and a kind that `same_part` can't tell from it. |
| `Past`, `Forward`, `forward-refl`, `forward-trans` | At each version that the first process had, a name of Main or of a module it had is in the second where it was; a change that makes such a process, a preorder. |
| `write-fwd`, `module_set_kind-fwd`, `module_define_const-fwd`, `module_declare-fwd`, `module_assign-fwd`, `new_module-fwd`, `new_root-fwd`, `append-fwd` | Each writer of a binding is such a change, and so are a module made and an event told. |
| `Quiet`, `Kept`, `SameRec` | No `using`, no `export`, no change of Base's own bindings and no module made in Core between the two. |
| `settled` | Where a read ends at `r` at a version of the first process, it ends there in the second, or it is refused (`Refuses`). |
| `Refuses`, `refuses-main` | The name's own binding, or one that a used module offers or passes on, was made since and rc2 backdates it to that version; Main's read is then refused (R4126). |

## Exported lemmas (`lemmas/Regions.antt`, #4000)

Addresses numbered in the order in which they are first asked (`Foreign`'s `counted`, with the list of `specs/Regions.antt`) keep the laws
of `specs/AddressLaws.antt`: `Rattle.eval.specs.Lemmas.Regions`. Platform's and cli's bindings number so.

| Name | Says |
|---|---|
| `Good`, `good-start`, `good-later` | A cell's place leads back to the cell, and a place's cell to the place: so it is in the empty list, and after every ask. |
| `same-number`, `round-trip`, `resolve-stays`, `address-back` | The four laws, from every state whose list is `Good`, whatever the binding does with calls. |
| `commands`, `commands-go`, `across-number`, `across-trip`, `across-resolve`, `across-back` | The four laws from one command of a run to a later one, when only the regions go on and each command has its own reply and counter. |
| `low`, `low-keeps`, `low-fails` | A binding under which `UInt(Ptr(8))` isn't 8 keeps the other laws, and not `AddressBack`. |
| `counted-aligned` | Its addresses are aligned to 16. |
| `Without`, `without-laws`, `refuse-without`, `poke-without`, `shift-without`, `ranking-without` | A binding that gives no addresses keeps the laws; the refusing one and the tests' are such. |
| `cells-apart` | Under any binding that keeps `RoundTrip`, two cells' ranges don't overlap. |
| `guess-first`, `guess-far`, `offset-past` | Three small runs, computed. |

## Exported lemmas (`lemmas/AddressHost.antt`, #4000)

Addresses numbered by asking, beside any binding to which a cell's number means nothing (`PassRelation`'s `Host`):
`Rattle.eval.specs.Lemmas.AddressHost`. The command line's binding is one (cli's `proofs/CommandHost.antt`), so `Passes` speaks of
a statement's run in the binary, from the states that it asks for (`command_line-held` there).

| Name | Says |
|---|---|
| `regions_by`, `address-by`, `resolve-by` | With the cells in the list renamed, a renamed cell has the same address, and an integer points into the renamed cell. |
| `numbered` | A `Host` with the list of regions for its addresses is a `Host` again. |
| `numbered-held`, `inside-ask` | A state holds no number that a process hasn't (`Held`) if every cell in its list is the process's, and an ask about such a cell keeps that. |
| `address-kept` | Under it, an address asked after a dead cell is the same without that cell (one program, computed). |
| `Arranged`, `rearranged` | Two bindings that differ only in how their states are arranged give the same run, by univalence. |

## Exported lemmas (`lemmas/GlobalRun.antt`, `lemmas/LaterRun.antt`, #4386)

What a run does to the bindings of Main, Base and the user modules, through any binding, at every call depth and
fuel, with throws caught on the way: `Rattle.eval.specs.Lemmas.GlobalRun` is the walk over the statements, for any
relation between processes, and `Rattle.eval.specs.Lemmas.LaterRun` its uses.

| Name | Says |
|---|---|
| `look`, `Rule R A` | What a relation `R` needs: it is a preorder, it holds where the version, the bindings and the running module stay, and where only the version moves, and it holds of the four writers a statement uses (`module_assign`, `module_declare`, `module_define_const`, `module_set_kind`), for the names that `A` allows in a module. |
| `StmtOk`, `CallOk`, `Names`, `FunctionOk`, `AnyHere` | What a statement can bind from a machine, allowed by `A`: the name in its text, a call's module and symbol, the function of Base's that a method declared for an import makes first, and for a struct filled any name of the running module. |
| `rule-s_step`, `rule-step` | A statement's step is in `R`; and with its telling, the callee it enters or the question it asks, its value's delivery and a throw caught. |
| `BodyOk`, `BodiesOk`, `rule-run` | **So is a run**, from any statement, at every end. `BodyOk` asks `StmtOk` at every machine whose running module is the body's, not only at those that the run reaches: a call of a callee from an `ssa` value needs an `A` that allows every name, as `run-later` has. |
| `run-later`, `run-past`, `start-dated`, `start-opened` | A run ends in a `Later` process, and a `Past` one, whatever its code; a new process (`pr.start`) is one to start from. |
| `run-equal` | `EqualReadings`'s `EqualAt` for the two sides of a run. |

## Exported lemmas (`lemmas/OneName.antt`, `lemmas/Unread.antt` and what they stand on, #4386)

A program's run leaves the name `x` as it was in Main and in each user module, where no value in it is a module and no
statement writes `x` itself. Without a module value no call can bind a name, whatever its callee is, so only the text of
the code and of the bodies counts.

The premises are asked of the start and of the code, and a check computes them (`src/module_free.rt`). A body that reads
a module is refused, as nine of the prelude's 171 are. A run that never enters one doesn't depend on it, so the theorem
asks that the run with those bodies shut doesn't end in `unsupported`. A statement at top level may declare other names
(`y = 1`, whose code reads `Main` for `Core.declare_global(Main, :y, true)`), if nothing else reads the module's place.

Not answered: `m = Main`, which hands the module on; a struct that names itself (`fill_struct`); a program that itself
ends in `unsupported`.

| Name | Says |
|---|---|
| `program-stays`, `statement-stays` (`Unread`) | **A program's statements leave `x`**, through any binding whose replies hold no module, each statement with the bodies that lowering has made so far. lower's `never_binds` decides it for a program. |
| `process-fit`, `clean-fit`, `spares-holders` | From the check to the walk: a valid process and a valid code that pass it are valid with no module, and none of `holders` is a builtin's name. |
| `Stays` (`OneName`) | What is left as it was: the binding of `x` in each module but Base, partitions and value, and what the modules in use offer of it, unless one of them passes on another name as `x` (`import A: y as x`; `Sources` in `BindingRules`), which the run may set. |
| `run-stays`, `name-stays` | A body's run, and a statement at top level, all clean. |
| `never-entered` (`NeverEntered`) | **A run that never enters a body doesn't depend on it**: for any set of bodies, through any binding, a run with those bodies shut that doesn't end in `unsupported` is the run with the real ones, process and binding included. `never-entered-machine` is the same of the machine's run. |
| `top-free` (`Declaring`), `top-stays` (`Unread`) | A statement at top level that may declare other names, over clean bodies: a relation that each kind of statement keeps holds of the run. Its places that hold a module are read by the declaration alone (`Wiped`: a run doesn't see a place that its code doesn't read). |
| `reading-stays` | In a run that also declares nothing, a reading made before it ends where it did, or its name has a partition that rc2 backdates (R4126). |
| `rule-free` (`ModuleFree`) | **A relation that every clean statement keeps holds of the run**: `GlobalRun`'s walk joined with `ValidRun`'s, so that a statement is asked only at the machines that the run reaches. |
| `Leaves`, `leaves-rule`, `frame-rule`, `record-rule` (`BindingRules`) | The relations: one name in one place, the bindings where nothing is declared, and the record of a module. |
| `Allowed`, `anything`, `no_modules` (`ValidNames`) | What the walk of `ValidRun` allows of modules: any, or none but under the names given. |

## Exported lemmas (`lemmas/Updates.antt`, `lemmas/Replaced.antt`, `lemmas/Intervals.antt`, #4566)

**What can an update of some method bodies change in a program's run?** The program runs once with the bodies `xs` and once
with the bodies `ys`, which differ where `changed` says so and keep each body's head: its number of arguments, their names,
and where the method stands. Nothing is assumed of the bodies: they may loop, throw, print and call each other.

| Name | Says |
|---|---|
| `updated-s_step` (`Updates`) | A statement does the same under both versions, or it enters a changed body, and then it enters that body under both, with the same arguments and the same process. |
| `updated-move`, `unmet-moves`, `first-met` | The same of a move of the machine, of any number of them, and of the first time that a changed body is entered. |
| `unmet` (`Replaced`) | **A run that enters no changed body ends the same under both**: the answer or error, the machine and the binding's state, through any binding. |
| `replaced` | **Where a run enters changed bodies, it is enough that each such call comes out alike** (`Mends`): then the whole runs end the same. |
| `mends-silent` | Two intervals with one end, one for each body, show that a call comes out alike. |
| `join`, `split`, `same-road`, `rounds` (`Intervals`) | Intervals of the machine's moves: joined, split at any count, compared, and repeated by a loop. |

## Exported lemmas (`lemmas/FileUpdates.antt`, `lemmas/PlacesApart.antt`, `lemmas/PlacesBodies.antt`, `lemmas/PlacesRun.antt`, #4566)

**An update of a real file.** An edit moves the methods below it to other lines, and may call a parameter otherwise. A run
looks at a method's place only when no method fits a call, or several fit equally well: then the error lists the candidates with
their places, and after an ambiguous call with their parameters' names too. `apart` takes just that out of an error, and "the
same but for places" below means: the same once `apart` has been applied to the final error and to the errors being handled.

| Name | Says |
|---|---|
| `alike-s_step` (`PlacesApart`) | From two machines that are the same but for places, each statement goes the same way. |
| `near-s_step` (`PlacesBodies`) | A statement does the same but for places with any other bodies of the same faces: as many arguments, slots and statements. |
| `turn-apart`, `placed-run` (`PlacesRun`) | One turn of the machine, and a whole run, don't depend on the places of the methods, but for places in errors. |
| `file-unmet` (`FileUpdates`) | **A run that enters no changed body ends the same but for places**, wherever the unchanged methods stand now. |
| `file-replaced`, `file-silent` | **Where a run enters changed bodies, it is enough that each such call comes out alike** but for places; two intervals, one for each body, show it. |
| `same-value`, `same-error` | What that means for a person: a value is the same value, and an error that lists no methods (`lists_places`) is the same error. |

A changed body has to take as many arguments as before, each with a name (`shape`); the names may be others. The code
names a parameter without a name, and a destructured one as in `f((a, b))`, by its byte offset, so an unchanged method that has one counts as changed once it moves.

## Exported lemmas (`lemmas/Worlds.antt`, #3540, layer B3)

The order-only binding can't tell a run's versions from the run's versions renamed:
`Rattle.eval.specs.Lemmas.Worlds`, in the shape `s_run_with-rn` takes.

| Name | Says |
|---|---|
| `has-rn`, `seen-rn`, `rank-rn` | A strictly increasing `σ` keeps whether a version was asked, the versions asked (renamed) and every rank. |
| `Unversioned`, `refuse-unversioned` | A binding that throws no versioned exception, so each reply is its own renaming; the refusing binding is one. |
| `Ren`, `ren-start`, `ranking-blind`, `with_worlds-tell`, `with_worlds-blind`, `ranked_refusing-blind` | **Blind:** `Blind σ (with_worlds fa) (Ren σ)` given `StrictMono σ` and `Unversioned σ fa.0`, where `Ren σ x y` is `y.0 ≡ map σ x.0` (the versions asked) and `y.1 ≡ x.1` (the binding's state); no version asked is related to itself. |
| `ranking-pointer`, `ranking-unbound`, `ranking-keeps`, `ranking-fits` | The ranking binding keeps each law of `Foreign` its binding keeps (the tests' `Ranking`'s ghost members). |

## Exported lemmas (`lemmas/WorldAgeEquivalent.antt`, #3540, layer B4)

A program's run and its copy with versions renamed are alike under the order-only binding:
`Rattle.eval.specs.Lemmas.WorldAgeEquivalent`, A4c's run law with B3's blind binding, through the recording.
Hypotheses: A4c's (`StrictMono`, an `aged` store, `TailShift` at the start, room at the original run's last
process) and B3's (the wrapped binding is `Unversioned`). Reval's law is `lower`'s `trees-ranked-alike`
(`proofs/TreesRenaming.antt`); the tree evaluator's is `lower`'s `eval-ranked-alike` (`proofs/EvalAgrees.antt`).

| Name | Says |
|---|---|
| `Logged`, `ranking-unversioned`, `recorded-ask`, `recorded-tell`, `recorded-blind` | **Blind through the recording:** a binding `Blind σ` up to `R` whose replies are their own renaming is, recorded, `Blind σ` up to `Logged ρ R`: `R` on its state, and the renamed run's log the original's renamed (`rename_exchange`: a world ask's version, the same replies). |
| `ranked-rename`, `ranked-alike` | **The law:** `rename ρ (run_of fuel ci p (ranked k)) ≡ run_of fuel ci (rn σ p) (ranked k)`, so the two are `Alike`. |
| `refusing_from`, `ranked_refusing-alike` | With the refusing binding inside (the tests' `Ranking`), B3's premise holds. |

## Exported lemmas (`lemmas/Identity.antt`, #3909, layer E6a of #3687)

`===` can't tell two values from the two with their heap handles renamed by an injective map:
`Rattle.eval.specs.Lemmas.Identity`. The map is any function on handles; its action on a value is
`specs/HandleMap.antt`'s `cn_value` (a mutable instance's cell and a pointer's, inside tuples and instances too), a
monoid action (`cn_value-id`, `cn_value-then`).

| Name | Says |
|---|---|
| `Injective`, `mono-injective` | A map that sends no two handles to one; a strictly increasing map (facts' `StrictMono`) is one. |
| `identical-cn`, `identical_all-cn` | **The law:** `identical (cn_value ρ a) (cn_value ρ b) ≡ identical a b`, for an injective `ρ` and any two values; the same for two lists of fields. |
| `same-cn`, `same-cn-back` | So `===` holds of the two renamed exactly when it holds of the two. |
| `egal-identical`, `egal-cn` | A call of the builtin `===` on two values answers by `identical`, refusing none, so it answers alike on the two renamed. |
| `injective-of` | The converse: a map that keeps every answer of `===` is injective. |

## Exported lemmas (`lemmas/Ranges.antt`, #4068)

What a range's slices and ends hold, counted in the integers: `Rattle.eval.specs.Lemmas.Ranges`. `length` of a range is a
word that wraps, so no spec may use it as a count; `b.range_count` is the count.

| Lemma | Says |
|---|---|
| `range_count-signed` | The count of a range that isn't empty is `last - first + 1` of its signed ends. |
| `cut-count` | A range that `first(r, m)` or `last(r, m)` answers has `min(m, count of r)` elements. |
| `slice-count`, `empty-slice` | `r[c:d]` has `d - c + 1` elements if the length of `r` is an `Int64`, and none for an empty `c:d`. |
| `first-starts`, `last-ends` | A slice from position 1 starts where `r` does, and one to the last position ends where `r` does. |
| `element-at`, `element-at-int` | `r[k]` for `k` from 1 to the count is `ok` of one word, whatever integer type `k` has but `Bool` (#4451). |
| `element-signed` | That word stands for `first + k - 1` in the integers. |

## Exported lemmas (`lemmas/Aged.antt`, `lemmas/AgedRun.antt`, #3375)

World age's run invariant: `Rattle.eval.specs.Lemmas.Aged` and `.AgedRun`. `aged` of a store: every range
starts at or before its version and the table is in order of first versions; `mok` of a machine adds its
frame's handle (and open handlers' worlds) at most `newest`; `sok` of a state adds each suspended caller's.

| Name | Says |
|---|---|
| `Ok`, `Kept`, `Grow`, `keeps-bind`, `keeps-zoom`, `PKeeps`, `kept-grow-of` | A machine action keeps the invariant at a version no older; the rules that compose it; a kept outcome's `Grow`. |
| `run_builtin-keeps`, `store_typed-up`, `assign-ok`, `set_kind-ok`, `aged-defs` | Every builtin's process action, and every binding write, keeps the store aged (each writes whole partitions; the table changes only by a definition). |
| `ok-s_step`, `ok-local_step`, `ok-s_call` | Every statement of eval's machine keeps it. |
| `move-ok`, `serve-ok`, `turn-ok`, `moved_ok` | So does every move, served request and turn: the next state (`sok`), or the stopped machine (`mok`), at a version no older. |
| `s_go-ok`, `s_run_with-ok`, `start-ok`, `start-aged` | So the run: from a state that holds it, the last machine does; a run's first state does, and `start`'s store is aged. |

## Exported lemmas (`lemmas/WriteBack.antt`, #3378)

A foreign call's write-back (ADR 0010, cases 0004 and 0007): `Rattle.eval.specs.Lemmas.WriteBack`. Every lemma holds for any codec.

| Name | Says |
|---|---|
| `taken-frame`, `write_back-frame` | The frame rule: a reply taken, of any kind, changes no heap cell its request's buffers don't name (`fx.named`). |
| `taken-length`, `write_back-length` | A reply taken keeps the heap's length: a write-back allocates nothing. |
| `frame-cell`, `frame-decoded`, `length-cell`, `length-decoded`, `unnamed-head`, `unnamed-tail`, `ne-of-eqb`, `wrote-heap` | The steps: one buffer, given the rule for the rest. |

## Exported lemmas (`lemmas/HeapRun.antt`, #2881)

The heap's length, kept by every statement: `Rattle.eval.specs.Lemmas.HeapRun` (#2881, option A). Between allocations it is a value of the machine that no other statement moves, so a counter that allocation alone advances can be read off it. The walk is `Plain.antt`'s, statement by statement.

| Lemma | Says |
|---|---|
| `keeps-s_step` | Every statement's step keeps the heap's length (`Keeps`, of `heap_len`): a mutable `new` asks the binding for its cell, which `grant` pushes. |
| `keeps-deliver` | A delivery keeps it. |
| `keeps-answered` | A foreign call's answer (`ask_call`) keeps it, whatever the binding and its reply (`WriteBack`'s `taken-length`). |
| `run_builtin-heap`, `call_process-heap` | A builtin keeps it: a module's change keeps the heap (`PHeap`), and a write into a cell keeps its length (`setfield-heap`, `swapfield-heap`, `replacefield-heap`, `pointerset-heap`). |
| `module_assign-heap`, `module_declare-heap`, `module_define_const-heap`, `module_set_kind-heap`, `cur_declare_const-heap`, `cur_define_const-heap`, `type_const-heap`, `typed_store_p-heap`, `printed-heap`, `bump-heap` | The process's writers that leave the heap as it was. |
| `keeps-bind`, `keeps-each`, `keeps-cond`, `keeps-step`, `keeps-ready`, `keeps-plain` | A sequence keeps it when its parts do. |

## Exported lemmas (`lemmas/FrameRun.antt`, #3911)

The frame's version (`frame_at`), kept by a statement's step: `Rattle.eval.specs.Lemmas.FrameRun`, the step lemmas for E2's `world_stable`. A step moves it in two places only: `latestworld`, and an assignment to a global that makes a binding (`after_bind`, #2876). The walk is `Plain.antt`'s, statement by statement, and it is about the version, the slots and the statements' values together (`Still`, #4036).

| Lemma | Says |
|---|---|
| `still-s_rhs` | The right side of an assignment keeps the version, every slot and every value. |
| `apart-s_step`, `apart-put` | The step of statement `j`, when it is no assignment, `newvar` or `latestworld` (`leaves_slots`), keeps the version, every slot and every value but its own (`Apart j`). |
| `stable-s_step` | The step of a statement that is `frame_only` keeps the frame's version (`Stable`, of `frame_at`). Such a statement is no `latestworld` and assigns no global; `enter` and `leave` are included. |
| `stable-deliver`, `stable-replied` | A value delivered to a destination in the frame (`local_dest`: a statement's value or a slot, `local_target`) keeps it. |
| `stable-bind`, `stable-each`, `stable-cond`, `stable-step`, `stable-ready`, `stable-plain` | A sequence keeps it when its parts do. |

## Exported lemmas (`lemmas/Entered.antt`, `lemmas/Straight.antt`, #4036)

What a body can be entered with, and where a step goes on: `Rattle.eval.specs.Lemmas.Entered` and `Lemmas.Straight`.

| Lemma | Says |
|---|---|
| `entered-s_step` | What holds of every frame that `s_apply` makes, holds of every frame that a statement's call enters: no other step makes one. |
| `fresh-s_step` | A callee starts with no handler of its own. |
| `straight-s_step`, `straight-step_with` | A statement but `goto`, `gotoifnot` and `return` (`goes_on`) goes on to the next or throws, also after its call or request. |

## Exported lemmas (`lemmas/Counting.antt`, `lemmas/CounterRun.antt`, #2881)

Allocation by counting: `Rattle.eval.specs.Lemmas.Counting` and `…CounterRun`. The refusing binding's counter tracks the heap's length: the roots start it there (`alone`, `heap_end`), `grant` takes a handle only at the heap's end, and so a granted cell moves both by one.

| Lemma | Says |
|---|---|
| `count-keeps`, `count-alloc` | Counting refuses nothing, so it changes nothing a refusal would; it answers with a handle or out of memory. |
| `resolve_in-fits`, `resolve_in-given` | An integer among some regions is a cell's place or none, never a refusal. |
| `counted-pointer`, `counted-unbound`, `counted-keeps`, `counted-fits` | A model counting beside its calls' model keeps each law its calls' model keeps (cli's bindings cite them). |
| `hold-answered` | What a step asks, answered by the refusing binding, keeps the counter at the heap's length (`Tracks`, `Holds`). |
| `track-runner`, `run_from_with-tracks`, `eval_ir_under-tracks`, `eval_ir_in_under-tracks` | So does the recursion, at every depth and fuel: a run from the heap's length ends with its counter at the heap's length (lowering's chain carries it from one statement to the next). |
| `turn-tracks`, `s_listen_with-tracks`, `serve-tracks` | So do the machine's turns, and its turns up to a pause. |
| `move_plain-heap`, `moved-heap`, `raise-heap`, `unwind-heap`, `under-heap`, `returned_to-heap`, `catch-heap` | A move with the machine's step alone keeps the heap's length. |
| `hold-step_with`, `hold-run_control`, `hold-run_called`, `hold-caught`, `hold-run_from_with`, `hold-bind`, `hold-step`, `hold-on_m`, `grant-heap` | The steps. |

## Exported lemmas (`lemmas/Codec.antt`, #3378, #3517)

The codec's round trip (ADR 0010, case 0007), for a padded cell too: `Rattle.eval.specs.Lemmas.Codec`. A cell's fields fit when each is a primitive bits value of its declared type (`fits_all`: `Int64`, `Float64` that binary64 holds, `Bool`, `Char`, the other fixed-width integers, each in range).

| Lemma | Says |
|---|---|
| `decode-encode` | A cell whose fields fit is read back by `decode` from its bytes (`encode`) as itself. |
| `encode-some` | Such a cell has bytes, when its declaration's fields have a layout (`types`' `fields_layout`) and each field's layout has the size the codec reads (`Sized`). |
| `read-write`, `write-prefix`, `write-length`, `write-cons`, `field_bytes-fits`, `fits-facts` | The steps: the fields written at their offsets are read back one by one; the bytes keep what was written before, and are the layout's size; one field's bytes, word and bounds. |
| `write-laid` | Fields at offsets that `types`' `lays` holds of are written: none begins before the last has ended. |
| `le-le_bytes`, `length-le_bytes` | Bytes written little-endian (`hs.le_bytes`) read back (`hs.le`) as the word, at any offset. |

## Exported lemmas (`lemmas/Versions.antt`, #4418)

A program with versions of its bodies, each entered where a check says so, does the same as without them.

| Name | Says |
|---|---|
| `Right` | What a version owes: where the check enters it, the machine ends from there as it does from the state as it was (result, process, binding state), or that run was cut at a limit. Both runs are the plain machine's, so a pass proves its version without a word about other versions. What counts as a limit is a parameter. |
| `versions-same` | **Then a run that asks before every turn, if it ends (`versions-end`), ends as `s_run_with` does, or that one was cut at a limit.** The check is any function of the state, so one asked in fewer places is covered. |
| `RightBy`, `versions-by` | The same for any reflexive and transitive order between ends, such as "equal, or the plain run was cut and told no more than this one": what a version that may go on where its body is cut has to prove. |
| `versions-end` | It ends, if some measure falls with each turn from the state that the check gives. |
| `no-versions` | With a check that never enters, it is `s_run_with`. |
| `turn-within`, `start-within` | A machine whose frames are in the run's code and the program's bodies stays there, and a run starts there. So no call gets to a version, whatever methods a program defines. |

The backtrace where the machine stops isn't compared: in a version it names the version's number.

## Exported lemmas (`lemmas/VersionsRun.antt`, #4418)

The same run as a driver makes it, one turn at a time, its events told as they happen: what `versions::s_run_versions` needs.

| Name | Says |
|---|---|
| `on-same` | With versions that are `Right`, and a measure that falls with every turn (`Falls`), the run from a state in the program's own code (`Within`) ends with the machine's result, process and binding state, or that one was cut at a limit. |
| `entered-falls` | `weight` falls with every turn, whatever the versions, for a check that keeps it. |
| `never-run`, `never-falls` | With the empty table it is `s_run_with`, and `weight` falls. |
| `on-going`, `on-stopped`, `on-start`, `on-hushed`, `over-hushed` | The loop's steps: a turn that goes on leaves the run from its state, the events told so far before it, and one that stops ends it. |
| `versions_run-after`, `entered-after`, `entered-quiet` | Events before the state's own stay before what the run leaves, for a check that is `Blind`. |
| `frame-in`, `frame-past`, `code-past` | A frame's code is the program's where the program has it, and past the end of its bodies a version's. |

## Exported lemmas (`lemmas/OwnTurn.antt`, `lemmas/AskTurn.antt`, `lemmas/TaskOrders.antt`, #4600)

Two tasks take turns on main's machine, over one process: which turns may change places, so that not every order of them has to
be tried. A turn is one statement. The header of `OwnTurn.antt` lists the turns that don't change places, with an example each.

| Name | Says |
|---|---|
| `own`, `own-turn` | **A task's own turn (a literal, a slot, a jump, a branch, a `return` into its own caller) does the same to the task in every process, and nothing to the process or the binding.** No call is one. |
| `own-swap`, `own-unseen` | So it may be done before or after any turn of the other task, which doesn't see whether it was done. |
| `own-locks-nothing` | Neither decides whether the other may go. |
| `own-first` | What some order reaches, if no own turn is left there, an order that takes own turns first reaches in as many turns. Nothing may hold an own turn back. |
| `Kind`, `free-first` | The same for any kind of turns, given what they look at, a test for them, and that a turn that the test accepts does the same wherever that is equal and changes nothing. The order's other turns have to leave it as it was (`Steady`). |
| `watched` | If the orders that take such turns first leave it as it was, every order does. |
| `onward`, `ask-turn`, `ask-swap` | **A turn that only asks the definitions (the read of a global, the start of a call whose types are all made) changes places with every turn of the other task that leaves definitions, bindings and types as they are**, whatever that turn does to objects, prints or asks of the binding. |
| `ask-unseen`, `ask-locks-nothing` | The other task doesn't see it, and neither decides whether the other may go. |
| `ask-first`, `ask-enough` | `own-first` with these turns beside the task's own, for programs that define nothing while the tasks run. It's enough to see that in the orders that are tried: compare `definitions` before and after each of their turns. |
| `calm-call` (`lemmas/CalmCall.antt`) | The start of a call that passes the test `call_asks` gives the same whatever objects there are, and changes only types and told events. |
| `OnCell`, `cells-swap`, `cells-lock-nothing` | Two turns that each look at and change at most one cell change places if the cells are two or neither turn writes, and neither decides whether the other may go. |
| `FieldTurn`, `fields-swap` | The same for Core's `getfield` and `setfield!` where they give a value and make no type. |
| `no-end-missed` (`lemmas/TaskOrders.antt`) | **Any number of tasks: each end that any order of their turns reaches is an end of an order that was tried, for every tree of tried orders that is a `Walk`.** An end is a state in which no task may go, so a deadlock is one. |
| `no-result-missed` | However a task ended in any order (a value, a throw, a refusal, no fuel), it ended so at an end that the tree finds. |
| `last-apart`, `fields-apart` | Two tests by which a program that walks the tree sees that two turns change places. |
| `Walk`, `no-order-missed`, `again` (`lemmas/AllOrders.antt`) | The same for tasks of any kind, given which turns are free to go first. A state that was walked from before needn't be walked from again. |

The first call of a method with arguments of given types makes the type of that call, so it doesn't only ask; the next such call
does (`lemmas/AskExample.antt`, on `f(2)`). Constructors, calls with keywords, `rethrow` and `isa` with a type that has type
variables don't pass the test either.

The header of `TaskOrders.antt` lists what a program that tries the orders has to check at each place, and what it may leave out.

The two tasks are two machines' states side by side. Main has no scheduler yet: when a task may go is a parameter (`Gate`).

## Exported lemmas (`lemmas/PassRelation.antt`, #3908)

What a pass has to preserve is `specs/PassRelation.antt`'s `Passes p s A B`, from one top-level statement and its start to
what the pass makes of them: `Rattle.eval.specs.Lemmas.PassRelation` has its first programs. The output sees and tells the
same as the input, with fewer cells, and leaves the same process behind, all up to a map of cells' and types' numbers
(`specs/ProcessShift.antt`). It may take more steps. It nests no deeper where the input ends, and up to what the input told;
where the input runs on and tells nothing more, that isn't said yet (#4012). The relation speaks only of runs in which every
allocation was granted: a program may catch a failed one once it throws (#3601), and a pass that drops the cell drops the
error too.

| Name | Says |
|---|---|
| `dead-cell`, `dead-call`, `dead-try` | `C(1); 7` to `7`; `f(); 7` to `7`; `try f() catch end; 7` to `f(); 7`: each is a pass, at every depth and fuel and under every binding of `Host`. |
| `swapped-types` | So is a dropped `typeof((1,))`, after which two types are made in the other order. |
| `call-kept`, `print-kept`, `print-before-loop`, `no-new-cell`, `no-deeper` | Refused in what the outside sees: a foreign call or a print dropped, also before a loop that never ends; a cell added; a call added, which overflows at the last depth. |
| `global-kept`, `field-kept` | Refused in what is left behind: a global's write dropped, another field in a new cell. |
| `old-cell`, `held-cell`, `two-cells` | Refused in the numbers: one old cell for another, a cell dropped that the program ends with, two cells made one. |
| `first_asked`, `address-same`, `by_number`, `address-moves` | A binding of `Host` that numbers addresses in the order in which they're asked: an address after a dead cell is the same without that cell. Under `by_number`, which makes it from the cell's number, it isn't. |
| `refused-kept`, `held-needed` | A refused cell isn't a dropped one; without `Held` no pass could drop a cell. |
| `Quick`, `quick-passes`, `passes-quick` | `Passes` between two programs from one start, from runs that compute and back. |

## How it is checked

- **Tests:** in the package [`tests/`](tests/README.md) (#3266), proved on this crate's contracts
  alone; `bazel test //crates/verne/eval/tests:eval_tests_test`.
- **Proofs:** every function is proved equal to its spec.
  - `builtins`: `apply`'s fold is proved in `proofs/Builtins.antt`, and the rest by the tactic.
  - The builtins' table (#350): `proofs/TableSound.antt`'s `table-sound`, generated from
    `builtins.tsv` with one proof per row (#1766), proves each entry's facts from the spec: its name
    gives its operation (no earlier entry shadows it), it prints nothing unless
    marked, and `tuple`, `print` and `println` never throw. Three planted bugs were refused (`print`
    marked as printing nothing, `length` as never throwing, an alias given another operation).
    `first(r, n)` and `last(r, n)` of a range are ranges, or an `OverflowError` where the length of `r` is no
    `Int64` (#4068: `length_overflow`, `range_slice`), and `v[]` and `v[i, j, ...]` take
    trailing `1` indices as Julia's arrays do (#405: `end_two`, `cut`, `index_many`, `all_int`,
    `all_one`, `all_integer`); five planted bugs were refused, and 35 hand-picked programs agree with
    Julia 1.14.
    Each entry's arity is proved too: fewer arguments than its `min`, or more than its `max`, throw.
    Five planted wrong ranges were refused (`-` of at most one, `!` of two, `+` of at most two,
    `getindex` of one, `iterate` of two); 16 of 19 arity edges agree with Julia 1.14, and the
    three that don't are the builtins' own differences (#405). The proofs are generated from the
    table, one per entry.
    The name a `MethodError` is raised under (#708) is the name the builtin was called by:
    `proofs/Named.antt`'s `call-named`, and `binary-named` for a step of a fold. So `fill` names the
    error by its operation alone (`canon`), and no list of aliases is kept beside the table.
  - `text` (#2120): `rep`'s and `has_char`'s loops count what they have seen as the spec's
    `rep` and `char_upto`, and `find_char`'s and `find_bytes`' leave what is left to look
    at as `char_from` and `bytes_from`, `reverse`'s keeps what it wrote before the rest (`rev_upto`), and
    `no_zero`'s and `pad_rem`'s read what is left, and `escape_str`'s keeps what it wrote before the rest
    escaped, as syntax's `repr_invalid` (`proofs/Invariants.antt`); `proofs/TextSearch.antt` has each
    step (`char_upto-step`, `char_from-step`, `bytes_from-step`, `bytes_down-step`, `rev_upto-step`,
    `pad_rem_from-step`, `escape_str-step`, `escape_str-dollar`, `unesc_go-step`, and `unesc_go-none` for
    the refused escape's `ArgumentError`, #2341) and `str_slice`'s bytes; the rest is the tactic's
    (`unesc_one` entire). `zero_fill` is unfoldable, so `pad`'s proof leaves `show_elem` folded;
    `proofs/Builtins.antt` proves it.
  - `eval`: the mutual recursion's sizes are in `proofs/Invariants.antt`. `bind`'s loop and `eval`'s fuel step are proved in `proofs/Eval.antt`, and the rest by the tactic.
  - `process`: `assign`'s loop is proved in `proofs/Process.antt`, and `define_const`'s as it.
  - `define` (#654): its loops' steps in `proofs/Define.antt`; the rest by the tactic.
  - Dispatch's leaf cache in `Defs` (#352): `proofs/Cache.antt` keeps the invariant `fresh` (`CacheOk`) wherever the store, the declarations or the table change: a cache that was emptied holds (`fresh-empty`, by dispatch's `empty-ok`); one kept across a step that added nothing holds, since the store, the declarations and the open store are as they were (`fresh-kept`, by types' `lookup_tuple-same` and `typeof_in-same` for a lookup; `grown-none`, by its `…-prefix` lemmas, for a union, `Type{T}`, a closed left side of `<:` and a named tuple's type, and `instantiate-kept` and `struct-kept` for an instance of a type name that was there, `Vector{Int}` or `P{Int}`, #1175); a call through it (`dispatch_through`, from `s_apply`, the dispatch both evaluators share, #921) keeps it and gets the search's answer (`keeps-through`, `through-search`); `statics_d` takes the static parameters it holds, and holds them where solving added no type (`held-solved`, `hold-ok`, #4643). A planted bug (a grown store keeping its cache) was refused.
  - Calls (#654): one step, two drivers (#921): the recursion's step (`step_to`) is the machine's `s_step`, then `run_body_to` for a push, proved through `step-factor` (`lemmas/Machine.antt`: `step_with` is `s_step` then `run_control`). `s_apply`'s early returns are the tactic's since dispatch goes through the cache (#352); `proofs/Calls.antt` has `runner-pos` and `callee-runs` (a body run with depth left is `run_from_with` one level down, from its entry frame), the body's lookup (`body_at-pos`) and the machine's callee frame. The recursion runs through both bindings (#921, #3370): `proofs/Hear.antt` answers `run_traced_to`, `step_to`, `run_body_to` and `tell_trace` (each step's events are told as it ends, through `Went` and the recursion's blindness to its trace, `lemmas/Telling.antt`, `lemmas/Trace.antt`), and the roots that hear (`eval_ir_with`, `eval_ir_in_with`, `run_from`, `eval_ir_in`) through a binding that writes every event (`lemmas/Hearing.antt`, `hear_all-append`, `quiet_m-after`). The recursion's sizes are in `proofs/Invariants.antt`. Seven planted bugs were refused before this split (the callee's world, the function's slot, a call out of fuel as `Unsupported`, the caller's process not given back, an overflow one level early, and two false lemmas).
  - A printed float reads back as itself (#322): `proofs/FloatText.antt`'s `prints-back` proves that `float_lit` of `scaled` of `layout d kk`, for the shortest digits of a positive finite float `b`, is `b`. It reads each of `layout`'s four shapes (`exact-small`, `exact-big`, `exact-mid`, `exact-sci`, through `read-number` and `scaled-number`) as `d × 10^(kk - 400)`, and then uses base's `reads-back`.
  - `eval_ir`: `proofs/EvalIr.antt` proves that reading the arguments leaves the machine as it was
    (`reads-keep`), a run with fuel left is a step (`run_from-suc`), and a statement past the code
    is none (`stmt_at-past`); the loops' invariants are in `proofs/Invariants.antt`. Seven planted
    bugs were refused (a branch's sense, a statement's value one place off, a call's print dropped,
    a step skipping a statement, Base's names read as Main's, assignment to any global, and a
    one-byte print dropped).
- **Tests of user modules** (#2353): `tests/src/modules_tests.rt` checks the table and the builtins on it against
  rc1's answers for `module M; module N; end; end`: reads, `isdefined`, `isconst`, `parentmodule`, `nameof`,
  `fullname`, and assignment through a module with its errors.
- **Tests of `eval_ir`** (with `expect`: `Run`, `Event`, `Stream` and `BindingKind` have `PartialEq` and
  `Show`): `tests/src/eval_ir_tests.rt` embeds and runs hand-built `CodeInfo` shaped as Julia lowers
  M5's forms: a global set and printed, a loop over slots, an undefined slot and an unbound global
  (`UndefVarError`), a non-`Bool` condition (`TypeError`), a print before an exception (both
  events, in order), and an endless loop (out of fuel). `eval_ir ∘ embed ∘ lower` against the
  tree evaluator is `lower`'s property `lowers_as_evaluated` (#335).
- **Planted bugs in `eval`:** eight were refused:
  - a chain's operands in order (no hoisting);
  - `||` evaluating its right side after `true`;
  - a global's new value not stored;
  - `nothing` misspelt;
  - `-9223372036854775808` refused;
  - statements giving the first value;
  - fuel not spent;
  - a chain's operator dropped.
- **Planted bugs in `builtins`:** five were refused:
  - `rem` of two `Bool`s giving the left;
  - `+(true)` staying a `Bool`;
  - `<=` as `<`;
  - three arguments allowed to `==`;
  - `≤` named as `<`.
- **Tuples' builtins** (#378): `tuple`, `length`, `getindex` and tuple `==` are proved equal to
  `specs/Builtins.antt` (`proofs/Tuples.antt`). `call` and `printed` are `unfoldable` in the spec:
  with three more operations, `grind` lost its way in `op_of`'s chain wherever it unfolded them, so
  `eval_ir` reasons through `invoke-machine` and `call_m-machine` (what a call leaves of the machine
  hangs only on what it printed), and `call`'s own answers say `unfolding`. Six planted bugs were
  refused (the last element out of range, `length(nothing)` as 0, tuples of different lengths
  `==`, a number's index past 1 throwing `TypeError`, `tuple` dropping arguments, and a false lemma
  on two-element lists). `tests/src/builtins_tests.rt` checks each against Julia 1.14's answers.
- **`Core` callees** (#378): `eval_ir` takes a global of `Core` as a builtin's name too, as it does
  `Base`'s, so lowering's `Core.tuple` is the `tuple` builtin.
- **Ranges and `iterate`** (#338): `a:b` (an empty range's last made `a - 1`; two `Bool`s, a float
  end or a step aren't supported yet), `first`, `last`, `length` (wrapping, as Julia's), `getindex`
  (an `Int64` position only: another kind is Julia's `ArgumentError`, `invalid index: 2.0 of type Float64`, `b.not_index`, #2341), `==` (every empty
  range equal), printing (`1:3`), and `iterate` of a range (the state ends it only at its last, as
  Julia's), a tuple (by position) and a number (once). `indexed_iterate` of anything but a tuple goes
  through `iterate`, its end a `BoundsError`. Proved equal to the spec; seven planted bugs refused;
  29 hand-picked programs agree with Julia, and `tests/src/builtins_tests.rt` checks each case.
- **Values that are no numbers** (#2057): a number indexes and iterates as its own one element, and a
  struct's instance, a symbol, a type and a function did too: `for x in N()` ran once, and `Int[]`
  was `Int`. `call_full` now gives those Julia's `MethodError` before the operation runs
  (`no_scalar`), and refuses what Julia answers and the table can't (`kind_refusing`); `r[]` is a
  range's only element. Both are written operation first, so `lower`'s proofs still compute a call
  by its name alone. The difference test's `call` generator draws these kinds and names (below), and
  `values_that_are_no_numbers_do_not_iterate_or_index` checks each case.
- **Destructuring's builtins** (#378): `getfield` and `indexed_iterate` are proved equal to the spec
  (`field_of`, `iterate_at`, `iterate_of`); `element`'s `found` clause bounds the next position, so
  `k + 1` can't overflow. Four planted bugs were refused (the position not advanced, a number's pair
  reversed, a non-`Int` field position as `BoundsError`, a state taken as the first call), and
  `tests/src/builtins_tests.rt` checks each case against Julia 1.14.
- **Printing instances** (#740): `print_value` writes a struct's instance as Julia does, its name then
  its fields as a tuple, `Q(1, 2.0)`, `E()`, but one field without the tuple's comma, `P(1)`;
  `==` on instances is `===`, Julia's default. Tests: `instances_print_and_compare_as_julia_does`.
- **Printing tuples** (#378): `print_value` writes a tuple as Julia does, `()`, `(1,)` or
  `(1, 2.0)`, recursing on its elements by `base`'s `size` (`proofs/Tuples.antt`: `elems-next`, one
  more element, and `close-of_list`). Three planted bugs were refused (`(1,)`'s comma after two
  elements, `,` without its space, and `close` without the comma in the spec). `tests/src/builtins_tests.rt`
  checks `print` and `println` of tuples, nested and empty, against what Julia 1.14 prints.
- **The differential test:** [`tools/typescript/src/difftest.ts`](../../../tools/typescript/src/difftest.ts) `eval` calls each builtin through [`driver`](driver). It uses zero to three arguments of each type (numbers of every width, `nothing`, and since #2057 a symbol, a type, a tuple, a range, a struct's instance and a function), Int64 words near the edges, small divisors and shift counts, against Julia's `Base` functions ([`tools/julia/difftest/eval.jl`](../../../tools/julia/difftest/eval.jl)), including what they print. 80,000 cases on four seeds agree, and every call of one or two of those kinds with each builtin (39,000 calls, and 88,000 of three), with the regressions in [`tests/difftest/eval`](../../../tests/difftest/eval).
- **Float literals:** `tools/typescript/src/difftest.ts eval`'s `floatlit` runs `floatlit`'s literals against Julia's
  own values, bit for bit. These are decimal and hex literals at the edges of the range, ties below the least
  subnormal, and long mantissas. 30,000 agree, with 12 regressions. Three planted bugs in
  `float_lit` were refused.
- **The division focus** (#2166): one generated call in three is of a dividing builtin (`/` most often),
  most often of two integers of other widths and opposite signedness with small words. `/` of such a
  pair was wrong (`Int8(-70) / 0x02` was `93.0`), and independent draws met one about once in 12,000
  cases; with the focus, 2,000 cases draw that class 2 to 12 times (counted on 40 seeds).
- **Whole programs:** `tools/typescript/src/difftest.ts eval` also runs generated programs (`m4prog`) through `run`, against Julia's `include_string` in a fresh module whose `print` and `println` write to a buffer. The programs set globals, print, and use every builtin, chains, `&&`, `||` and `begin` blocks. 20,000 programs on four seeds agree, as do the regressions:
  - the chain order;
  - `&&` and `||` on non-`Bool`s;
  - typemin;
  - an empty program.

## Primitives and stand-ins

The maintainer's decision on #2065 (option 1, audited in #2725): the builtin table should hold what is
primitive in Julia, and nothing that Base writes in Julia. Each row of `builtins.tsv` is classed in
[`builtins_audit.tsv`](builtins_audit.tsv), generated against the reference Julia by
`bun tools/typescript/src/builtins_audit.ts`:

- a **primitive** is a Core builtin (`isa(f, Core.Builtin)`: `===`, `typeof`, `isa`, `getfield`,
  `tuple`, …) or an intrinsic (`Core.IntrinsicFunction`: `add_float`, …). rc1 has no Julia source for
  it, so the host must give it;
- a **stand-in** is a generic function whose methods rc1 defines in Julia (`+`, `print`, `parse`,
  `Int64(x)`, `TypeVar(:T)`). Its row lists the rc1 methods it stands for (`sources`, `file:line`
  under rc1's `share/julia`): those rc1 picks for calls on the values Verne has.

The policy:

- **New builtins are primitives.** A function Base defines in Julia comes from Base's source, through
  the prelude (`lower`'s `prelude/`, #2065), not from a new row.
- **A new stand-in needs a stated reason.** The audit's `reason` column, the one written by hand, says
  why the function can't come from Base's source yet, with the issue that would let it. A new stand-in's
  row is written with `?`, and the presubmit's check fails until it says why. The stand-ins held before
  the audit say `before #2725`.
- **A stand-in defers where the prelude has rc1's method:** it refuses, and `eval_ir` runs the method
  that dispatch finds in the prelude (`defers`, #4424; before, only after R1507). Where dispatch finds
  none that runs, the builtin's own refusal stands, so a program is refused, never answered wrongly.
- **A stand-in is retired** when Base's own source for it loads and passes the same conformance programs
  and difftests (#2748, the maintainer's decision B): its row leaves `builtins.tsv`, and the audit keeps
  it after the table's rows as `retired`, its reason naming the issue and the prelude's block. The name
  is then Base's own binding, which `eval_ir` and the machine run from the prelude, a call by its name (a
  comparison chain's link) too (`eval_ir::s_base`). The tree evaluators
  (`e.run`, and lower's `reval` in a run without bodies) run no method body, so there it refuses (R2500, a Base export Verne holds
  no value for; eval's driver writes a run's refusal as `refused`), and difftest eval loses the cases
  that called it: each retirement's PR records how many
  (#4507 gives them back: `e.run` is to make its calls as `reval` does since #2813). `!=`, `>`, `>=`, `≠` and `≥` were the first
  (#2730). The order of retirement is
  ranked by `bun tools/typescript/src/builtins_rank.ts` (posted on #2725; the first ones are sub-issues
  of #2065): first the stand-ins whose methods all lower and name no primitive Verne lacks, then by the
  `julia_tests` programs that call each and the Base functions it would load.

The class is checked twice: `builtins_audit.ts --check` (static, no Julia) fails when a row of
`builtins.tsv` has no class, is out of order, or is a stand-in with no reason; `generated.ts --check`
reruns the writer when `builtins.tsv`, the Julia script or the reference Julia changes (a keyed generator), and fails
when a class or a source is stale.

## Adding a builtin

What else changes when the table gains an operation (#794 item 5, from spill 023 and #740's ops 42 to 44;
one table since #1766):

- **The table** (`builtins.tsv`): one row at the end of its section (`op` rows before the intrinsics,
  `intrinsic` rows last), with its name, its facts (prints, nothrow, the least and most arguments) and
  its flags (`core` if it is Core's, `proc` if it reads the definitions, `nofn` if a program can't read
  its function, `kw` if Base's function has methods that take keywords, `fuzz` if eval's difftest
  driver should call it). An alias is a row of kind `=KEY`.
  Then `bun tools/typescript/src/builtins_table.ts` writes `src/ops.rt` (`OPS`, `canon`, `op_of`,
  `core_op`, `proc_op`, `kw_op`, `num_op`, `fn_op`, `is_intrinsic_op`), `specs/Ops.antt` (the spec's `table` and the
  same functions), `proofs/TableSound.antt` (each row's `Sound` proof and `table-sound`) and the
  driver's `driver/src/names.rt`; `generated.ts --check` holds them. Its operation's number is its
  place among its section's rows, never written by hand, and the file merges by rows.
- **Its class** (above): `bun tools/typescript/src/builtins_audit.ts` adds its row to
  `builtins_audit.tsv`. The new row also changes `src/ops.rt`, which `tools/julia/base_methods.jl` reads, so
  both keyed generators' keys go stale: `bun tools/typescript/src/generated.ts --regen tools/typescript/src/builtins_audit.ts tools/julia/base_methods.jl`
  reruns them under the 1 GB cap (about 11 minutes) and records their keys (`generated.ts --check` names
  the stale ones, #2774). A primitive needs nothing more; a stand-in needs its reason written.
- **Testing for it:** the generator gives each operation `is_KEY` (code `ops::is_KEY(o)`, spec
  `ops.is_KEY o`) and `OP_KEY`. Write those, never its number: a number in a test, even a named
  constant, becomes part of a proof goal's name (`if-o-eq36`), which moves when the numbers do; the
  predicate's goal is named by the key (`if-is_colon`).
- **The semantics:** its case in `specs/Builtins.antt`'s `call` and `src/builtins.rt`'s `call_inner`;
  a process operation's in `specs/Reflect.antt`'s `call_process` and `src/reflect.rt`, never in `call`.
- **The proofs:** `proofs/Named.antt` and `proofs/Tuples.antt` answer `call`'s new branch;
  `proofs/Builtins.antt` answers `add_fn_decls`' loop step (`fn_decls_from-step`), which the tactic
  stopped finding past 41 operations. A row whose facts the spec doesn't bear out fails in
  `TableSound.antt`.
- **An intrinsic** (#1539) has no declaration of its own: an `intrinsic` row, with its semantics in
  `intrinsic`; the generator adds its path's entry (`Core.Intrinsics.NAME`), what its value (#1607) is
  called by. Its profile difference, if any, goes in `interp_differs`. An integer intrinsic's semantics
  are `int_intrinsics`' (#2733), by its index from `add_int`; `intrinsic_arity` lists the ones of one
  argument, and `proofs/Table.antt`'s `intrinsic-names-agree` counts the intrinsics. Each row lengthens
  `op_of`'s table, which goals that reach it through `op_of` or `base_name` pay for: when the default tactic
  stops at one (#2733 met `sub_index`'s and `main_read`'s), answer it by its branches, as `proofs/Views.antt`
  and `proofs/Modules.antt` do.
- **What shifts:** each operation's function has a declaration (`fn_decls`), so a new one moves every
  program-defined declaration up by one: a test that writes a declaration's number must read it from
  `INTRINSIC_DECL` (`Core.IntrinsicFunction`, the last seeded), never a literal (spill 023).
- **What it reaches for free:** Base's names (`base_name` reads `op_of`), the function value and how it
  prints (`fn_of_op`, `shown`), and calls through values (`value_op`).
- **Observations:** update [the observer table](#who-can-tell-two-runs-apart) if a builtin or an eval-owned
  foreign call can distinguish runs that the existing rows treat alike. Give the new row a theorem, a test, or an open gap.
- **Checks:** a conformance program for the value and its calls, and the difftest operation that
  generates its calls (`difftest.ts eval call` for a pure builtin, `lower types` for a process one).

## Pitfalls

- **Julia doesn't evaluate a chain left to right.** In `a < b < c`, a compound `b` runs before
  `a` (lowering's `expand-compare-chain` puts it in a temporary). An atom `b` (a literal or a name)
  is read in place.
- **An `=` in a prefix call's arguments is a keyword argument in Julia,** even in parentheses:
  `xor(true, (x = false))` is a `MethodError`, and doesn't assign. `ast` marks it as `kw` (#307).
  The program generator keeps assignments out of call arguments.

- **In the Julia oracle, pass mixed arguments as a tuple, not an array:** `[-70, false]` promotes
  the `Bool` to an `Int64`, and `println` then prints `-700`.

## Exported lemmas (`lemmas/Reach.antt`, #1638)

What a run of one task can still reach (`specs/Reach.antt`): `Reach` over any heap of `specs/Heap.antt`, `Live` over today's list of cells. It's for a collector, for keeping many states, and for a bound
on live objects (#4604). The roots (`roots`) are the code's literals, the method bodies, the handles the host was given
(`given`, from the log that `recorded` keeps) and the state's frames, globals, pending request and trace; `Reach` is the least set with the
roots that is closed under the heap's references, and `Live` is that set for a state. `Rattle.eval.specs.Lemmas.Reach`, `.ReachHost`, `.ReachExamples`.

| Name | Says |
|---|---|
| `reach-least`, `reach-roots`, `reach-closed` | Marks that hold the roots and are closed under references hold everything reachable; the reachable cells are such marks. |
| `read-alike`, `closed-alike`, `field-alike` | An element read through a marked handle is the same in two heaps that are alike on the marked cells (`Alike`), and names marked cells. |
| `read-held`, `global-held` | The value of a slot, an `SSAValue`, a literal or a module's global names only cells that the roots name. |
| `write-closed`, `write-alike`, `put-closed`, `put-alike`, `add-closed`, `add-alike` | A write through a marked handle and a new cell keep marks closed and two heaps alike, if the value written, or the new cell's fields, name only marked cells. |
| `given-live`, `reply-live`, `frame-live` | What the host was given is live, and so is every cell a reply names, under a binding that keeps `NamesGiven` and whose answers don't change when it is told an event. |
| `counted-given`, `layout-keeps`, `layout-fails` | Today's numbered addresses keep `NamesGiven`, if the answer to a foreign call names only objects that this same call was given; the four laws of `specs/AddressLaws.antt` don't imply it. |
| `literal-only`, `nothing-live`, `host-only`, `brought-back` | A cell that only a literal names, and one that only the host still knows and gives back. |
