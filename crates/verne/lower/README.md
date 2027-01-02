# lower: lowering, from ast's Expr toward ir's CodeInfo

Lowering in JuliaLowering's order (#24, #102): desugaring to a small core, then scope resolution
(#334), then linearizing to [`ir`](../ir)'s `CodeInfo` (#335):
- `desugar(e)` gives [`ast`](../ast)'s `Expr` as the core tree that scope resolution reads, and
  `desugar_first(src)` parses a program and desugars its first statement, for tests and drivers;
- `scopes::resolve(known, core)` resolves one top-level expression as Julia 1.14 does in a file:
  its tree with each name bound (`Res`), each binding id's name, the names it warns about, and its
  first lowering error. A `global x` outside any method is `Core.declare_global(Main, :x, false)`
  where it stands, and a method's or closure's declarations come before its definition (`hoist`,
  #2525);
- `linearize::lower(names, res)` lowers a resolved expression to `ir`'s labelled linear form, which
  `ir::linear::renumber` makes `CodeInfo`; `lower_first(src)` does all four to a program's first
  statement, and `tree_run(src)` runs a program on `eval`'s tree evaluator, for tests and drivers
  that compare the two (`tree_run_on` and `reval_run_on` run it and `reval` under a binding that gives listed
  replies, #3844; `reval::reval_under` runs `reval` under a host's own bindings, which hear the process's events first, as the
  machine's do, #3852, and `reval::reval_calls` does so with a program's method bodies, #2813). These entries take a source of any length (#1209): past 2^60 bytes it
  doesn't parse, as `ast::from_source` says;
- `run::run_program_by(root, fuel, top)` and `run_program_at_by` run it by either evaluator (`eval`'s
  `Root`, #921): `Recursion`, which `run_program` and `run_program_at` use, or `Machine`, the callers as
  data. The contract is the same for both, as `eval` proves they agree; the driver's `mrun` runs the
  machine against Julia.
- `run::run_program(fuel, top)` runs a whole program through lowering, as Julia's `include` runs a
  file: each top-level statement in turn desugared, resolved with the globals that exist when it is
  reached, lowered, numbered, embedded as `XCode` and run by `eval_ir` (`run_one`), in the process the statements before
  it left. It ends (`Ended`) with the last value or the exception (recorded as `uncaught`, its types
  written as Main sees them then, eval's `seen::report_view`, #2844), at a
  lowering error (`LoweringError(e)`, with scope resolution's `Error`, for its text, #418; `lower_stmt`
  gives the `CodeInfo` or the error), or out of fuel. A statement's lowering warnings are `log` events
  in the trace, before it runs (`stmt_warns`, `logs_of`, #367), as Julia logs them when it lowers it.

Method bodies enter the process as `XCode`. A paused run keeps the embedded code for resumption.

**Use it when** you need a program's meaning past its syntax: what declares and assigns which
names, where scope blocks are, and the code that runs it.

**Not for** the syntax tree's own shape (use `ast`), or for running code (use `eval`).

## The core tree

`Core` (`specs/Desugar.antt`) keeps `Expr`'s spine (a head applied to its arguments) for everything
that scopes don't care about. It adds forms for what they do care about:

| Form | From |
|---|---|
| `ref x` | a name read (`Expr`'s `sym`) |
| `quoted k` | a keyword argument's name, which isn't a variable |
| `core_ref x` | a global of Core that desugaring names (#1235): `where`'s `Core.TypeVar`, `Core.UnionAll` and `Core.Any`, which no program can rebind (scope resolution's `r_core`) |
| `ssa_let x v body`, `ssa_ref x` | `v` bound to the name `x` for `body` alone, with no scope and no local, and the name read (#1235): what JuliaLowering binds to an SSA variable. A curly's bound `<:X` binds its `Core.TypeVar` so, to a name no program can write (`#T1`). A call whose callee isn't a name (`(x -> x)(1)`, `k(1)(5)`, `pair[2](1)`, #1659) binds the callee's value so, to `#callee`, and calls it (`call_of`): the callee first, then the arguments, as JuliaLowering calls a statement's value Scope resolution keeps them (`r_ssa_let`, `r_ssa_ref`); lowering binds the name to `v`'s operand in `Ctx.ssa`, `reval` to its value in `RCtx.ssa`, and `Refine`'s `CtxAgree` has each operand read its value, stably (`SsaAgree`; `let-ssa-sim`, `ssa-ref-node`) |
| `assign x v` | `x = v`, and `x op= v` as `x = op(x, v)` |
| `decl_local x`, `decl_global x` | `local x` and `global x`; `local x = v` is a declaration then an assignment (`seq`) |
| `decl_arg x` | a destructured parameter's name (#2079): a local declared, as `decl_local`, which scopes also checks against the method's arguments, static parameters and names destructured before it (`arg_clash`) |
| `scope kind body` | a scope block: `while`'s body (neutral), an empty `let` (hard) |
| `let_in kind x v body` | `let x = v`: a hard block whose own local `x` (a `local-def`) starts as `v`, evaluated outside it; one block per binding, the first outermost. `let x` is a hard block declaring `local x`, as flisp makes it |
| `loop_for later it each`, `next_elem x` | `for`: whether it is a later spec of the same `for` (whose `break` leaves the whole of it), the iterator, and what each iteration runs. As flisp's `expand-for` nests it, each outer iteration is a neutral block that declares its variable, takes the element (`next_elem`), and holds the next loop; the innermost copies each outer variable first (a neutral `let_in` each), the last of them holding the loop's variable and the body |
| `the_elem` | `for (a, b) in xs` (#390): the iteration's element, as a value; the iteration declares the pattern's names as its own locals and destructures this into them |
| `KwCatch` and `KwFinally` heads, a bare `KwTry` | `try` (#2091), as JuliaLowering's `expand_try`: the body, a `catch` and an `else` each a neutral block (`scope neutral`); with a `catch`, `KwCatch` over the body's block, the catch's and the `else`'s if any (JuliaLowering's `trycatchelse`); with a `finally`, `KwFinally` over that and the `finally`'s block (`tryfinally`). `catch e` starts its block with `e = the_exception`, an ordinary assignment, so it writes an enclosing local `e` if there is one; `the_exception` is the bare head `KwTry` (`the_exc`). `catch` and `catch _` assign nothing; another variable, and an `else` without a `catch`, are `bad`. Lowering lowers `KwCatch` and `KwTry` (layer 3) and `KwFinally` (layer 4) |
| `next_outer x` | `for outer x` (#338): an enclosing scope's local `x` takes the iteration's element, so the iteration declares no `local x`, and a `for` of several specs doesn't copy it |
| `destructure p v` | `a, (b, c) = v` (#378): the pattern (a `tuple` head over names and patterns, `pat`), then the value; `local a, b = v` and `global a, b = v` declare each of the pattern's names (`pnames`) first. A left side that is no pattern (`t[1] = v`) stays `=` over its arguments. Property destructuring, `(; a, b::T) = v` (#3126, `props_of`), needs no form of its own: `ssa_let #props v` over each entry's `a = Base.getproperty(#props, :a)` in order (`b::T = …` typed; a repeated name assigned again), then `#props`, as JuliaLowering's `expand_property_destruct`; `(;) = v` and an entry that isn't a name or a typed name are `bad` |
| `fn_decl f` | `function f end` (#656) |
| `type_decl t s` | `abstract type t end` and `abstract type t <: s end` (#740): the type's name and its supertype's (none: `Any`), read by `type_sig`. Not yet: parametric types and other supertype expressions (`bad`) |
| `struct_decl t s m ns ts dc` | `struct t <: s … end` and `mutable struct` (#740): the name and supertype (`struct_sig`: `type_sig`'s, or `P{b…}` and `P{b…} <: S`, #1702), whether mutable, the fields' names and types (`items_of`: `a`, or `a::T` with `T` a parameter's type, `ptype_of`), and whether it has the default constructors: with a constructor in its body (`ctor_def`, #1700), `seq` of it and those. A parametric struct's bounds are read as a method's static parameters (`tv_bounds`), and it is declared inside their `where`s, the first outermost (`wrap_static`). Not yet: an inner function that isn't a constructor, `new` with fewer fields or a constructor with `where`, docstrings, a parametric struct with constructors in its body (#1704), a supertype with parameters, `P{}`, and a field named twice (Julia's syntax error) (`bad`) |
| `method f at params body` | `function f(x::T, y) … end` and `f(x) = …` (#656): the name, where the definition starts (`at`, its first byte, which the body's `CodeInfo` keeps as its `site`, #642), a `tuple` head over `param x T`s (`T` a `PType`: a name, `tname`; a computed type, `tcurly`: a curly with any name as its head (`Type{T}`, `Union{…}`, `Tuple{…}`, `Vector{Int}`, an alias's `T{…}`, #655, #739, #2088) or a call of a name (`typeof(g)`, #2088), literals and quoted symbols among their parameters (`NTuple{2, Int}`, `Val{:a}`), and a curly's anonymous bounds (`Vector{<:Real}`, `Type{>:Int}`, #2088: each bound's `Core.TypeVar(:#Tk, …)` made before the head is read, the variable as the parameter, and a `Core.UnionAll` for each after the curly, the first outermost; `curly_parts`), but not a `Vararg{…}` as the whole type (`va_curly`): `x::Vararg{T}`, `T` a name, is `x::T...` (`vtype_of`, #2978), and in a `where` signature a last parameter's count `N` that nothing else names (not the call, another bound or the body) is dropped with its bound (`va_strip`: `Tuple{…, Vararg{T,N}} where N` is `Tuple{…, Vararg{T}}`), as rc1's `error` is written, nested as deep as the parser admits (`CURLY_DEPTH`, its depth; RFC 12, #1248, #764), as its nodes head first (`TNode`: a name, a literal, a symbol, a close of `k` that applies `Core.apply_type` or calls, a bound's variable, a pick of a value below the top, or a `UnionAll`), which lowering reads each head before its parameters and makes the calls innermost first, as Julia does (`curly_ops`, `call_top`, #1925); or a vararg, `tva_any` and `tva` (#739), the latter with the nodes of its element type, including static parameters in `xs::Union{S,T}...`; or a type only Core's path names, `Core.IntrinsicFunction` or `Core.Builtin`, `tcore` (`core_type_expr`, #1650), which lowering reads as Core's global; none for `Any`), the body. An unnamed parameter, `::T` or `::T...` (#2078), is a `param` with `unused_name`, a generated tag (byte 255, absent from UTF-8 identifiers even in `var"…"`, #3357), `#unused#` and where its `::` starts: no program can write it, so nothing reads it, and each is a local of its own (Julia's slot has no name). A destructured parameter, `(a, b)`, `(a, b)::T`, `(a, b) = v` or `(a, b)...` (#2079), is a `param` with `destruct_name`, the same tag, `#destruct#` and where its tuple starts, and the body starts with its names declared (`decl_arg`) and `destructure` of the parameter into them (`destructs`), as JuliaLowering's `local (a, b) = arg`; a method with fewer arguments passes a default on, and only the one that takes it destructures it. Scopes checks each `decl_arg` in order (`arg_clash`): a name that is an argument's (the callee's too), a static parameter's, or destructured before it is 1.14's lowering error, `destructured_arg`. A tuple that isn't a pattern of names (`(a, b...)`, `(; a, b)`, `()`) makes the definition `bad` for now. Defaults split into methods (#739, `defaults_with`); keywords make `function f end`, a body method named by its mark, the plain methods and the keyword sorters, call methods of `Core.kwcall` on `typeof(Core.kwcall)` (`tcorefn`) that take the keywords out of a `NamedTuple` (#1851, `kwd_def`, `kws_binds`, `kws_tail`; `docs/design/keywords.md`); a rest keyword, `kws...`, last, is the body's parameter after the named keywords, bound to `Base.pairs` of `Core.NamedTuple()` in the plain methods and of `Base.structdiff(#kws#, NamedTuple{(:k, …)})` in a sorter, which then makes no `Base.kwerr` check (`kwd_rest`, `with_rest`, `kws_end`; `proofs/KwRest.antt`). Not yet: keywords with no default, a typed rest keyword or one not last, a bound in a call's arguments (`g(<:Int)`), a named variable (`where T`, #1519) and a dotted name (`Base.T`, #2081) (`bad` parameters), `where` (`bad`). A declared return type, `f(x)::T` (#2085, `def_rt`), puts the body under `ssa_let #rt T`: `T` evaluated once, first, in the body, as JuliaLowering's `ret_type`; the body's value becomes `Core.typeassert(Base.convert(#rt, v), #rt)` (`rt_conv`). A `return`'s (a bare one's `nothing`) is converted the same way by linearization, where it leaves the method (`lw.ret_out`, #4076): after the handlers of its `try` blocks are left, and not under a `finally` it passes through. A function defined inside keeps its own `return`s. With defaults only the method with every parameter converts, as 1.14's. On an anonymous function, `function (x)::T`, it is Julia's syntax error, not supported |
| `where_m x tv m` | a method's static parameter `x` (#1519): `tv` its `Core.TypeVar` call, `m` the method, or the next `where_m`; the first outermost (`wrap_static`) |
| `bad` | what isn't supported, or no parse gives |

A docstring (#2076, `macrocall_of`) adds no form. The parser makes `"…" x` the macro call `Core.@doc "…" x`,
as JuliaSyntax does, and `@doc "…" x` is the same call written out. Desugaring keeps the documented
expression and drops the text, as Core's `ignoredoc` does in `boot.jl` before `Docs` loads: a
definition (a method, `function f end`, a type, `const`, `global`, `x = v`, a macro or a module)
desugars as it would undocumented, and gives the same value as Julia's `Docs.docm`; a name, a dotted
path, a quoted name, a signature (`f(x::T)`, under `where`s) or a tuple of them documents nothing and
is `nothing`, none of it evaluated. Julia with `Docs` loaded gives a `Docs.Binding` there, which Verne
has no value for; only a program that uses the docstring's value sees the difference. Verne stores no
docs yet. An interpolated docstring's parts run after the definition (#2133). A docstring on a
module, as every stdlib package's `src/PKG.jl` starts, is opened by `run` as the module is (#2828,
`rn.doc_go`): its parts run in the module after its body, where rc1's `Docs.moduledoc` puts the `doc!`
call that evaluates them. Not yet: what Julia can't document (`"…" 1`, its error); it stays the macro
call, which no evaluator runs.

Before a file macro becomes a literal or an annotation gets stripped, `macros::prepare`
checks the top-level imports in that source tree (#3030). Each module starts afresh. A bare module can
name `Base` after `import Base`, but needs `using Base` or an explicit import for a bare macro.
An alias for another known shortcut uses that shortcut. An unknown origin stops expansion
with R102. Only imports that the statement runner can install count. This pass skips quotes. It does not follow includes or expand user macros.

Base's annotation macros (#2077, `annot_of`) add no form either. They only hint to the compiler, so
desugaring drops them (what four of them say is [kept beside the code](#notes-3913)):
- `@inline` and `@noinline` keep the expression they annotate (a definition, any other expression, or
  `function f end`), as 1.14's JuliaLowering `annotate_meta` does.
- `@inbounds x` is `x`: Verne always checks bounds, so it differs only where Julia's answer is
  undefined.
- `@boundscheck blk` is `blk`, and `Base.@_boundscheck` is `true` (the maintainer's answer B): the
  check always runs. Julia runs it too, except in code it inlines under a caller's `@inbounds`, where
  it may skip it. Verne inlines nothing, so a program that depends on that skip differs from Julia,
  and only where Julia's answer would have been undefined.
- `Base.@propagate_inbounds`, `Base.@nospecializeinfer`, `Base.@constprop s` and
  `Base.@assume_effects e…` keep the definition. `@assume_effects` also keeps a call site's expression.
- A hint alone gives `nothing`, as a `meta` statement's value: `@inline`, `@nospecialize x` in a body,
  `Base.@_propagate_inbounds_meta`. The effects' `Base.@_…_meta`s are `false`, since they are
  `_is_internal(__module__) && meta` and a program runs in `Main`.
- A parameter under `@nospecialize` or `@specialize` is the parameter (`unspec`), and
  `@nospecialize(x = v)` has a default.

Some cases stay the macro call and are refused:
- what Julia refuses to expand (`Base.@constprop :wrong`, `@inbounds` with no argument);
- in `Main`, a macro that `Base` doesn't export, written without `Base.` (`@propagate_inbounds`), which
  `Main` doesn't see.

### Notes (#3913)

`@assume_effects`, `@inbounds`, `@boundscheck` and `@propagate_inbounds` say what a proof about a body has to show.
`notes_of(e)` (`src/notes.rt`) reads these claims from an expanded statement as `xir`'s `Note`s, unproved, and
`lower_noted` is `lower` with them beside the code: with the notes dropped it is `lower` (`erase-lower_noted`,
`erase-noted_bodies`), and the code beside them is what a run gets (`codes-noted_bodies`). No run reads one.

- **Whose code.** Of the methods made from one definition, a note is on those that run the code it stands in:

  | Where the annotation is | Which methods have its note |
  |---|---|
  | around the definition, or a hint that is a statement of its body | all |
  | deeper in the body, or in the declared return type | the one with the body as written: the keyword body, or without keywords the one with every argument |
  | a positional argument's default value | those that lack the argument |
  | a keyword's default value | the method and the sorter with every positional argument |
  | a parameter's type, `where`'s bounds, a generator's iterators | none: the code around them |
  | a generator's or comprehension's body, or its condition | none: each is a closure of its own |

  A typed comprehension `T[body for x in xs]` with no condition is a loop, so its body is the code around it. Lowering
  makes no closure for a generator yet, so no body has the notes that name one.
- **Whole or part.** An annotated definition, or a hint alone, speaks of the whole body. Around an expression it is a
  part, given by its bytes. A part never covers a definition or a closure inside it, which is a method of its own.
- **Settings, not names.** `:total`, `:foldable` and `:removable` are read as the settings they set; `!` negates
  one, in the call's order, and a setting that ends unset claims nothing. Base's hints are read by what they set:
  `@_foldable_meta` sets `:notaskstate` and `:inaccessiblememonly` beside `:foldable`'s. In `Main` they are
  `false` and give no note.
- **No note** for `@inline`, `@noinline`, `@constprop`, `@nospecialize`, `@specialize` and `@nospecializeinfer`:
  they ask for a way to compile and claim nothing that could be false, so the notes are exactly what is to be proved.
- **Not read:** what is quoted, but for what `$` puts in it, a macro's definition, or a macro that lowering doesn't expand (`@eval`).
  A module's statements are lowered, and noted, one by one.

A part is a span of the source: `CodeInfo` doesn't say which statements came from it.

`@atomic` on a field (#3307, `atomic_of`) is rc2's `make_atomic(order, ex)` (expr.jl:1456-1490):
`@atomic a.x` is `getproperty(a, :x, :sequentially_consistent)`, `@atomic a.x = v` is
`setproperty!(a, :x, v, :sequentially_consistent)`, and `@atomic order a.x` and `@atomic order a.x = v` take the
order as written. A quoted symbol stays a symbol, and any other expression is evaluated after the instance
and the value, as the call's last argument. The getter and setter are Base's (`TopRef`). Other forms
stay the macro call and are refused: an index, a modify (`@atomic a.x += 1`, `@atomic a.x max v`), and a
field declaration (`@atomic x::T`), outside a struct or in one.

Lowering is told the module a statement is in by `in_module` (#2449), which runs before `desugar`, as
Julia expands a statement's macros in its module. In `Base`, whose own files write its annotation
macros bare, `in_base` resolves each annotation macro's name, bare or `Base.@m`, to `GlobalRef(Base,
@m)`, so `@propagate_inbounds`, `@constprop`, `@assume_effects`, `@nospecializeinfer`, `@_boundscheck`
and the `@_…_meta`s lower as their `Base.@m` forms do; the effects' hints are `meta` statements there,
`nothing`, as `_is_internal(Base)` holds. Nothing below a `quote` is expanded. In `Main` the statement
is unchanged. Not yet: Base's submodules (#2353), where only imported names resolve and `_is_internal`
is false.

Indexed assignment (#2090, #2457, `set_of`) adds no form either. `a[i, …] = v` is JuliaLowering's
`expand_setindex`: `Base.setindex!(a, v, i…)`, a `top_ref` that no program rebinds, whose value is `v`'s,
not the call's. The parts are read in JuliaLowering's order, which rc1 runs:
- `v` first, bound to `#rhs`; then the call reads `a` and the indices (`a[i] = v` is `(ssa #rhs v (seq
  (call Base.setindex! a #rhs i) #rhs))`);
- with `end` or `begin` anywhere in an index, `a` before `v`, bound to `#arr`. Each such name is then
  `Base.lastindex(#arr)` or `Base.firstindex(#arr)`, with the index's place when there are several
  (`at_end`, JuliaLowering's `replace_beginend`). In an `x[…]` inside an index only `x` is so read; its own
  indices keep their `end` for lowering's `ref_node`.

An indexed update (`upd_of`, case 0016) saves the receiver, then the indices from left to right.
A literal, quoted name or SSA operand already has a fixed value. All others, including bare names,
receive an SSA binding (`#i0` for the object or `#arr` when an index needs it, then `#i1`, …).
The getter uses these values before the right operand runs. The setter takes the same values and
the saved result of the operation (`#rhs`), which is also the value of the expression.

A splatted index (`set_splat`, `splat_update`) is JuliaLowering's `process_indices`: each index that
isn't an `atom` (a literal, a quoted name, an SSA name; a name is none) is bound to `#ik` (under its own `#arr`, `#uk`) in order, after
`#arr` and before `v`; an `end` or `begin` past splats is `lastindex(#arr, (k - n) + length(s₁) + …)` for
the `n` splats before the `k`-th index (`end_call`); the call is `Core._apply_iterate` of
`Base.setindex!` (`splat_cores`, over trees, as `splat_from` over expressions). An update saves the receiver before the
indices. Its `Base.getindex` is the same splatted call.
(`a[i, s...] = v` is `(ssa #i1 i (ssa #i2 s (ssa #rhs v (seq (call Core._apply_iterate Base.setindex!
(call Core.tuple a #rhs #i1) #i2) #rhs))))`.)

Chains with a field or index save the last value in `#chain`, even when it is a name (case 0010).
They store it from the innermost target out and return the saved value. A setter may have changed
the name in the meantime. Declarations and patterns use `chain_rhs` for an inner store. A chain
of names alone nests. No M4 value assigns to an index
(`m4-not-set`, `proofs/Front.antt`), so M4's proofs see `x = v` as `assign`.

Not yet (`bad`): a keyword index, and an `end` that the replacement doesn't reach
(in an assignment, a scope block, a loop or a function, or in the body of an inner indexed assignment).

`desugar` recurses over spines with fuel (`dsg n`), as `eval` does: each helper takes `dsg` one level
down, so that only `dsg` recurses, and the fuel (2^60) is more than any expression's size.

## Scope resolution

`specs/Scopes.antt`, following #334's survey, redone for Julia 1.14 (JuliaLowering's
`enter_scope!`, #366). A block's names are bound when it is entered (`open_block`), from what it
declares and assigns directly (`direct`; a nested block's are its own):
- its declarations first, in tree order: a `local` is a new local, a `global` a global, the same
  again nothing, and a `local` and a `global` of one name an error, worded by the later one's kind;
  a `let`'s or a `for` copy's variable is the block's first `local`;
- then each name it only assigns: at the top, a global; below, an existing local stays, and a global
  declared below the top scope stays; otherwise (no binding, or a top-scope global) it is a new local,
  which warns in a permeable block (neutral, with no hard block around it) when a global of that
  name exists. A warning carries where the name is first assigned in the block's own body (inside
  `if` and `begin`, not nested scopes), as Julia 1.14 reports it (`first_assign`: the `=`'s span, or a
  destructuring's, #360). `Core`'s
  `assign` and `destructure` carry the span, from the `=` (or `op=`) node's head; the test
  `warnings_carry_the_first_assignment` checks six programs against the places Julia 1.14 reports.

A name read is its innermost binding, or a global. Binding ids are the order the locals were made.
A destructuring's names are assigned names of its block, in order, as an assignment's is; its
pattern resolves as a read would (`r_destructure`), since a write looks a name up as a read does. One
from a tuple literal of fewer elements than its pattern is Julia's syntax error (`short_tuple`), which
JuliaLowering finds while desugaring, before any scope, as it does a call's repeated keyword name
(`repeated_kw`, #397; desugaring makes such a call `kw_repeat`): `first_err` finds the first of them,
each node's own before its parts', left to right, so it comes before every scope error of its
statement (the difftest found the order). `for outer x` needs a local
`x` in an enclosing scope (Julia 1.14; `outer_missing` if not, a global too); Julia checks a block's
`outer` names as it enters the block, before its declarations (`check_outers`), which the difftest
found too, and looks past the iteration's own block, so a body that assigns `x` doesn't make it
one.

**Typed locals (#2080).** `local x::T [= v]`, and `x::T = v` in a local scope, are a `typed_decl x T`
(#2351's node) beside the assignment. As JuliaLowering does, a block collects its own locals' types
when it is entered (`types_in`, where `direct` looks; the frame's `types`), so the type covers every
assignment to `x` in the scope, those before the declaration too, and a closure's (`cap_types`); a
name typed twice in one block, even with the same type, is 1.14's ``multiple type declarations found for
`x` `` (`multi_type`). Each assignment to a typed local is `typed_set`: the value, then the type,
read again, then `Core.typeassert(Base.convert(T, v), T)` into the slot, and the assignment's value is
the value assigned, unconverted. (1.14 skips `convert` when `v isa T`, which changes nothing.) The
declaration itself is `void`. A type no assignment reaches isn't read. At a write, `write` stops at
the frame that declared the variable. From there `texpr_res` reads each name as an expression
(#3350). In `local y::T`, a static parameter keeps its index. A type that reads an
ordinary local is still unsupported. Hiding `T` in a nested block leaves the conversion alone.
Unsupported forms (`r_bad`) include a type other than names, Core's names and curlies over them
(`texpr_of`), a shortened Core path whose root might be hidden, and a typed
local that takes a value other than by `=`: a `for`'s element, a `let`'s own variable, a
destructuring, `for outer`.

At the top (`at_top`), definitions use the module. Below it a named method becomes a local
function (#1578). `function f end` is `r_fn_decl f`, `abstract type t <: s end` is `r_type_decl t s`, and a struct `r_struct_decl` (#740). A method is `r_method f names types body`: its
body is resolved in an id space of its own (`method_open`), its parameters the first locals
(`param_binds`), in a frame inside the top scope's, opened as a hard block's (`open_method`). So an
assignment in it makes a local, even of a top-scope global, with no warning, as JuliaLowering's
lambda scope does. A parameter named twice is Julia 1.14's `function argument name not unique` (`dup_param`). A
method's own `local x` or `global x` of one of its arguments, the callee's included, is 1.14's `local variable
name `x` conflicts with an existing argument from the same scope` (`arg_decl`, #1054); `arg_check` walks the
method's own declarations once, in order, for it and for a static parameter's `local T` (`decl_clash`), after its
destructured names. The test
`resolves_definitions` checks these.

## Linearizing

`specs/Lower.antt` (#335), as JuliaLowering's `compile`: each form gives an operand that holds its
value and emits the statements that compute it. A slot or a Main global is read by a statement of
its own where it stands, so a call's arguments are read left to right; a call's callee is a global
of Main (#656), with Base's builtin behind a name Main doesn't bind, or a local that holds a function
(#745), and any other is unsupported; `&&`, `||`, comparison chains and `if` branch to labels, their values meeting in a slot of
their own past the bindings' (Julia's `@_n`); `while` jumps back to its condition, and `break` and
`continue` to the innermost loop's labels, first leaving the `try` blocks inside that loop (`Ctx.tries`, #2091:
`pop_exception` to the outermost `catch` block left, then one `leave` of the handlers, innermost first), and
`return` leaves every `try` block, then pops, as `linear_ir.jl:192` and `:248` do. A `try` with a `catch` (`try_node`, the head `KwCatch`) is lowered for its value as `linear_ir.jl:571` does: `enter` the handler, whose catch block starts at a label of its own; the body, its value into a merge slot, `leave`; then the catch block, which ends in `pop_exception`; with an `else`, `leave` comes before it and its value goes into the slot. The body and the catch block are `try` blocks of `Ctx.tries`; `the_exception` is the bare head `KwTry`. A `try` with a `finally` (`finally_node`, the head `KwFinally`) is lowered as `linear_ir.jl:563` does: `enter` the handler, a tag slot set to `-1`, the body in a `try` block, its value into a merge slot, `leave`; a `break`, `continue` or `return` that leaves the body goes through the block instead (`enter_finally`, as `enter_finally_block`, `linear_ir.jl:226`): it sets the tag to its exit's number, a `return` its value into the `finally`'s value slot, then pops and leaves to the handler and jumps to the block's normal copy. On a throw the handler runs a copy of the block, then `Base.rethrow()`; the normal copy is followed by a test of the tag for each exit, which takes it (`fin_dispatch`). `Ctx.finals` holds each enclosing `finally`'s normal copy's label and depth, `Build.fins` its slots and exits so far. Unlike rc1, a `finally` takes one value slot for its `return`s, not one at each `return`, and a block without effects isn't dropped (rc1's `code_trivially_effect_free`). Labels, Slots and Operands cover these forms. `reval` runs them (`catch_r`, `finally_r`, `the_exc_r`): a throw that eval's `catchable` allows goes to the catch block, an `else` runs when there was none, and a `finally`'s block runs on every way out but a throw no program may catch or running out of fuel, after a throw handling it (`RCtx.caught`); `the_exception` gives the value a catch sees, as eval's does (`exception_value`, #2898). `Refine` doesn't cover them yet: its walk is as from no open handler, a throw ending it, so `SuppNode` is `⊥` for `KwCatch`, `KwFinally` and `KwTry` until the catching walk's simulation (#2959); a loop's value is a result
slot of its own, which a `break` sets before its jump and the loop reads past its exit (#962), to its value's (`break _ v`) or `nothing`; a block's locals are made undefined as it is entered
(`NewvarNode`), and a `let`'s after its value is computed and before its variable takes it.

A keyword call saves the callee first, then positional and inline values in source order.
`source_operand` gives each bare name a one-expression block. This makes it a computed
operand, so `call_of` saves a named callee and `prep` saves a named argument. In rc2,
a later assignment could change either read (#3596, ADR 0001 case 0015). A signature
keeps its parameter names. Its default expressions can contain calls of their own.

The underlying call (#379) has its arguments
sorted (`classify`: an inline keyword's value, a positional argument, a `;` block's values; desugaring
names each entry of a block, `y` as `y = y` and `a.c` as `c = a.c`, `call_entry`, #2046); Julia's first
pass (`prep`) evaluates, in source order, each that isn't a name or a literal, positional or keyword;
then the keywords' `NamedTuple` type, `Core.apply_type(Core.NamedTuple, Core.tuple(:a, …))` of their
names, inline then the blocks' (`kw_names`, `kw_type`; reval's `kw_type_r`; `Refine`'s `kw-type-sim`);
then the keyword values, in the same order, their tuple, and the type called on it, the named tuple
(`Refine`'s `main-step`), then `Core.kwcall(nt, f, positional...)`. The raw tree evaluator's
M4 claim concerns direct trees before source preparation.
`eval_ir` throws Julia's `MethodError` for a builtin that takes no
keywords. The tree evaluator's M4 claim (`Front`) covers keyword calls (#2046, option B): the tree
evaluator builds and interns the named tuple's type as `reval` does (`call-kw-corr`).
A broadcast operator looks like an ordinary callee in the AST (`.+`, `.√`).
As in JuliaLowering’s `compat.jl`, `broadcast_callee` recognizes a leading dot
followed by a single operator, excluding `..`. Lowering refuses this call (#2706)
before looking up any variables or running its arguments. The tree evaluator
recognizes the same form. An update such as `x .+= 3` produces the same
refusal at its operator call. Broadcast itself is still open (#2093).

`f(;)` is an ordinary call. A power by a negative literal (`x^-1`, `x ^= -1`: `ast`'s `literal_power`, #940):
JuliaLowering expands every literal power to `Base.literal_pow(^, x, Val(p))`, which with a `p` that isn't negative
gives the call's value, and with a negative one another (`2^-1` is `0.5`). Only the negative ones desugar to a call
of Core's `literal_pow` (`power_of`, and `op_call` for an update), with `^` as the scope reads it, `x` and the
literal: eval's builtin, which is Base's for Base's `^`. A `^` of Main's own isn't called yet (the builtin throws
`Unsupported`). `x^-(1)`, whose exponent is no literal, calls `^` by value. Front's M4 proof covers the call
(`corr-power`), and the M4 type checker refuses it (`res-power`): it doesn't model `literal_pow`'s types. `a <: b`, a head of its own in the syntax, desugars to a call of `<:` (#740). `x::T` in an expression desugars to `Core.typeassert(x, T)` (`typeassert_of`, #2080), the value first, as Julia 1.14 lowers it; JuliaLowering makes a bare `x::T` statement in a body an assertion too, not a declaration, so reading a local no assignment has reached is `UndefVarError`. Eval's builtin gives the value, or Julia's `TypeError: in typeassert`. A parameter's type and a typed declaration are read before it; a method's return type isn't supported yet, and keeps its `=` over the sides desugared. `body where T<:U`
in an expression (#1235, M9) desugars as Julia 1.14 lowers it (`where_of`): each bound a hard `let_in` whose
own local `T` starts as `Core.TypeVar(:T, …)`, evaluated outside it, around `Core.UnionAll(T, body)`; the
first of `where {T, S<:T}` outermost. A bound is `T`, `T<:U`, `T>:L` (`Core.TypeVar(:T, L, Core.Any)`),
`L<:T<:U` or `U>:T>:L` (`tv_shape`); any other is Julia's syntax error, and `bad` here. A call of a
`core_ref` lowers to the builtin's call on the arguments' values, its callee in the call itself
(`core_call`; reval's `core_call_r`; `Refine`'s `core-call-any`, by `vcall-sim`), and a `core_ref` read as a
value to its operand when it names a type (`core_op`, `core-any-node`). `Core.TypeVar` and `Core.UnionAll`
are not builtins yet (#1236), so such code throws `Unsupported` when it runs. A curly's bound, `Vector{<:Integer}` or
`Pair{<:A, >:B}` (`curly_of`), is as Julia 1.14 lowers it too: each bound's `Core.TypeVar`, named `#T1`, `#T2`, …
by its place among the curly's bounds (`TypeVar(:#T2, B, Core.Any)` for `>:B`), first and in order, each bound
to its name by `ssa_let`; then the head and parameters, a bound's name for a bound, `Core.apply_type`, and
`Core.UnionAll` of each bound around it, the last innermost. The `ssa_let` has no scope, so `x = 1` in a
parameter assigns the global, as in Julia. A method's `where` (`f(x::T) where T = …`, `function f(x::T)
where T … end`) declares static parameters (#1519): it desugars to a `where_m x tv m` for each, around the
method, the first outermost, `tv` its `Core.TypeVar(:x, …)` call with the bounds as in an expression
(`def_where`, `wrap_static`); a `where` around a `where` isn't supported yet (`bad`). Scope resolution reads
the `TypeVar` call in the scopes outside, then the definition in a frame that binds `x` to `static k`, `k`
its place among the method's static parameters (`r_where`); so a later bound reads an earlier parameter, and
the body reads one as `r_static k`, as JuliaLowering's `static_parameter` does, unless a local of its own
scope hides it. Assigning one is Julia 1.14's `cannot overwrite a static parameter` (`static_write`), and
`local T` in its method `local variable name `T` conflicts with an existing static parameter from the same
scope` (`static_local`); a closure inside such a method needs a parametric closure type, and isn't supported
yet (`r_bad`). Linearizing lowers them (see below). Implicit multiplication (`2c`, `2(x + 1)`, #395) desugars to a call of `*`, as
Julia's `Expr` has it. What M5 doesn't lower (wide literals, #293; other heads) is `unreachable`, which `eval_ir` reports as unsupported. A `using` or `import` inside a top-level statement (`if c; using X; end`, the jll packages', #3255), which the runner's markers don't take, is a call of `Core._eval_using` or `Core._eval_import` (`bring_head`, `bring_callee`), where rc1's lowering calls JuliaLowering's `eval_using` and `eval_import`; eval refuses it (R4121) where it is reached, and a branch not taken runs nothing. `reval` still throws `unsupported` there, and the simulation (`SuppNode`) doesn't cover it. `a.x`, a name after a dot (ast quotes it, `(. a (QuoteNode x))`, #296 layer 6), desugars to a `.` node over `a` and `:x` (`dot_of`, #740), which lowering makes `Base.getproperty(a, :x)` (`dot_node`; reval's `dot_r`; `Refine`'s `dot-any`, by `vcall-sim`), qualified as Julia's is, so a program's own `getproperty` doesn't capture it (#826); `a.x op= v` saves the receiver once for both calls (`field_getter`, `field_update`, case 0016); `a.x = v` to a `.` node over `a`, `:x` and `v` (`eq_of` uses `is_getter` and `setter`, binding a computed right side to `#rhs` before reading a named receiver), which lowering makes `Base.setproperty!(a, :x, v)` with `v`'s value, not the call's, as Julia's (a typed field's converted value is the call's; `Refine`'s `vcall-res-by` and `set-step`); `Core.Intrinsics.x` and `Base.x`, for an intrinsic `x` that eval runs (its 22 float intrinsics, by name: `is_intrinsic`), desugar to `x` as a global of Core (`dot_name`, `intrinsic_path`, #1595): where Julia reads the module's property, lowering calls the intrinsic by its name, as `Core.f` is called (`core_call`); at top level, which Julia's interpreter runs and where it calls C for an intrinsic, by its path `Core.Intrinsics.x`, as a call through its value is (`core_callee`, by `Ctx.toplevel`, #1648), so eval refuses the arguments where C's answer differs from compiled code's, while a method body's call keeps the name and compiled code's answers (`reval` runs top-level code, so `core_call_r` calls by the path, and `Refine`'s `InLoop` carries `toplevel`); each such path keeps the `.` nodes it is written as beside its name (`path_ref`, `path_root`, #1859), which scopes read instead when a local names the path's module, as Julia reads that local's properties, though a call through such a property is refused (`standing_callee`, #2550); an intrinsic as a value is the same global of Core (`core_op` reads eval's `core_value`, #1607), whose value is eval's `Core.IntrinsicFunction`; `Core.IntrinsicFunction` and `Core.Builtin`, which Core doesn't export, desugar to their names as globals of Core too (`core_type_name`, `core_path`, #1650; so does `Core.declare_const`, `core_path_name`, #2877, which the machine runs as a declaration and the tree evaluators refuse, R4124), which `core_op` and reval's `core_r` read as eval's type values, and a local `Core` reads as its properties (`path_ref`); `Base.x`, for a name eval's Base binds, is Base's binding (`base_path`, #2064), the same way. `:x`, a quote of one name, which ast makes a `QuoteNode`, desugars to `quoted x` (`shape`) and lowers to the literal symbol (in Refine, `quoted-any-node`, #740); a quote of anything else isn't supported (`quote_of`). A string with interpolations, ast's `string` node over its parts, is a call of `Base.string` on their values (`string_node`, #744; reval's `string_r`; `Refine`'s `string-any`, by `vcall-sim`), qualified as Julia's is, so a program's own `string` doesn't capture it; the tree evaluator doesn't run it. A vector literal, `[a, b]` or `[]` (#2060), is a call of `Base.vect` on the values (`vect_node`; reval's `vect_r`; `Refine`'s `vect-any`, by `vcall-sim`), as JuliaLowering writes it; with an assignment among them it is 1.14's lowering error ("assignment is not allowed in array expression"), refused, and `Refine`'s `Supp` leaves it out. `T[a, b]` is a `ref`, `Base.getindex(T, a, b)`. Eval refuses both calls with codes until vectors are values (R1017, R1018). A curly `H{T…}` in an expression is a call of `Core.apply_type` on the values (`curly_node`, #740), which `reval` runs by `Reflect.apply_type_d` on its process (`curly_r`, `apply_vals`; in Refine, `curly-any`, `vapply-sim`, `apply-step` and `proc-sim`). A call or a tuple with a splatted argument, `f(a, xs...)` or `(a, xs...)` (#2084), desugars to `Core._apply_iterate`'s call of the callee (`Core.tuple` for a tuple) and its arguments, each run of plain ones as one `Core.tuple` call and each splatted one's value, in order (`call_of`, `tuple_of`, `splat_call`, `splat_from`), which lowering calls with `Base.iterate` first, as JuliaLowering does (`splat_node`); a keyword among them isn't supported yet (Julia splats `Core.kwcall`). `reval` has no `_apply_iterate`, so `Refine`'s `Supp` leaves it out, as it does `Core.#new`, and `reval_agrees_with_lowered_code` skips a program with a splat (#2451). A tuple `(a, b)` is a call of `Core.tuple`,
and `t[i]` one of `Base.getindex` (#378), `t` evaluated first and once. In an index, `end` and `begin`
are `Base.lastindex` and `Base.firstindex` of `t`'s value, with the index's position for several
indices (`lastindex(t, k)`), as Julia's lowering gives them (#417): `Ctx.target`, which a nested
index replaces (`ref_node`, `indices`, `read_global`). The tree evaluator doesn't have them; the
generated programs it is compared on don't use them. A tuple with an assignment among its elements is a
named tuple, which desugaring makes a call (#2044, below), so `tuple_node` meets none. A destructuring (#378) is lowered as
Julia 1.14 lowers it: from a tuple literal of as many elements (and no assignment among them), each
element is evaluated, then each pattern assigned, and the value is `Core.tuple` of them, which is why
`(a, b) = (b, a)` swaps; otherwise the value is evaluated once, and each pattern takes
`Core.getfield(Base.indexed_iterate(x, i[, s]), 1)` in turn, the state `getfield(…, 2)` taken only
when another follows, and the value is its own. Julia's lowered code reads a global right side again
for each element; that is the same as reading it once, since only builtins run between, and when a
pattern assigns the right side's own name Julia copies it first (`t, b = t`). A `for` (#338) is lowered
as Julia 1.14 lowers it: the iterator evaluated once, `next = Base.iterate(it)` kept in a merge slot,
at the top `!(next === nothing)` or past the loop, the element and the state `Core.getfield(next, 1)`
and `getfield(next, 2)`, the variable taking the element (`take_slot`, `take_global`, from `Ctx`'s
`elem`), then the body, `continue`'s label, `next = iterate(it, state)`, and back to the top. In a
`for` of several specs, `break` leaves the whole of it and `continue` goes on with the latest spec,
as Julia's (`loop_for`'s `later`). Differences from Julia 1.14's statements,
kept until the values exist (#368): a global is assigned directly where Julia has `declare_global` and
`convert` (M6). A call of a global of Main is 1.14's: the callee read into a statement of its own first
(`%1 = Main.f`), then the arguments, then the call of the value read (#667). A keyword call reads
the saved callee just before `Core.kwcall` (#3596). A call of a local (#745) is the same code
with the local's slot for `Main.f` (`call_read`, `kw_node`, which take the callee's operand): the slot is
read into a statement of its own before the arguments, so `h((h = println; 1))` calls what `h` was, and
an undefined `h` throws before any argument. 1.14 reads it there too when an argument could change it or
it may be undefined; when neither can be, it names the slot in the call itself (`(h)(y)`), which behaves
the same (#368). A method that fills defaults calls its own function through a private
name for slot 1 (id 0, `self_call`), even when an argument has the function's name (`f(f, y = 2) = f + y`).
Generated names for this slot, the keyword tuple and its helpers start with byte 255 (#3712), as do a keyword
body's mark, a constructor's `#ctor-self#` and the global that holds a struct while its fields' types are read.
In a top-level definition, a default reads the surrounding binding of `var"#self#"`.
A body sees the original function, passed as an argument to a keyword body. Inside another
method, a local function also sees itself in a positional default (`self_binds`).
The defaults it fills (`fill`) each bind a `let` variable around the rest, except for the last, which runs
in the call. Thus `f(a, b = b)` reads the outer `b` and a later default sees the new one. Before each
`let`, `saved_call` saves the preceding arguments as SSA values (#3034, ADR 0001). In
`h(x, y = (x = 2), z = x) = (x, y, z)`, `h(1)` gives `(1, 2, 2)`. Julia 1.14 reads the first
argument too late and gives `(2, 2, 2)`.

Names in a definition see the enclosing scope (#3351). An explicit `local` can occur even at
top level, for example in an `if`. A method there has fresh slots. Give the surrounding locals
their own slots after the method's. Refuse a signature, field or supertype that needs one.
If only a method body needs a local, refuse when called. This lets a caller supply all the
arguments even if a default needs a local.

An expression reads a path through a hidden `Core` or `Base` as an ordinary property. A local
signature can read `Core.Builtin` that way too. A shortened path needs its original binding.
Local declarations remember which module a path starts at, so hiding `Base` leaves
`Core.Builtin` alone.

A type expression with splats (#2787) calls `Core._apply_iterate` with `Base.iterate` and
`Core.apply_type`. For `Union{Int, xs..., Bool}`, the remaining arguments are
`Core.tuple(Union, Int)`, `xs` and `Core.tuple(Bool)`. `cparams` marks the splats and keeps anonymous
bounds in their usual scope. `curly_of` starts the first run with the type head, then `splat_cores`
groups the rest. `splat_args` keeps a Core callee as a global operand.

For an argument or field type, `curly_nodes` builds the same call on the computed type stack
(`sig_groups`). The implicit operands keep their modules (`tn_core`, `tn_top`). The names in
`f(x::Tuple{T, xs...}) where T` still go through `picks`, so `T` sees the static parameter.
A splatted group can be a literal tuple or a form the type reader already knows. A default
constructor reads a computed field type with `Core.fieldtype` so that calls in it run once
(`ctor_type`). A local method's signature reads a splatted local in the scope of its definition, as
any other name (`sig_type`). A splat with an anonymous bound in the same declared curly, a splat
in `Vararg{…}`, a splat in a local's declared type (`texpr_of`) and a splat of a splat are
still unsupported.

A method with static parameters (#1519), `f(x::S, y::Vector{T}) where {T, S<:Vector{T}}`, lowers as 1.14
lowers it (`where_method`): the function declared, then each static parameter's `Core.TypeVar` call in
`where` order (`tvars`), its callee in the call itself (`tvar_node`, `tv_call`; such a call isn't a builtin's
elsewhere, `core_callable`), a later bound reading an earlier one's value (`r_static k` at the top reads the
`k`th name of `Ctx.statics`, bound in `Ctx.ssa` by `with_static`), then the method's types (`sig_ops`),
where a name of a static parameter reads its `TypeVar` (bare, `Vararg`'s, or in a curly, whose stack then
starts with the `TypeVar`s and reads one by `tn_pick`: `picks`), then `define_method` with the `TypeVar`s
as its type variables. In the method's body, `r_static k` is `static_parameter k`, a statement of its own.
A name twice (1.14's `function static parameter name not unique`) and a `where` around anything but a
method are `unreachable`. Running them is `eval`'s (#1236).

A foreign call, `ccall(name, [conv,] RT, (AT…,), args…)` (#2083), is a form, whatever binds `ccall`: it desugars as rc1's `expand_ccall` does (`call_of`, `ccall_of`), to the return type's value (`#ccrt`), then each argument's type's (`#ccty<k>`; a C vararg's `T...` once for each argument it covers; `Any`, by its name, Core's), then each argument's `Base.cconvert(T, x)` (`#cccv<k>`; none under `Any`), all bound for the call alone (`ssa_lets`), then a call of the foreign callee (`foreign (f_call f)`, whose `ir.Foreign` holds the entry's name, the convention, `nreq` and the argument count) on the library's or computed pointer's operand (`nothing` for neither: `ctarget`, `ctuple`), the return type's, the types', the arguments' (`Base.unsafe_convert(T, c)` of each conversion, or under `Any` the argument itself) and the conversions, the call's GC roots (`one_arg`, `args_from`, `ffi_call`). JuliaLowering keeps the return type and the types as `static_eval` expressions in the `foreigncall`; Verne evaluates them as values first, which a program can't tell apart but by a type that is no constant. Scopes keep the callee (`r_foreign`), and lowering emits `ForeignCall` on the values (`foreign_node`). `cglobal(name)` is `foreignglobal`'s address (`ForeignGlobal`), and `cglobal(name, T)` `Base.bitcast(Core.apply_type(Base.Ptr, T), …)` of it (`cglobal_of`, `global_addr`, `ptr_cast`), as `expand_cglobal`. Julia's syntax errors are rc1's, in `expand_ccall`'s order, each a node of its own (`ffi_err k`) that `jl_first` finds while desugaring, so a statement's errors come in Julia's order (scopes' `foreign_syntax k`, #2083): too few arguments (0), with a convention (1); argument types that aren't a tuple (2, or 3 when the return type is one); a vararg with no declared type before it (4); fewer arguments than types (5), more with no vararg (6); a splatted type not last (7), found after the counts; `cglobal` with neither one nor two arguments (8). `@ccall f(x::T, …; v::V, …)::R` (`ccall_macro_of`, under `annot_of`) is JuliaLowering's `@ccall`: the `ccall` of its callee (a name, `lib.f` or `$p`) with convention `ccall`, its annotations as the types, `nreq` the arguments before the `;`, and `gc_safe` its option's, built as `ccall`'s are; its syntax errors are `ccall_macro_parse`'s, codes 9 to 18, in its order. cli's `foreign_text` gives each its text. No foreign call is the evaluator's: it is a binding of Verne's environment (#2473), which binds none yet, so `eval` refuses each by its entry. `reval` has none either, so `Refine`'s `SuppCall` leaves foreign calls out, and Front's `M4Call` names no `ccall` or `cglobal`, which are forms in Julia and not calls.

A named tuple, `(a = 1, b = 2)` or `(; a, x.c, b = 2)` (#2044), desugars as rc1's `expand_named_tuple` does
(`tuple_of`, `nt_of`): `Core.NamedTuple{(:a, …)}`, a curly over `Core.tuple` of the quoted names, bound first
to `#callee` as `call_of` binds a callee that isn't a name, then called on `Core.tuple` of the values
(`nt_built`); lowering makes the curly `Core.apply_type` (`curly_node`) and the call dynamic, and eval runs it
by `NamedTuple{names}`'s method (`partial_m`). A tuple is one when an element is an assignment that defines no
method (`is_assign_e`), or when its only element is a `parameters` block. A name `x` is `x = x`, and a property
`a.x` is `x = a.x` (`nt_kind`, `nt_name`, `nt_value`); the names never reach scopes. JuliaLowering's errors in its
loop over the elements are rc1's, each a node of its own (`syntax_err k`) that `jl_first` finds while desugaring
(scopes' `syntax_code k`, whose code 3 is validation's, #2266; cli's `syntax_text`): a repeated name (0), an
element that is none of these (1), a field whose left side is a property, an index, a tuple or a typed name
(2), the first in the elements' order (`nt_err`). Refused (`bad`): a splat or a pair among the elements (rc1's `Base.merge`, #1239 C6), `(;)`
(`Core.NamedTuple()`), a block beside other elements and what validation refuses before desugaring (a
literal on the left, `(; 1)`).

## Resolved code as a tree (`specs/Reval.antt`, #336)

A call of a global of Main or of a local (`call_r`, #656, #745) is `eval_ir`'s: the
callee's value first (`callee_r`: `read_global` at the state's version, `RState.at`, through the partition that covers it, #2877; Base's if Main doesn't bind the name or imports it, or
`local_r`; its exception, before any argument), then the arguments' values, then the value called (`value_vals`, `value_call_r`, #667). Every call, of a value, of a name (`invoke_r`) or with
keywords (`kw_res`), is the machine's own, chosen and run to its end by one definition (`perform_r`, over eval's `perform`,
#2813), with a program's method bodies or none. What a call gives with none is a theorem (`lemmas/BareCalls.antt`): a
builtin's, `invoke-bare`; a value's, `value-bare`, a type's construction or `not_callable`; a keyword call's, `kw-bare`.
Only the end of a call's fuel differs: with bodies it is `reval`'s own end of fuel (`flow_ran`). The refinement proves it by `mcall-sim`, for any callee whose statement simulates
`callee_r` (`CalleeSim`: `global-callee`, and for a local `slot-any-node`): that statement and the arguments are one `cons_r` (`mrun-cons`, `cons-sim`), then `main-step`
calls the value and `call-step` a name, both by `performed-sim`, which every call goes by.

`reval` runs resolved code (`Res`) as a tree: the semantics that `lower`'s code refines, against which #336's
refinement theorem is proved one pass at a time. Linearizing is proved against `reval`, and the front
passes relate `reval` to the tree evaluator. It makes each of `lower`'s choices, in its order:
- arguments are evaluated left to right;
- `&&`, `||`, chains and `if` decide on a `Bool`, and any other value is a `TypeError`;
- `end` and `begin` in an index are the indexed value's `lastindex` and `firstindex`;
- what `lower` leaves `unreachable` throws `Unsupported`.

A node ends as a `Flow`: a value, an exception, `break`, `continue`, `return`, or out of fuel. It runs
every form `lower` lowers.

`reval` never optimizes ([ADR 0011](../../../adr/0011-plain-tree-evaluators/README.md)): it is the
semantics the refinement theorem proves lowered code against, so it is written to be read. No caches,
fast paths, specializations or clever data structures in it, in the spec or in `src/reval.rt`; speed
belongs in `eval_ir`, the machine or later JIT work.

Its executable twin, `reval::reval` (`src/reval.rt`, #434), is proved equal to the spec. The property
`reval_agrees_with_lowered_code` difftests the spec itself: on 3000 generated programs (`statement`:
`if`, `while`, `for` with patterns and two specs, `let`, `local`, destructuring and keyword calls, #480), `reval` of the
resolved tree gives what `eval_ir` gives on the lowered code (the outcome, the globals and every event).
It skips a run out of fuel on either side; `Unsupported` it compares like any outcome. Keyword calls are in it (`prep_r`, `args_r`, `kw_r`: Julia's first pass, the
keyword values and their tuple, the positional arguments, then `kw_error`, in `kw_node`'s order);
`reval_runs_keyword_calls` compares it with the lowered code on the programs `lowers_keyword_calls`
checks against Julia's. `for` is in it (`for_r`, `iter_r`: the iterable, `iterate` of it, then while its
result isn't `nothing`, the element and state by `getfield`, the body with the element in `RCtx.elem`,
and `iterate` of the iterable and the state; a later spec's `break` ends the outer loops too, in
`for_node`'s order; `iter_r` tests `!`'s result by `truth`, which `decide-truth` relates to `decide_r`, not by a
match on `Value`, #1645; it calls `!` through `not_r`, shut so that its proof doesn't follow `!`'s tests of a
string's candidates, which `for-run` and `iter-len` name on their `unfolding` lines, #1735); `reval_runs_for_loops` does the same for `lowers_for`'s programs without patterns.
Destructuring is in it (`destructure_r`, in `destructure_node`'s order: from a tuple literal of as many
elements, their values, each pattern assigned, then `Core.tuple`; otherwise the value once, and
`unpack_args_r`'s `indexed_iterate` and `getfield` per pattern, a target assigned by `assign_target_r`
as `target_of` finds it); `reval_runs_destructuring` covers `lowers_destructuring`'s programs and
`lowers_for`'s with patterns.

### The refinement theorem (`proofs/Refine.antt`, #336)

**The theorem, `lower-refines`.**
- **Its subject:** a top-level statement that `Supp` covers, lowered by `lower`, renumbered, embedded as `XCode`, and run by `eval_ir` from a fresh frame in process `p`.
- **Its claim:** the run does what `reval` does from the state with every local undefined (`ctx0`, `rctx0`, `state0`). That is `Refines`: with any fuel past some `k`, the run returns `reval`'s value (or a top-level `return`'s), or ends with its exception. Either way it leaves `reval`'s process.
- **Under any binding, `lower-hears` (#3710, #3844, #3852):** `fa : Answers S` is a binding, answering the asks of the foreign binding and the writes from a state of its own; `reval` runs over the same (`rv.reval (bodiless fa)`, its state `RState × S`). From one state of the binding both end alike and leave it in one state, a failed write throwing its `IOError` in both. Nothing is asked of the binding. `lower-refines` (`proofs/RefineRun.antt`) is that for the refusing binding, where every write succeeds, which is what `s_eval_ir` runs under.
- **With a program's method bodies, `lower-hears-in` (`proofs/Hears.antt`, #2813):** the file's parameter is `ca : Calls S`, what a run is given for its calls (eval's `specs/Calls.antt`), and `reval` makes each call as the machine does (`perform`), so a call of a method runs its body, and `eval_ir_in` of the lowered code ends as `reval` does, with one outcome, process and state of the binding. `F` is the fuel of each call: the run needs the walk's steps and `F`, or any more. It says nothing of an end by `exhausted`, which no run reports (`not-exhausted`), nor where `reval` ran out: of `F`, which more of it gets past when the call ends (`perform-more`), or of its own nesting fuel, as before. A call of a program's method inside a `try` is covered whatever the method does: where it gave the current module a new binding and then threw, both refuse the catch (R1565, #3140). `says-hears-in` (`proofs/SaysHeard.antt`) says so of `try`s around calls, with no premise on the methods, and `proofs/TryCalled.antt` meets it for a method that binds a name and throws: both end in that refusal (`tree-refuses`, `machine-refuses`), and the name stays bound. With no bodies (`bodiless fa`) it is `lower-hears`, with no `F` and no premise on the end. `proofs/CalledMethod.antt` meets all its premises for `f(a, b) = a + b; f(2, 3)`. The code of `reval.rt` runs the bodies too: a call goes to eval's `perform_to` with the `Host`'s bodies and limits, and `reval_calls` keeps the spec's contract at `hosted_by` them; `reval_calls_methods` tests it.
- **From the machine's side, `trees-agree` (`proofs/TreesAgree.antt`, #3844, #3852):** when the machine's run of a covered statement under any binding ends, with any fuel, `reval` under that binding, from the same state of it, ends alike and leaves it in the same state. This is the corollary to cite for a real host. `trees-listed` says it for the replies that a lawful binding gave in that run (eval's `run-listed`), taken as lists: its premises say what lawful means, for writes (`LawfulReplies`) and for asks (`Fits`, `RefusesPointer`). **`trees-agree-in`** (#2813) is `trees-agree` with a program's method bodies, from `lower-hears-in`: whatever fuel `F` the tree gives each call, it ends as the machine did unless it ran out.
- **Renamed, under every binding blind to the renaming, `trees-blind-alike` (`proofs/TreesRenaming.antt`, #3852):** a covered statement's `reval` and its copy's with versions renamed by a strictly increasing `σ` end alike, the outcome and process renamed and the bindings' states related, whenever the machine's runs do (`EquivariantRun.Blind`). `eval-blind-alike` (`proofs/EvalAgrees.antt`) says it for the tree evaluator. The binary's binding isn't such a one: it answers a version ask with the version itself (`fx.counted`). Cite these for a new binding; the order-only one is the case below. **`trees-blind-alike-in`** (#2813) is the same with a program's method bodies, which a renaming of versions leaves as they are.
- **Renamed, under the order-only binding, `trees-ranked-alike` (`proofs/TreesRenaming.antt`, #3540 B4):** a covered statement's `reval` and its copy's with versions renamed by a strictly increasing `σ` end alike, the outcome and process renamed, under the order-only binding (`fx.ranking` on the asks): each runs under the binding itself (`trees-agree`, with A4c's machine law, `s_eval_ir_under-rn`, `both-ranked-blind`). Hypotheses: `trees-agree`'s, B3's `Unversioned`, A4d's `Hyp`, an aged store, room at the machine's last process. **`trees-ranked-replay`:** when the binding is lawful, both run under the replies the original took (`tree_taken`): the renamed one ends renamed (`tree-replay`, A4d's `reval-rn`) and the original ends as it did (`tree-retake`, the same law at the identity), where the original settled (`Settled`). So one list of replies runs both trees to their machines' ends.
- **The tree evaluator under every binding, `eval-agrees` (`proofs/EvalAgrees.antt`, #3540 B4, #3852):** `eval`'s run of an M4 statement (`Front`'s `m4-hears`) under the binding ends as the machine's run of its lowered code under it ends, from any state that matches the run's process: the same outcome, in a state that matches its last process, the binding left in the same state; `eval` out of nesting fuel claims nothing. `eval-listed` says it for the replies that a lawful binding gave. Renamed, `eval-ranked-alike` is `trees-ranked-alike` for `eval`, and `eval-ranked-replay` is `trees-ranked-replay`: under the replies the original `eval` took, it ends as before (`eval-retake`), and from its state renamed, which matches the renamed process (`matches-rn`), it ends with the outcome renamed in a state that matches the renamed machine's (`eval-rn`, `matches_gt-rn`; `eval-replay`).
- **Its premises are sizes only:** the code's statements, labels and slots within `top`. That the code is `ordered`, which `renumber` needs, is proved (`ordered-of`, #467). `ordered` is `numbered` without its uses' check, which no proof relies on.

**The induction, `pass-refines`.**
- **The claim:** for every tree `Supp n c r` covers, in contexts that agree on the loop (`InLoop`), `cmp n`'s code does what `reval n` does (`NodeSim n n`). The proof is by induction on the fuel.
- **What `Supp` leaves out:** only a chain ending in a lone operator; it covers every form `lower` lowers (#436). It asks of a destructuring's patterns that each local's index be below `top` (`SuppPat`). Shapes that both sides take for `Unsupported` are covered.
- **`try` (`SuppCatch`, #3710):** covered with a `catch` and no `else` or `finally`, when the body's own code declares nothing (`Mild`), and it ends or throws (`Calm`). `reval` handles a throw as the machine does (`rv.resumed`): in the world where the `try` began, and not at all once the current module has a new binding, where both refuse (R1565, #3140). `proofs/TryPrint.antt` shows both of calls with one literal, in sequence, blocks and nested `try`s, with any method bodies (`proofs/SaysHeard.antt`'s `says-hears` and `says-hears-in`); `proofs/TryBroken.antt` runs one under a broken pipe.
- **The dispatch:** `main-node` dispatches on `node`'s `same_head` tests. It never needs the head itself, which would need the head codes to be injective. Each kind has a lemma about its own clause (`X_node` against `X_r`, below), covering every argument shape (`call-any` ... `ref-any`). `sim-eq` and `unsup-eq` carry a lemma to equal code and runs.

**What a node's lemma says.** `Simulates c rc code run` says, for every build `b` (`SimAt`), three things:
1. **The code only appends** (`Extends`), and keeps the build's counters in order:
   - labels and merge slots only grow below `top`;
   - temporaries are numbered (`TempsOK`);
   - its labels are placed once, within its range (`Fresh` of `placed`).
2. **Walked from its first statement, it does what the run does** (`Sim`), from any machine with these premises:
   - `Agree`: the same process, and each local's slot holding `reval`'s local;
   - `Room`: the merge slots past the locals, below `top`;
   - `InRange`: its labels in the code's range;
   - `CtxAgree`: the index target reads `reval`'s, slots are named alike, and the innermost `for`'s element operand reads `reval`'s element (`RCtx.elem`).
3. **What `Sim` says,** per flow:
   - **On a value:** the walk reaches the code's end, its operand reads the value (`Stable`), the earlier values are kept (`Keeps`), and the state still agrees.
   - **On an exception:** the walk ends with it, from a machine that still agrees, so a `catch` around it goes on from there.
   - **On a `return`:** the run ends with it, and `reval`'s process.
   - **On `break` or `continue`:** the walk reaches the innermost loop's label (`Jumped`); after a `break`, the loop's result slot holds the break's value (`JumpedV`). Outside every loop a `break` or `continue` throws `Unsupported` in both. So no run ends with `continued` there; one ends with `broke` only for the loop of a `for`'s later clause standing alone (`proofs/TreesAgree.antt`'s `lone_clause`), which `desugar` never makes, and nothing is said of it.

`NodeSim n f c rc r` is `Simulates` for `cmp`'s and `reval`'s own code.

**Composing.**

| Lemma | What it composes |
|---|---|
| `ext-trans`, `ext-emit` | Extensions in a row. |
| `walk-then`, `sim-then`, `jumped-then` | A walk that keeps the values, before a part's walk, `Sim` or jump. |
| `then-sim` | Two parts in a row (`then_r`). |
| `node-via` | A node whose clauses reduce to code with a lemma. |
| `room-at`, `in-range-at`, `ctx-later`, `stable-later` | The premises, carried to a later part. |
| `reval-len` (`proofs/RevalLen.antt`) | `reval` keeps the number of locals. `values-len` by facts' `State` (`keeps-each-view`). |
| `reval-aged` (`proofs/RevalAged.antt`) | `reval` keeps world age's invariant (#3375): the store aged (eval's `Aged`), the handle `RState.at` at most `newest`, the version growing; facts' `Keeps` at the preorder `R`, every call by eval's `perform-ages` (#2813). |
| `then-elim` (`proofs/RevalMonad.antt`) | reval's threading is facts' `State` monad (#838): `then_r` is `bind_view` through `flow_value`, `values_r` is `each_view`, a flow giving an `A` is facts' `Step Stop A` (#864: `FlowP A`, with `value`, `threw`, `broke`, `continued`, `returned` and `starved` pattern abbrevs, so a split on how a node stopped is one `stop` arm unless the cases differ), reval's step is facts' `St RState Stop` (`flow-core` is `st-core`), `Vals` is `FlowP (List Value)` and `Prep` is `FlowP (List RArg × List RArg)`, and `values_r` is `Control`'s `mapM`, builtins and global stores are zooms through `process_lens`, and locals are an `Indexed` instance (`local_ix`). They compute as the hand-written splits did (`Refine`'s loop simulations state their steps in this form); `then-elim` states the old split for lemmas written in that shape. An invariant of reval's state follows from the library's rules (`keeps-view-step`, `keeps-split-step`, `keeps-each-view`, `keeps-zoom`), not a lemma per node. |

**The nodes.**

| Node | Lemma | How |
|---|---|---|
| literal, `void` | `literal-any-node`, `void-node`, `literal-sim` | No code for a value; `unreachable` for a wide integer. |
| global | `global-any-node` | `global-read-run`; inside an index, `end` and `begin` are the target's `lastindex` and `firstindex` (`index-end-run`). |
| local | `slot-any-node`, `slot-node` | The slot holds `reval`'s local, or both are undefined. |
| assignment | `set-slot-node`, `set-global-node` | The value's code, then the store (`assign-walks`, `assign-global-walks`). |
| sequence, block, `let` | `seq-node`, `seq-list-sim`, `block-node`, `init-plain-node`, `init-block-node` | Parts in order; `newvars-sim` makes a block's locals undefined. |
| call, tuple | `vcall-sim` (`call-any`, `tuple-any`) | The arguments' values (`values-sim`), then the builtin (`call-step`; `Callable`). |
| a call's callee | `CalleeSim`, `global-callee`, `slot-any-node` | The callee's statement simulates `callee_r`: a global of Main's read, or a local's (#745). `mcall-sim` and `kw-sim` take it as a premise, so another kind of callee needs only its `CalleeSim`. |
| keyword call | `kw-sim` | Julia's first pass (`prep-sim`, `PSim`), the keyword values left for later (`args-sim`, `ArgsRel`) and the blocks', their tuple, the NamedTuple type called on it, the positional arguments left for later, then `Core.kwcall`'s call (`kwcall-step`: the call that the machine chooses, as `reval`'s `kw_res` does, #2046). |
| `&&`, `||`, `if` | `diamond-sim` | One shape for all three: condition, branch, two arms into a merge slot, the slot's read (`merge-read`, `agree-past`). |
| comparison chain | `chain-sim`, `links-sim` | Each link branches to the chain's `false` label (`LSim`). |
| `while` | `while-sim`, `while-run` | By induction on the iterations; the body in `loop_ctx`, with the loop's result slot (`merge-held`). The slot is set to `nothing` before the condition's branch out, and read at the exit (`merge-read`), where a `break` leaves its value (`JumpedV`). |
| `for` | `for-sim`, `for-run`, `for-break` | The iterable, `iterate` of it into a state slot past the locals; then by induction on the iterations: the slot's read (`merge-read`), `===` and `!`, the branch to the exit, the element and state (`getfield`), the body in `for_ctx`, `iterate` again into the slot (`agree-past`), and the jump to the top. The result slot is set to `nothing` before the branch, and read at the exit, as `while`'s. A later spec's `break` reaches the outer loop's exit, with the outer loop's result slot (`for-break`, `result-held`). Each step is a `Sim` bound to the rest (`bind-sim`). |
| destructuring | `destructure-any`, `fast-sim`, `whole-sim`, `unpack-sim`, `unpack-args-sim`, `assign-each-sim` | From a tuple literal of as many elements, their values, each pattern assigned its value's operand, then `Core.tuple`; otherwise the value once, then per pattern `indexed_iterate`, `getfield` 1 into the pattern, and `getfield` 2 for the next state. A pattern's code takes operands that read their values stably (`OpSim`); a target is assigned (`pat-slot-sim`, `pat-global-sim`), and a tuple's parts recurse, by induction on the fuel. |
| a `for`'s element | `elem-node`, `take-slot-node`, `take-global-node` | The context's element operand (`CtxAgree`), read or stored (`assign-walks`, `assign-global-walks`). |
| `break`, `continue`, `return` | `jump-sim`, `break-sim`, `return-sim`, `return-bare-sim` | A jump to the loop's label (`InLoop`); a `break` sets the loop's result slot first, which `InLoop`'s `loops_held` places past the locals (`hold_slot` keeps the frame holding it); or the run's end (`ret-walks`). |
| indexing | `ref-sim`, `indices-sim` | `x`'s code, the indices in `at_index` (whose target is `x`'s operand), then `getindex`. |
| `Unsupported` shapes | `unsup-sim`, `unsup-node` | Both sides take them for `Unsupported`. |

`values-sim` and `indices-sim` are folds of one step, `cons-sim` (#463): an element's flow, then the
rest's values, as `reval`'s `cons_r` combines them; `cons-stops` is their `-stops`.

The steps of one statement: `global-walks`, `slot-walks`, `performed-sim` (a call), `assign-walks`, `gotoifnot-walks`, `goto-walks`, `goto-at`, `newvar-walks`, `unreachable-walks` and `ret-walks`.

### Against the tree evaluator (`proofs/Front.antt`, `proofs/Programs.antt`, `proofs/EvalFuel.antt`, #336 pass (ii))

The refinement theorem relates the code to `reval`. These proofs relate `reval` and the lowered code to `eval`'s tree evaluator, an independent semantics of M4's subset. So lowering is proved correct against it.

**The theorems, from the program down.**
- **`program-lowers`:** an M4 file, run by `run_program` with enough fuel for each statement, ends with the outcome of `e.run` over the whole file. Its process's globals match `eval`'s state, and its trace is `eval`'s trace: the same events, the uncaught exception included (#367).
  - Nothing is claimed when `eval` runs out of nesting fuel.
  - Premises: each statement is M4 (`StmtOk`, within `lower-refines`' size bounds), and an inner `toplevel` is not empty (`NestOk`).
- **`prog-runs`:** the statements run in turn, against `evalS`, `eval` per statement, as Julia's `include` runs them.
- **`m4-lowers`:** one statement. It is `m4-hears`, which holds under any binding and composes `lower-hears` with `corr` through `resolve-flat` (an M4 statement resolves with every name a global, and with no error or warning), at the streams with no reply left, which answer as the refusing binding does (eval's `no-replies`, `SameAnswers.antt`).
- **`corr`:** the induction on fuel over `M4`. `eval` of an expression corresponds to `reval` of its translation (`glob (dsg m x)`, `2 * n ≤ m`) at the same fuel: the same outcome (`OutRel`), and states that stay matched (`Matches`: the same globals, each assigned, and the same output). `eval`'s side is its state beside the binding's (`State × S`, #3852), and the two runs leave the binding in one state, whichever binding it is.

**The forms' correspondences (`StepRel`).**

| Form | Lemma |
|---|---|
| Sequences | `seq-corr` |
| Assignment | `assign-corr` |
| `&&` and `||` | `and-corr` and `or-corr`, through `decide-corr` |
| Calls without keywords | `call-corr` |
| Calls with keywords | `call-kw-corr`, through `fold-corr`, `args-corr` and `rest-corr` |
| Comparison chains | `chain-corr` |

Calls with keywords (#2046, option B): `eval` builds and interns the keywords' NamedTuple type and runs `Keywords.kw_call`, as `reval` does. Its first pass, `prep_e`, walks the spine from the left, so `Front` reads it as a fold over the arguments (`foldP`, `prep-fold`) and relates the fold, from any accumulated arguments, to `prep_r` (`FoldRel`, `fold-corr`): a translation is a name or a literal exactly when the expression is an atom (`simple-atom`), so both sides keep the same arguments to read later (`ARel`, `AsRel`). Then `args_e` against `args_r` (`args-corr`), the names' type (`type-step`, by `syms-agree` and `apply-step`), the tuple, the type's call, the positional values and `Core.kwcall` (`rest-corr`). Both read the same names (`names-m4`, `keys-m4`).

**Supporting results.**
- **`supp-m4`:** every translation meets `lower-refines`' premise.
- **`eval-mono` (`EvalFuel.antt`), `reval-mono` (`RevalFuel.antt`):** a run that doesn't run out of fuel is the same with any more, over any binding (`fa : Answers S`, #3852). `reval` has two fuels, its own and the one each call gets (`Calls.fuel`), and its law holds with any method bodies and for more of either (#2813); `reval-one` is the case where one number is given for both.
- **`eval-cut`, `reval-cut` (the same files):** a run with more fuel goes on from where a run cut short stopped (RFC 01's limit law, on the trees). The cut run's trace is a beginning of the longer one's, and the longer run leaves the binding in the state that further exchanges, told or asked, lead to from where the cut run left it. Running out leaves every form at once, so both evaluators share one rule for a step on (eval's `lemmas/Ahead.antt`). `reval`'s holds with any method bodies, a call's own run by eval's `perform-grown` (`lemmas/AheadRun.antt`); its forms are in `RevalAhead.antt`.
- **`eval-unread`, `reval-unread` (`Unread.antt`):** where the binding is two lists of replies, a run leaves the replies to writes past its trace, whether it finished or ran out, `reval`'s with any method bodies.

**Found by these proofs:** `eval` required a chain's last comparison to give a `Bool`. Julia returns it as it is (#499).

### A claim about a program (`proofs/Claims.antt`, #356)

A first worked use of the theorems above, from a program's bytes to what the binary does
(`docs/design/proofs-about-programs.md`). `greater`: for every `Int64` in Main's `n`, `run_one` of
`n < n + 1` goes on with `true`, or `false` at `typemax(Int64)`, and leaves a process matching
`eval`'s state, so nothing is printed. The front end and `eval` compute in the kernel (`eval-is`),
one `grind` gives the Int64 fact (`succ-less`), and `stmt-runs` carries it to `run_one`. Lexing in
the kernel opens `util/unicode`'s grapheme table, so `lower` names that crate directly.

`proofs/Stable.antt` (#2112) states type stability semantically, as Jules's Def. 4.4(1) would be with
a sound inference: `Stable In P x R`, every run of `x` on an input of kind `In` that goes on gives a
value `R` accepts. `same-run` shows two "every fuel past `k`" claims name one value, so `stable-of`
turns a claim like `greater` into stability (`greater-stable`). `and-unstable` shows `0 < n && n`
stable for neither `Int64` nor `Bool`, from its runs at `n = 5` and `n = 0`.

### A type checker over M4 (`proofs/Check.antt`, #2127)

A checker whose every accepted statement is `Stable` (design on #2127). Its first part is the table of
builtin calls: a row names a builtin, its arguments' types over `Int64`, `Bool`, `Float64` and
`Nothing`, and the call's type, as Julia 1.14.0-rc1's `Base.return_types` gives it. `RowOk` says
`eval`'s builtin agrees: on values of those types the call throws (never `StackOverflowError`) or gives
a value of the row's type, and leaves Main's globals as they were. `table-ok` proves all 2022 rows, each
by computing the call on symbolic payloads (`row-0` to `row-4`, by arity); the divisions split on a zero
divisor and on `typemin ÷ -1` first, `^` on a negative power, and `Bool(x)` on `x` being 0 or 1. `optype-ok`
gives the row `optype_in` finds. The rows are `Base.return_types` itself, wherever it is one checked type
(1306 of them `tnone`: no method), as `tools/julia/check_coverage.jl rows` lists them: the arithmetic,
bitwise, shift and comparison operators, `^`, `mod`, `fld` and `cld` of none, one or two arguments over
`Int64`, `Bool`, `Float64` and `Nothing`; `+`, `*`, the bitwise operators and the divisions of three
of those, and `+` and `*` of four numbers; unary `- ! ~`; the conversions `Float64`, `Int64` and `Bool` of
none to three (but `Int64(::Float64)`,
whose builtin the kernel can't yet split on a symbolic float); and `println`/`print` of up to three. A script
quoted in the PRs that added them (#2149, #2178) wrote them. On 10082 sample calls Verne's binary printed what
Julia printed, but for 15 powers with a float or a negative literal exponent, which Verne refuses (a throw,
which a row allows; #793, #940).

`proofs/CheckSound.antt` is the checker. `chk n g x ≡ some t` reads "with Main's globals declared by
`g`, statement `x` has type `t`"; `n` bounds the nesting. `chk` follows `eval`'s own recursion, one rule
per `eval` clause (`chk_seq`, `chk_call`, `chk_args`, `chk_assign`, `chk_short`, `chk_node`), and each
rule has its soundness lemma over any evaluator a checker is `Sound` for. `chk-sound` ties them together
by induction on the nesting: from a state whose globals `g` types (`Typed`), `eval` with fuel `≥ n` gives
a value of type `t` and a state `g` still types, or throws, but never `StackOverflowError`. That last part
is what `chk-stable` needs: `stmt-runs` claims nothing of a run that overflows. `chk-stable` makes every
accepted statement `Stable` for its type; `greater-stable-chk` re-derives `Stable.greater-stable` from it,
and `and-refused` shows the checker refuses `0 < n && n`.

Where Julia's inference would conclude otherwise: a global's type is its declaration in `g`, as
`global n::Int64` declares it (Julia infers `Any` for an undeclared global); inside a statement, `x = e` is
accepted only for `e` of `x`'s type (Julia converts), while a top-level `x = e` re-declares `x` (below); `a && b` with a right side of type `T ≠ Bool` is refused (Julia gives
`Union{Bool, T}`); a name is typed if declared, or if Base gives it a constant of a checked type (`nothing`, `Inf`, `NaN`,
through `base_name`, as Julia infers a `const` global; `nothing-checks`); a chain is checked only when every
comparison that runs is a `Bool` or throws.

Source lowering (#2265) starts at `to_expr` or `parse_top`. The private comparison head from
`source` becomes ordinary calls joined by `&&`. Each link reads its operator in scope before
its operands. A name in the middle is read again. An expression there runs once, saved with
`SsaLet`. A dotted comparison breaks the chain into separate scalar runs. A compound operand
shared with the next broadcast is evaluated before its run. `finish_links` evaluates runs and
broadcast arguments in order, then calls the undotted operators and combines the results with
`Base.&`. The broadcast path accepts numbers, strings, symbols, characters and `nothing`. Other
shapes still need Base. A type variable between bounds stays a bound. Raw `ast::Expr` for
the M4 tree evaluator keeps its fixed builtin comparisons.

Comparison chains (`a < b <= c`) follow `eval`'s `chain`, `first`, `link` and `finish`. The checker's view of
a chain's state (`CTy`) is a comparison done with its right operand's type, or an operator waiting for
its right side, or stopped; `CRes` says what a step of `eval`'s `Chain` claims for it. A chain calls each
comparison by name (`named_call`), not through the name's value as a call does, so `Check`'s comparisons are
proved a second time that way (`NamedOk`, `ctable-ok`: each a `Bool`, or no method). A step that always
throws, an operand of type `tnone` or a comparison with no method, stops the chain: in the first comparison,
which always runs, the whole chain throws (`cthrow`, type `tnone`: `n < nothing < 1`, `chain-throws`); later,
since it runs only if every comparison before it held, the chain is a `Bool` or throws (`cstop`: `n < 0 <
nothing`, `chain-stops`). Nothing after a stop runs, so nothing after it is checked. `chain-sound` makes every
accepted chain's outcome its type (`fin-stop`, `link-stop`).

`tnone` is Julia's `Union{}`: no value has it, so a statement of type `tnone` always throws (`chk-throws`: no run
of it goes on). It is the type of a name Base has no value for (`z`, never set: `z-throws`), of a call
`Base.return_types` finds no method for (the table's `tnone` rows, each proved to throw:
`nomethod-throws`), of any block, call, assignment or `&&`/`||` that runs a `tnone` step
first (`res-none`), and of `a && b` or `a || b` whose left side is any type but `Bool`: a `TypeError`, as
Julia's "non-boolean used in boolean context", and the right side never runs (`n && true`, `and-throws`). A
`tnone` right side of `&&`/`||` leaves the whole a `Bool`. Julia infers `Any`, not
`Union{}`, for an undeclared global, since it may be set later; the checker's claim holds under `Typed`,
which binds exactly the declared globals.

`proofs/CheckKw.antt` (#2937) gathers what the checker needs to type a keyword call `tnone` again: what
each step of the tree evaluator's keyword call (`e.kwcall`) can give. `Post Q r` is `CheckSound`'s `Res2` on
any state, a value meeting `Q` or an exception but `StackOverflowError`, with `post-bind`, `post-cond`,
`post-elim`, `post-weaken` and `post-defs` (a step on the definitions, zoomed into the state, keeps the
globals). `kw_type-safe`: the keywords' `NamedTuple` type (`kw_type_e`, which is `partial_named`,
`partial_made` and `open_value`) is `open_value`'s value at the handle `partial_g` gave (`PartialTy`), with
the globals kept, or a refusal. `value-safe`: that type called on the keyword values' tuple (`value_call ty
(t ∷ [])`) keeps the globals or throws, but never `StackOverflowError`. `open_value` takes its open arm at
the handle `partial_g` returned, since that handle holds the `UnionAll` put last (`partial-open`, from types'
`intern_by-at`), so no builtin runs the type (`IsOpen`); `bare_ctor` constructs `NamedTuple{names,
typeof(t)}(t)` (`partial_new`, `partial_typed`, `named_with`, `named_made`, `found`), whose exceptions are
refusals and Julia's own errors, and ends in `convert_one`, which `value-safe` takes as a hypothesis
(`ConvSafe`) until the conversions are proved.

A top-level `x = e` re-declares `x` with `e`'s type from then on (layer 10, #2127's option 1a), as an untyped
Julia global takes any value. `chk_top` is `chk` but for such a statement, whose type is `e`'s whatever `x`
was declared, and `env_top` is the declarations after it: `(x, t) ∷ g`, which shadows `x`'s old declaration,
or `g` when `e` throws first. `top-sound` is `chk-sound` for a statement and its declarations: run from a
state `g` types, it gives a value of its type and a state `env_top` types, or throws. So a program's
statements check under `g₀, g₁, …`, each the `env_top` of the one before. A re-declared global's old binding
is replaced, not shadowed, so `Typed` now also asks that the globals' names be distinct (`uniq`, kept by
`bind`: `bind-uniq`), and `redecl-typed` is the lemma. `n = true` with `n::Int64` is a `Bool` at the top
level and re-declares `n` (`redecl-checks`, `redecl-env`); inside a statement it is refused (`redecl-inner`).
An assignment inside an expression still keeps `x`'s type: what a branch leaves would need a join (option 1b).

How far the checker reaches is measured by `tools/typescript/src/check_coverage.ts`, on programs from eval's M4
generator; `#2127` records each measurement. `proofs/CheckAgree.antt`, which that tool writes, holds 15
programs' 78 statements, each the tool's answer, under the declarations before it, as a `refl` proof of the
kernel's `chk_top`, so the measurement's mirror stays checked against the real one. Lexing those programs in the kernel normalizes `⊻` and
`≤`, so `lower` names `util/normalize` directly.

## Exported lemmas (`lemmas/EquivariantReval.antt`, #3540, layer A4d)

`reval`'s run commutes with renaming its versions, over the world asks' replies it took:
`Rattle.lower.specs.Lemmas.EquivariantReval`, with eval's kit (`EquivariantTree`'s `Hyp`, `Over`). Hypotheses:
eval's `Hyp` (`StrictMono σ`, `TailShift`), room at the run's last version, and an aged store at the
start (a builtin's newest version grows only from one, `AgedRun.run_builtin-keeps`).

| Name | Says |
|---|---|
| `rn_rstate`, `rflow`, `rn_ctx`, `RO`, `RH` | The state renamed (its process, its version, its asks replaced), a flow's thrown exception, the context's caught exception; the invariant, from an aged store to one, and a part's law. |
| `rleaf`, `rsame`, `rpure`, `rcond`, `rext`, `rthen`, `rmap`, `rpre`, `rbind`, `rsplit`, `rview`, `rthen_r`, `rvals` | The kit over reval's flows. |
| `world_r-over`, `cast_r-over`, `rcast-over`, `builtin-over`, `bare_invoke-over`, `invoke-over`, `call_vals-over`, `store-over`, `declare-over` | A world ask (the reply taken again), a pointer cast (its reply taken again, #3380 K2), a builtin, its call without method bodies, a global stored or declared. |
| `kw-over`, `call-over`, `node-over`, `while-over`, `for-over`, `catch-over`, `finally-over`, `destructure-over` | Every form. |
| `reval-over`, `reval-rn` | **The law:** every run is `Over` its replies, by induction on the fuel; as an equation, `reval f (rn_ctx σ c) r (rn_rstate σ (taken ++ rest) s) ≡ (rflow σ fl, rn_rstate σ rest s')`. |

## Exported lemmas (`lemmas/FromSource.antt` and the functions read with it, #3906)

What a function of Base does, read from its text. The text is a constant that `BaseSource.run_base` parses, lowers and
runs as Base's, and a call starts in the process that leaves, so a law speaks of the text and not of lowered code.

| Name | Says |
|---|---|
| `booted`, `of_text`, `after`, `run_call` | How a text ends, and the process it leaves; a process with any trace and heap; a run there of `g(a, …) = f(a, …)` for Base's `f`. |
| `Returns p f d e vs v` | In the process `p` (`of_text src`, `base_process`, or that with one more text), `f` on `vs` ends with `v` at the call depth `d` and the fuel `e` and at any larger ones, through any binding. The binding's state, the trace, the heap, Main's names and the caller's variables stay; the store of types may grow. |
| `Exact`, `returns` | One run at the limits `d` and `e` with an empty trace, which the checker computes with the words as variables, gives `Returns` (by eval's `larger`, #3931, and `run_from_with-quiet`). |
| `shr-word`, `xor-word`, `mul-word`, `sub-word` | The number that the evaluator's `>>`, `⊻`, `*%` and `-%` give on two `UInt64`s. |
| `through`, `either` | For a callee whose branches depend on its arguments: its end, shown apart, brought back to the caller; and an end for each value of a branch's Bool. |
| `Drive.drives` | A run told by a script (#4423): `finish` computes to the end, `pick b s` to the next branch, whose condition is `b`, and `into s1 s` enters a call. What is left to prove are the branches' conditions, and that the call's arguments and state are what the script says. `calc n o v s` computes to the next call of the builtin `n`, whose operator gives `o`, by a law the value `v` (`Operators` has laws for `%`, `÷` and `==`). |
| `Drive.Did`, `known v g s` | A script's step for a call whose law is proved (#4423): the callee gives `v` and makes `g p` of the process `p`, and its body isn't run again. What is taken for granted is `Did`, which a law gives at any depth and with any fuel from some on. |
| `Rounds.rounds` | A rule for loops (#4423). If each round from the loop's head ends the run with `Post`, or is back at the head with the invariant kept and a number fallen, then with enough fuel the run ends, with `Post`. |
| `Rounds.rounds-with` | The same where a round needs `M` steps more, for a function that it calls. |
| `Calls.Calls bs w p q h vs v d e` | A call's law in any process (#4423), not only in one text's: where the bodies are `bs`, the version is `w` and the process is `p`, calling `h` on `vs` gives `v` and leaves the process `q`, whatever the frame, the binding and the depth and fuel from `d` and `e` on. |
| `Returns.body-returns`, `returns` | From a law `Calls.Body` to the machine (#4578): with the body's first statement next and a caller waiting, some number of silent turns lead exactly to where the caller goes on. |
| `Costs.Takes`, `Costs.Costs`, `Returns.returns-in` | How many turns a body, or a call of it, takes for given arguments; and the same shortcut with that number. `Costs.takes-by` counts by the script that proved the law, `Tally.tallies` is why that is right, and `Rounds.onward` is the rule for a loop. |
| `Calls.enters-calls`, `Calls.ready-calls` | Where a call's law comes from: from `Enters` (dispatch finds the method, and its body is this code) and `Body` (what that code does), or from a builtin's answer. |
| `Calls.at-value`, `Calls.at-name`, `says v q s`, `reads v s` | A call's law as one step of a `Drive` script: `reads` takes what a name stands for as given, and `says` what the call gives. |
| `HashSource.hash-from-source` | `hash(x::UInt64, h::UInt)` from rc2's `hashing.jl:55` to 75 returns `base`'s `hash_uint64 x h`, for every `x` and `h`; `hash_mix_linear-from-source` and `hash_finalizer-from-source` are the same for its two parts. |
| `MidpointSource.midpoint-from-source` | `midpoint` of two `Int64`s (rc2's `array.jl:2309`) returns the word of `lo + (hi - lo) ÷ 2`, the difference taken as an unsigned word. |
| `DecimallengthSource.decimallength-from-source` | Ryu's `decimallength` of a `UInt32` (`ryu/utils.jl:113`) returns the number of decimal digits, `digits v`: eight branches, by `through`. |
| `Loop.loop`, `TwoWords.law` | A loop whose measure falls on every turn gives the result of its recursion; the same for a loop over two words, from a plan of its slots, test and call. `NdigitsSource` and `GcdSource` use them: `ndigits0znb` for a base below -1, and the generic `gcd` of two `UInt64`s. |

**A method that Verne's prelude has.** Its law speaks of `base_process`, and is stated in
[`prelude_laws`](../prelude_laws/README.md), where `P` is that process as a value and `base-is : base_process ≡ P`:

```antt
from Rattle.lower.specs.Lemmas.Opened use running
use Rattle.lower.specs.Lemmas.FromSource as fs
use Rattle.prelude_laws.specs.Lemmas.ParsedPrelude as pp

isnothing-exact : (x : ℕ) → fs.Exact pp.P (bytes "isnothing") 6 30 (int x ∷ []) (bool false)
unfolding running
isnothing-exact x S fa σ hp = (refl, refl, refl, refl, refl, refl)

pub isnothing-base : (x : ℕ) → fs.Returns base_process (bytes "isnothing") 6 30 (int x ∷ []) (bool false)
isnothing-base x = rw pp.base-is (fs.returns pp.P (bytes "isnothing") 6 30 (int x ∷ []) (bool false) (isnothing-exact x))
```

The checker runs that one call and none of Base's source, so the law costs what its method costs (#4420). A law that names
`base_process` alone and computes runs Base's whole text, for about 42 of the 50 million steps a declaration may take.

**A method that it doesn't have yet** is a text here (`of_text`), as the ones above.

A next function without a branch on its arguments needs its text, its `Exact` law by `refl`, and the numbers its words are
(`MidpointSource`). If the `refl` is refused, the message names a definition that `Opened`'s lists lack, or the word isn't the
evaluator's: that one wraps each operator's result to 64 bits. With branches, run the body up to the statement before each
one (`cut`) and go on from there with a Bool variable for its value (`with_bool`), as `DecimallengthSource` does. A loop
needs a measure that falls (`Loop`, `TwoWords`).

## Running programs

`specs/Run.antt` (#335, layer 3). A program's statements are its top-level expression's arguments,
with a `toplevel` among them flattened (`flat`): JuliaSyntax gives `a; b` on one line of a file as a
`toplevel` inside the file's, and `include` runs each of its arguments as a statement of its own, so
`y = 2; local y = y` lowers its second statement knowing `y` is a global. Each statement has `fuel`
steps of its own. For scope resolution, `names` includes the globals, of any type,
even those without a value. Julia 1.14 tests `binding_kind(m, x) === PARTITION_KIND_GLOBAL`
(JuliaLowering's `is_defined_and_owned_global`, rechecked for #336). A name only declared
(`global x`), a constant and an import do not count. Assigning one in a soft scope makes a local
without a warning.

`run::lower_in` borrows the bindings of the module that a statement runs in. Scope resolution
looks for a name in them only for a possible soft-scope warning (`scopes::Known`). Closure
naming sees all the bindings. Each lookup can still scan the whole slice. Callers with two
lists of names can use `run::lower_stmt_warns`, which shares the same lowering code. Both give a
`run::Lowered` (`code`, `bodies`, `warns`, `defines`, `naming`).

**The front phases as types (#4054, layer 2; ADR 0013; `specs/Phases.antt`).** Each phase and pass is a
unit type with one `run`, whose contract is one spec function:
- `ExpanderPhase::run(e)` (`ph.expander`) is the source step (`source`); `to_expr` calls it. Its result is
  an `Expanded`, which only it makes outside this crate. The module step, `in_module`, is still applied
  per statement by the drivers that run a module's source, and the statement runner still takes `Expr`:
  `lower_in` and `lower_stmt_warns` wrap a statement of an expanded program with the crate's own
  `Expanded::within`.
- `run::LowererPhase::run(known, others, g, k, e)` (`ph.lowerer`) calls `DesugarLowererPass::run`
  (`ds.desugar`), `ScopeLowererPass::run` (`sc.resolve`), `ClosureLowererPass::run` (`cl.named`, only when
  the statement defines something) and `LinearizeLowererPass::run` (`lw.lower_at`, `lw.defs_at`), then
  numbers the code. `ph.lowerer` is `Run`'s functions gathered (`rn.lower_stmt`, `rn.stmt_bodies`,
  `rn.stmt_warns`, `rn.stmt_gen`), so `lower-refines` is stated once, over their composition.

**Base's own source (#2065, `specs/BaseSource.antt`).** `base_source::run_base` runs a file of Julia source
as Base's, from a new process: the small prelude's methods, which a program then runs after
(`run::run_program_from_by`, `begin_program_from`). Each top-level statement is expanded as Base's
(`in_base`, #2449), and a definition of a function Base binds is renamed by Base's path (`base_def`):
`function first(itr)` lowers as `function Base.first(itr)` does, a method on `typeof(Base.first)`. The
statements run with Base open to them (eval's `pr.open_base`), so they may add a method of any of Base's
functions, where a program may add only #2064's. They run in Base (module 1, `Process.current`): a name a
statement binds (a helper such as `_findfirst_rec`) is Base's own (`st.base_globals_of`, read through `Store`), and each
statement's code and bodies are made Base's as they lower (`rn.home`, by `homes::home_ci`, as a user
module's are: `Main.iterate` becomes `Base.iterate`, so a program's own `iterate` in Main never stands
for Base's), and their sites are moved past every program's (`homes::BASE_TEXT`, #2911), so that a report
knows a method of Base's source from the program's. At the end (`seal`) Base is sealed at the current world (`pr.seal_base`): the entries before
it are Base's, and what follows runs in Main. A run that binds a name in Main, changes Main's naming
state, writes anything, or leaves a body that assigns a global or declares anything ends refused,
`R10000`.

Before the seal, Base's submodules are made (`in_sys`, eval's `md.sys_modules`, #2845) and the statements of
`Base.Sys`'s source run in `Base.Sys` (`sys_run`, #3152), as rc1's `Base.jl:149` runs `osinfo.jl` there:
`run_prelude` parts the text at a byte (`split_sys`, by each statement's start, `start_of`), the statements
from it on `Sys`'s, which aren't renamed. Their code is `Sys`'s (`rn.home`), its sites Base's source's while
Base is open (`homes::base_sited`), and their foreign calls go to the reference platform's binding
(`platform::Reference` through `run_program_from_with`, ADR 0010), so `KERNEL`'s `ccall(:jl_get_UNAME, …)`
is `:Linux`. `run_base` is `run_prelude` with no statements of `Sys`'s.

`base_source::base_process` (`BaseSource.base_process`, #2748) is the process every run of a program
starts from: the small prelude (`prelude/`, its README; a constant for each of its files, generated with
their spec `specs/PreludeText.antt` by `tools/typescript/src/prelude.ts`, #2988) parsed file by file
(`parse_files`, #4030: the parser's spec takes steps that grow with the square of a text's length, so a proof
can compute the parse of each file but not of their concatenation; an expression's place still counts from the
start of the joined text, `prelude_text::prelude()`) and run by `run_prelude`, from `SYS_FROM` on in `Base.Sys`, with the `cli` profile's depth and fuel,
kept only if that run ended with Base sealed and Main `kept` (`ran_or_start`, #3937; else a new process, as
for a file that doesn't parse). So its trace is empty (`BaseSource.base_process-quiet`), and a host that
hears a program's events hears none of the prelude's. It
lives here, below the command line, the drivers and the tests, so that each of them can start from it:
the lower driver's `run` does (#2748), and `runs_from_the_prelude` checks that a program run from it
reaches rc1's methods where a builtin defers.

**Constants (#1867).** Desugaring makes `const x = v` the value bound to `#const` (`const_ssa`, a name no
program can write) around `const_decl x`; scope resolution resolves `x` as an assignment's target, so a
local is 1.14's `unsupported `const` declaration on local variable`, and a `const` anywhere in a function
is its validation's `unsupported `const` inside function` (`valid_first`, in tree order with `&` and
before desugaring's errors); a global is `r_const x`, which `cmp` lowers to `declare_const x o` and `latestworld`, `o` the
operand bound to `#const` and the statement's value (`const_node`). `const x::T = v` (#2351) binds
`Base.convert(T, v)` instead, `T` first (`top_ref`, JuliaLowering's `top`: `r_top`, called by `top_call`
with its callee in the call; outside the refinement theorem too). `global const x = v` and `const global
x = v` (#2373) declare `x` global first (`global_const`, from `global_of` and `const_of`), as 1.14 lowers
both, so in a `let` the constant is the module's. `const a, b = v` (#2373) is `v` bound to `#cv`, its
elements taken by `Base.indexed_iterate` and `Core.getfield` into SSA names of their own (`const_name`,
`#c#a`), all before any name is declared, as 1.14 orders it, then each name's `const_decl` in turn; the
statement's value is `v`'s (`const_tuple`, `const_iter`, `const_decls`). From a tuple literal short of the
names it is a `destructure`, so scope resolution gives Julia's short-tuple syntax error (`short`, which
moved here from `Scopes`). A curly's alias, a nested pattern and `const local` aren't supported yet
(#2474). Like the other declarations it is outside the
refinement theorem (`Supp … = ⊥`).

**Typed globals (#2351).** `x::T = v`, `global x::T` and `local x::T`, each with or without `= v`, desugar to
`typed_decl x T` (`T` unevaluated) before any assignment. A global's, inside a method (`in_method` finds the
private slot name), is 1.14's `type declarations for global variables must be at top level, not inside a function`
(`global_type_fn`); elsewhere scope resolution binds `T`'s value to `#gtype` (`gtype_ssa`) around
`r_gtype x`, which `cmp` lowers to `declare_global x o` and `latestworld`, its value `nothing`
(`gtype_node`). For a local, see typed locals above (#2080). Eval converts each later assignment to the global's
type (`store_typed`), and `reval`'s `store_global` does the same, so the refinement theorem covers an
assignment to a typed global. Both check the binding's kind at their version (`find_at`, the frame's and
`RState.at`, #3373), which Refine's `Agree` makes the same; the declaration itself is outside it (`Supp … = ⊥`, #975).

**Definitions (#656).** `cmp` lowers `abstract type t <: s end` to `declare_type t Main.s` (`Core.Any`
without `s`, `sup_operand`), its value `nothing` (`type_decl_node`, #740); a struct to its fields' types
as a method's parameters' (`type_ops`), `declare_struct` and `latestworld`, then its default constructor,
`T(x::FT…) = new(T, x…)` (`method_def` without `declared`, its body `r_new` with no flags), and when a
field's type isn't `Any` (`conv_flags`, `any_flag`) the converting `T(x…)`, its parameters `Any`
(`any_types`): each typed field is `Base.convert(Core.fieldtype(Main.T, i), x)` before `new`
(`new_fields`; Julia tests `isa` first, but `convert` gives a value of its type unchanged), both as
`_defaultctors` defines them (`struct_decl_node`, `default_ctors`, #740). A struct whose body has a
constructor has none of those (#1700): desugar gives it as the struct (`struct_decl … false`) followed by
each constructor, `t(x) = …` written as the call method `(#ctor-self#::Type{t})(x) = …` (`ctor_def`) and
desugared as one (#1850; eval defines it as one of `t`'s), its `new(a…)` calls made `Core.#new(k,
#ctor-self#, a…)`, `k` the field count (`renew`, `new_head`), which `core_call` lowers by `new_node`: with
`k` values, each `Base.convert(Core.fieldtype(#ctor-self#, i), a)` (`conv_ops`; Julia converts only a
typed field's, and `convert(Any, x)` is `x`), then `new_struct` (`new_ops`); another count, unsupported.
`reval` has no program types, so `Refine`'s `Supp` leaves `Core.#new` out. A struct whose fields' types name it (#1008,
`any_names`) is declared in two steps around them (`struct_def`): `reserve_struct`, its value the new type,
kept in the global `#T` after the byte 255 (`self_name`, which no program can write, #3712); the fields'
types read with `#T` for `T` (`ren_types`); then `fill_struct`, which sets them and binds `T`. The struct's
declaration is the binder its field types refer to, as 1.14's `resolve_typegroup` resolves its
placeholder. The callees are qualified, so a
program's own `convert` can't capture them; `function f end` to `Core.declare_global(Main, :f, false)` (#2910: a
method doesn't declare its name, so one on a type of Base's name is the type's), `declare_function f`,
`latestworld`, and `f`'s value (`fn_decl_node`), and a method to those, then `define_method f types k` and `latestworld`
again, as 1.14 does (`method_node`): its types are `Main`'s names, the value of
`Core.apply_type(Main.Type, Main.T)` for `Type{T}` (a statement before `define_method`, #655), and
`Core.Any` for an untyped parameter (`type_op`, `type_ops`). `k` is the body's number in the program: the builder's `base` (the bodies of
the statements before) and the statement's `defs` so far. Each `Def` (the body's names, `#self#`
first; its argument count; its tree) is lowered on its own (`body_of`). `lower_stmt` numbers from
the process's bodies only if the statement defines a method (`base_of`, `has_def`), and
`stmt_bodies` gives the statement's bodies. `run_one` runs a statement with the program's bodies so far
(`run_code`): before the program defines anything (`bodies` none), by `eval_ir`, as before; from its
first definition on, a method's or `function g end`'s (`next_bodies`), by `eval`'s `eval_ir_in`, which
dispatches a call even with no bodies (`g(1)` is a `MethodError`). The refinement theorem leaves definitions out (`Supp` is `⊥` for them), and the M4 theorem
keeps its statements, which define nothing (`flat-no-def`), on the old path: its `MatchesP` now says
the program has defined nothing (`bodies` none). The test `runs_definitions` runs nine programs.
## Exported lemmas (`lemmas/ValidRun.antt`, `ValidBase.antt`, #4391)

What a program computes is valid (eval's `ValidP`): no value in it carries a primitive builtin type's declaration
(`own` in eval's `Valid.antt`: `Bool`, the integers, the floats, `Char`) without that type's form.

| Name | Says |
|---|---|
| `base-sound` (`ValidBase`) | **`base_process`, where every program starts, is `Sound`:** its globals, heap and declarations are valid, and so are the literals of its method bodies. |
| `program-valid` (`ValidBase`) | **A program from there**, through a host whose replies are valid, up to its end or the first file it loads. |
| `run_one-valid`, `run-valid`, `until-valid` (`ValidRun`) | One statement, a whole program, and one up to a load, from any `Sound` process. |
| `HostFits`, `kept-fits`, `bound-fits` | The premise on the host; one of a foreign binding alone, and one beside an environment binding, meet it if the foreign binding does. |
| `Lowers` | Every literal of lowered code is valid. `proofs/ValidRun.antt` proves it (`lowers`) and gives `base-sound` and `program-valid` without it. |
| `marked-keeps` (`ValidMarks`) | `module`, `end`, `export`, `using` and `import` keep the process valid, and the bodies as they are. |

## Whether a program never binds a name (`never_binds.rt`, #4386)

`never_binds(x, fuel, top, p, env)` runs the program `top` once from process `p`, its output dropped, and says `true` only if
no module lies about in `p` (eval's `process_free`), each statement's code passes `top_clean`, and no statement ends in
`unsupported` with the bodies shut that eval's `clean` refuses. It says `false` of a program with `module`, `using`, `import` or
`export`, and of one that loads a file. `specs/NeverBinds.antt` is what it computes, `lemmas/NeverBinds.antt` what a yes
means; its clause `means` states it.

| Name | Says |
|---|---|
| `Means`, `means` | **A yes is a theorem about the program's run**, beside any environment binding that is told each event and lets every write succeed (`RunWith.relaying`, as the binary's is): it ends without asking for a file, and leaves `x` in `Main` and each user module as `p` has it. Nothing is said of Base's own binding. Asked is that `p` and the foreign binding's replies are valid. |
| `EndsIn`, `ends-in` | The same of `end_of`, which gives the process that the program ends in, its output dropped: the told run ends in exactly that process. So what is computed of it is true of the program's end. |
| `end-stays`, `one-stays` | The same through any host whose own run the check looked at: the program, and one statement, whether it ends with a value or an exception. |
| `told-as-dropped` | The check's answer is the same beside a binding that is told the events as with the events dropped, so one run stands for all of them. |

cli's `never_binds` is this from Base's process, through the binary's foreign binding.

## Whether an update of Base changes nothing for a program (`unmet.rt`, #4565)

`updated(changed, news, fuel, top, p, env)` takes Base's bodies anew, `news`, and a mark for each one to take from them. It runs the
program `top` once from process `p` with the marked bodies shut, its output dropped. It gives the process that the program ends in if
`news` has as many bodies, each marked one takes as many arguments and names as many as before, the program loads no file, and no
statement is cut: out of fuel, or in a shut body. Otherwise it gives nothing, which means that it doesn't know. `specs/Unmet.antt` is
what it computes, `lemmas/Unmet.antt` what a yes means; its clause `means` states it.

| Name | Says |
|---|---|
| `Updated`, `updated` | **A yes is a theorem about the program's two runs**, beside any environment binding that is told each event and lets every write succeed: from `p`, and from `p` with the marked bodies taken from `news`, it ends alike (`ProgramUpdate`'s `Ends`). It shows the same and ends with the same value or error, but that an error which lists methods may give other lines and other names of their arguments. |
| `Means`, `means` | The same for any two lists of bodies that differ where `changed` marks it (`Differ`: the premises `shapes` and `kept` of `program-unmet`). `unmet`, without `news`, gives this. |
| `walk-met`, `all-told` | From the check to the theorem's premise: a program that it passes enters no marked body, also beside a binding that is told the events. |
| `Fits`, `differ` | New bodies that fit, and that `patch`, which takes the marked ones from them, then differs as the theorem asks. |

`//crates/verne/cli/update` is the command that uses it.

## Whether a call still picks the same method after a program (`keeps_call.rt`, #4386)

That a program never binds `!=` doesn't say that `1 != 1` is still `false` after it:
`(::typeof(!=))(a::Int64, b::Int64) = true` binds no name. `keeps_call(x, vs, fuel, top, p, env)` asks for both, in one run:
`end_of` gives the process `q` that the program ends in, and `same_call` looks at the call of Base's `x` with arguments of the
types of `vs` there. It says `true` only if

- Base's `x` is the same function in `q` as in `p`;
- the method table of `q` is `p`'s with methods added after it, and each method of `p`'s is live in each world from `p`'s on, or
  in none;
- dispatch's verdict on the call and each added method's signature is a plain no (a question that it gives up on is a `false`); and
- dispatch picks one method for the call in `p`, and the same in `q`. This asks nothing about how the two type stores differ: it
  is computed in both.

**The same method is picked; what it calls in turn isn't asked.** So a yes doesn't say that the call gives the same.
`(::typeof(coalesce))(x::Int64) = 5` gets a yes for `coalesce(missing, 1)`, which is 1 before it and 5 after, since Base's method for
`missing` calls `coalesce(1)`.

A method of `!=` for a struct of the program's own doesn't matter to `1 != 1`. A function that is built in and has no method in
the prelude, such as `+` of two `Int64`s, is a `false`. An argument that is an open type, such as
`Vector`, is a `false`. What isn't asked: whether Verne refuses the call in `q` because the prelude lacks a method of Julia's
(R1584); then there is no answer, and no wrong one. Nor is anything stated about the processes on the way to `q`.

`specs/KeepsCall.antt` is what it computes, and `lemmas/KeepsCall.antt` what a yes means, as the clause `means` states it.

| Name | Says |
|---|---|
| `Keeps`, `keeps` | **A yes is a theorem about the program's run**, told as `Means`' is: it ends in a process `q`, with `x` bound in `Main` and each user module as in `p`; the bodies of `p`'s methods are where they were; and the call picks the method that it picked (`Same_call`). |
| `Same_call`, `same-call` | In `q`, Base's `x` is the function it was, the call has a type to be dispatched on, and dispatch picks for it, in each world from `p`'s on, the method that it picks in `p`. |
| `only-added`, `chosen-as` | The part about tables: one that grew only by methods that the call misses gives the old answer. |
| `picked-runs`, `same-pick` | The part about the method: what the check computed in both processes. |
| `bodies-stay` | The program's statements add their methods' bodies after those that were there. |

cli's `keeps_call` is this from Base's process, through the binary's foreign binding.

## Exported lemmas (`lemmas/ProgramUpdate.antt`, `lemmas/MarksBodies.antt`, #4566)

**Will a new version of Base's methods change what my program does?** The same program, of any number of statements, runs in two
processes that differ in the bodies of Base's methods alone. `changed` says which methods may differ; the others are the same but
for their place in the file (`kept`). A changed method takes as many arguments as before (`shapes`), and there are as many methods.

| Name | Says |
|---|---|
| `program-unmet` | **A program that never enters a changed method does the same under both**: it prints the same and ends after the same statement with the same value or error, in the same process but for Base's bodies (`Ends`). Nothing is asked of the new methods. |
| `program-updated` | **One that does enter them does the same if each such call comes out alike** (`Mends`, asked along the walk of the old program, `Walk`). Changed methods may call each other, loop and throw. |
| `rest-unmet`, `rest-updated` | The same from the middle of a statement, as a program goes on after a file that it asked for. |
| `same-ending` | "The same" is exact unless the old program ends with an error that lists methods: then their places may differ, and after an ambiguous call their parameters' names. |
| `marked-moves`, `load-moves` (`MarksBodies`) | Lowering a statement and the driver's marks read Base's bodies only by their number. |

## Exported lemmas (`lemmas/StatementsBy.antt`, #4418)

`RunWith`'s chain with each statement at top level run by a given function `one` in the place of `run_one_h`. cli's
`lemmas/SessionBy.antt` takes it to whole programs.

| Name | Says |
|---|---|
| `rest-h`, `go-h` | Run by `run_one_h`, it is `RunWith`'s chain. |
| `rest-near`, `go-near` | **Two functions that give the same for every statement, or the second is cut there, give the same chain, or the second chain is cut.** What counts as a cut is a parameter, an ending of a statement. |
| `Limited` | The evaluator's two limits, fuel and call depth, as such a parameter. A refusal isn't among them. |

## Lowering's own names (`specs/Mangle.antt`, #1545)

ADR 0008 makes closure names Exact: `f = x -> x; println(f)` prints `#1` on rc1, as a file and under
`-e`, since Base's loading doesn't touch `Main`'s counter. They come from per-module state, as rc1's
JuliaLowering derives them (`runtime.jl:319-365`, `closure_conversion.jl:319-328`, `desugaring.jl:2607`
and `:2799`), and a module's naming state is a `Gen`: its counter (from 1) and the bindings lowering has
reserved in it. Each derivation is a step of facts' `PSt Gen`:
- `next`, `jl_module_next_counter`: the counter, then one more;
- `reserve others b`, `reserve_module_binding_i`: the binding `b##i` for the `i` its search finds (`hi`
  from 0 by `2hi + 1` while taken, then a binary search below it), now reserved. A name is taken when
  `others` (the module's other bindings) or the reserved ones hold it. The search is Julia's, not the least
  free index: with `hh##0`, `hh##1` and `hh##3` bound it gives `hh##4`, as rc1 does;
- `unique others f`, `module_unique_name`: the counter for a name with a `#`, else `reserve others f`;
- `closure_name others outer self`: a closure's type name, from the outermost function it is nested in and
  its own name (`#->#` for `x -> …`, `#anon#` for `function (x) … end`): `#1#2` at top level, `#h##0#h##1`
  inside `h`, `#g#g##0` for a local function `g` in a `let`;
- `kw_body_name f`: `#f#kw_body#k`, from the counter, in desugaring, before any closure of its statement;
- `generator_name others f`: `#f@generator##i`.

Running a statement borrows the globals of the module it runs in (`run::here`,
`mangle::Bindings`). Only a search for a free binding scans them. It counts every kind of
binding, even one without a value. Callers with an explicit list of names use the same
search. Both have the list as their model.

`name_all` names a list of `Naming`s in turn (`Control`'s `mapM`). `Gen` is `eval`'s: the process keeps
Main's (`st.naming_of`, in its store) across statements (#1578). The tests in `tests/src/mangle_tests.rt` name rc1's
programs' closures in rc1's order and compare with the names rc1 made. `gensym()` is not this: its
counter is the process's (`src/symbol.c:129`), compared up to renaming (M12, #1448).

## Closures (`specs/Closures.antt`, #1578)

`x -> …` and `function (x) … end` desugar to `lambda` (its name `#->#` or `#anon#`, where it starts, its
parameters as a method's, its body). A `do` block's call, which `ast` gives as `do` over the call and the
block's `->`, is the call with that closure passed first (`do_of`, #1660: `f(a) do x … end` is
`f(x -> …, a)`, as JuliaLowering's `expand_do` makes it), so it is named in order with the rest. A method below the top scope is a local function, which its name
takes as a local's value. Resolution makes either a closure (`r_closure`): its body is a method's scope,
inside the enclosing scopes with a frame between them that binds each local visible there to an id of
the closure's own (after its parameters), so its body reads such a variable as its own; it keeps the
captures its body uses (`used_caps`, by `uses`). A statement that defines anything names its closures
before it is lowered (`Run.antt`'s `stmt_tree`): `Closures.antt`'s `named` collects each closure's name
stack in rc1's conversion order, a closure before those in its body (`site_names`, `site_ats`), names
them all from Main's `Gen` with every global's name as the module's bindings (`Run.antt`'s `all_names`),
and puts each name in its closure (`renamed`, found by where it starts); the process keeps the state
after (`after_lower`'s `set_naming`).

A typed rest parameter remembers
whether it used the name Vararg. Only the explicit form `Vararg{T}` needs the usual
binding. The dots in `T...` still work when Vararg is hidden. Scope resolution checks
bindings in the statement.
Before naming closures, `missing` checks the definition for an unavailable slot or a
module binding of Vararg. That list includes constants and imports. A plain rest parameter
and an ordinary type expression still work.

A local function's first method assigns its slot. Later methods extend that first function
and read the slot as it stands (#1732). Assigning an anonymous function always replaces the
value. For a typed binding, `typed_target` finds the same slot inside the conversion.
Only the first method assigns it and converts the value. An explicit `global` in a top-level
block adds ordinary methods to the named global.

A signature reads its types once per definition (#3351). In `let T=Bool; f(x::T)=1; end`,
`sig_type` resolves `T` in the defining scope before lowering. The computed type stack reads
its slot (`tn_slot`, `sig_read`) in order with the other reads and calls. The body needs no
capture for this. Each later method does the same. A hoisted method cannot use an enclosing
slot. Inside a for loop Julia can move the definition outside the iteration, so `sig_limit`
permits no slot reads there either. For a while loop, `before_loop` puts the local methods
of the condition and body before the loop. As in a function body, `strip` leaves the new
instances and assignments in place. Global methods keep their position. Refuse a method
on a function argument or a global also assigned in the loop. A signature that names a
slot of an enclosing function fails at definition, including inside an untaken branch.

A local function has one closure type across all its methods (#3385).
When only unchanged arguments of a named method are captured, collect the
fields of all methods before making that type. Sort by name as Julia does.
Each body reads its own fields by name into its own slots. The first method
can also hold a keyword body (#1851). Writes to arguments, destructuring,
writes in a closure and deeper captures rule out the argument check. An
unsupported capture blocks the whole local function, leaving unrelated
functions and the definition of the enclosing function usable.

Lowering (`Lower.antt`'s closures section): a closure that uses no capture is a struct of its own under
`Core.Function` (`closure_type`), a method on it defined with no name, its signature's first type the
struct (`closure_method`), and a new instance where it stands (`closure_node`). Inside a method or
another closure, its type and method are defined first (`hoist`, before the enclosing method's
`define_method`), and the body only makes it (`strip`: a `new` of the type). A closure with unsupported captures, or
whose parameters' kinds aren't allowed, is unsupported where it stands. Calling one is `eval`'s
`user_call` on an instance (#1578 layer 1). A closure prints as rc1 prints it (layer 3): `print` writes its type name's `singletonname` (`#1`, `#outer##0`, `sq`; `eval`'s `print_args`), `show` its type and fields (`var"#1#2"()`), and its type is `var"#1#2"` (`types`' `push_decl_name`). The tests in `tests/src/closures_tests.rt` run closures and
compare their types' names with rc1's; `tools/typescript/lib/difftest_gens/lower.ts`'s `genClosureRunProgram` makes
programs of them for `difftest lower run`.

## Parity with Julia's lowered code (#368)

Behaviour is the requirement. Statement-level parity with Julia 1.14's lowering (JuliaLowering,
`Meta.lower`) is the direction (the maintainer, 2026-12-20). `bun tools/typescript/src/ir_parity.ts`
measures it: a construct corpus and generated programs go through both lowerings, and two statements
count as the same up to renumbering of slots, temporaries and labels. The measure is informative. A
milestone's forms become a required difftest once their parity is total. On 2026-12-25 it was
10927 of 32557 statements (34%) over 299 generated programs (#368's comment has the tables).

The IR's meaning is `eval_ir`, not its shape. A later pass, optimization or retargeting, is a
rewrite proved to preserve `eval_ir`'s trace (#367). So parity constrains what lowering emits, and
nothing after it.

**Differences kept on purpose**, each with its reason. A program can see these only where the text
says:

| Julia emits | Verne emits | Why | Decided |
|---|---|---|---|
| the annotation macros' hints: `meta` statements for `@inline`, `@noinline`, `@nospecialize`, `@propagate_inbounds`, `@constprop`, `@assume_effects`; `inbounds` statements for `@inbounds` | nothing; the annotated expression; a hint alone is `nothing` ([above](#the-core-tree)); what the effects' and bounds' macros claim is a note beside the code ([Notes](#notes-3913)) | they only hint to the compiler. Verne always checks bounds, so `@inbounds` differs only where Julia's answer is undefined | #2077 |
| `@boundscheck blk` as a block the compiler may skip when it inlines under a caller's `@inbounds` | `blk`, always run; `Base.@_boundscheck` is `true` | no fixed reading matches Julia's inlining choices. Running the check is always safe: it can only turn undefined behaviour into a `BoundsError` | the maintainer's answer B, #2077 |
| a docstring's `Docs.docm` call, when `Docs` is loaded | the documented expression, its text dropped, as Core's `ignoredoc` does before `Docs` loads | Verne stores no docs. Only a program that uses the docstring's value, a `Docs.Binding`, sees it | #2076 |

**Gaps, not decisions:** each is a difference to close, tracked where it says:
- per form: global assignment (#1416), method definitions (#1417), type declarations (#1418),
  local variables (#1419), conditional values in tail position (#1420), loops (#1421);
- by milestone (#368's plan): M5 `latestworld` as a no-op; M6 `declare_global`, typed globals,
  `get_binding_type` and `convert`; M7 `GlobalRef` forms and world age;
- where Verne's code says less than Julia's, so that a translation to Julia's IR can't repair it (#2241's
  research): a keyword call's names (#2046); broadcasting (#2093); a type's own name inside its definition (#1008);
- line-number statements (Julia's `quote (line info)`, 506 statements in the measure): Verne emits
  none. No decision yet; it bears on stack traces and error lines, not on values.

A new difference is added here when it is found: to the first table, with its reason and the
decision, if it is kept, or else to the gaps, with its issue.

## How it is checked

The crate's tests are a package of their own, [`tests/`](tests/). They see the crate's contracts only, so
proving them doesn't prove the crate again (#3266).

- **Proofs:** `desugar` and `scopes::resolve` are proved equal to their specs. Its functions recurse mutually, measured
  by (64 × level + rank) × 2^64 plus a list's length (`proofs/Invariants.antt`). The pops are proved
  in `proofs/Desugar.antt`, with `facts`' `pop-rev`. Eight planted bugs were refused: a hard `while`,
  a neutral `let`, no copy of an outer `for` variable, `local` and `global` swapped, `+=`'s operator
  kept with its `=`, `let` dropped, a keyword argument's name as a variable, and an empty `let` with no
  block.
- **Linearizing:** proved equal to `specs/Lower.antt`, with `ir`'s `pop` read through `popped` and
  `snoc-rev` in the tactic; its measures are desugar's (`proofs/Invariants.antt`). Six planted bugs
  were refused (a branch's join before its `false`, a loop jumping to its exit, `break` and
  `continue` swapped, a slot unnumbered, a chain's operands swapped, merge slots colliding).
- **Tuples** (#378): `tuple_node`, `ref_node` and `has_assign` are proved equal to the spec
  (`proofs/Tuples.antt`: `has_assign-reverse`, since the code reads the elements latest first; and
  `cmp`'s build split by the kind of expression, which the tactic stopped proving at once when
  `node` grew). Five planted bugs were refused (`Base.tuple` for `Core.tuple`, a global's assignment
  missed in a tuple, `getfield` for `getindex`, `Core` callees not resolved, and a false `cmp-head`).
  `tests/src/lower_tests.rt`'s `lowers_tuples_and_indexing` runs tuples, nesting, printing, `BoundsError`,
  `==` and a named tuple.
- **Lowering destructuring** (#378): `unpack`, `unpack_args` (with `iterate_op` and `field_op`),
  `assign_each`, `refold` and `destructure_node` are proved equal to the spec (`proofs/Tuples.antt`:
  `refold-rspine`, a spine put back together is its tree; `destructure-fast` and
  `destructure-whole`, the two paths). Five planted bugs were refused (the element's `getfield` at
  2, the position not advanced, the values assigned from the second, a global target in `Base`,
  and a false `refold-rspine`), and a sixth (the fast path for a longer literal) where the answer
  reads its condition. `lowers_destructuring` runs the swap, side effects' order, nesting,
  `BoundsError` and `local`; 18 hand-picked programs agree with Julia.
- **A program part-way** (#921, [the design](../../../docs/design/machine.md); re-ported from #1166):
  `run::begin_program(root, fuel, top)` is a `Running`, `advance(n, r)` takes it further (a child opened,
  a statement begun, or up to `n` moves of the machine to the first that makes an event; on the recursion,
  a whole statement) and gives `Going::More` or `Going::Over`, and `take_trace(r)` takes out what it did so
  far. The contracts say that `whole_of`, what the program has left to do, doesn't change, and that
  `advance` with `n > 0` ends it or takes it nearer its end (`Nearer`), so a loop over it can't stand still
  (`proofs/Advance.antt`, with `lemmas/Pause.antt`). `run_one` is `begin_one`, then `run_code`, then
  `end_run`. The test `runs_the_same_in_pieces` runs seven programs on both roots, 1, 2, 7 and 10^6 moves
  at a time, and checks that the machine paused at each event.
- **A program through a binding** (#921, the maintainer's decision: keep the recursion, give it the
  environment binding): `run::advance_to(n, r, obs)` is `advance` with its events handed to `obs`, an
  eval `Binding`, as they happen: on the machine at each pause, on the recursion as each step ends,
  inside calls and loops too (`run_one_to`, `run_code_to`, by eval's `eval_ir_to`/`eval_ir_in_to`). Its
  contract is `Taken` (`lemmas/Pause.antt`): the binding heard some events, and what the program had
  left to do is those events before what it has left, so both evaluators hand on the same events, in
  order (`proofs/Advance.antt`). The test `hands_each_event_on` runs seven programs on both roots and
  checks that each event came by itself, the same as a whole run's, with the process left empty.
- **A program through a foreign binding** (#2481, layer 4 of #2479; ADR 0010): `run::advance_with(n, r,
  obs, env)` is `advance_to` with the program's foreign calls answered by `env`, an eval `Foreign`, in
  place, on either root (`run_code_to` and `move_on` run eval's `eval_ir_with`/`s_listen_with`). Its
  contract is `TakenW` (`lemmas/PauseWith.antt`): `Taken` of what `specs/RunWith.antt`'s `whole_of_w`
  says the program has left through `env`'s model from its state, and `env`'s state as that leaves it;
  `TakenInW` likewise of `whole_in_w`. `advance_to` and `advance` are it at `Refusing`, and keep their
  contracts by `lemmas/RunWith.antt`'s bridges (`whole_of-refuse` and its kin: at `refuse`, the `_w` specs
  are `Run`'s). `take_trace` says what it takes (`trace_of`) and leaves (`quieted`); `quieted-taken_w`
  is that the rest is the same, with those events in front, through any binding (`proofs/Advance.antt`).
  `RunWith`'s chain is stated once over a host (`Host S`, #3370): the drivers' answers (`Answers`) and what
  the host does where lowering hands a process's events on (before a statement's code runs, and as a
  statement ends). The `_w` names are it at `kept fa`, a foreign binding alone, which hears nothing and
  leaves every event in the trace, so `PauseWith`'s lemmas are unchanged; `bound heed ba fa` tells an
  environment binding each event as it is made, and leaves the process quiet where it hears.
- **A whole program through a foreign binding** (#2481, layer 4d): `run::run_program_from_with(root, fuel,
  top, p, env)` is `run_program_from_by` with each statement's foreign calls answered by `env` (`run_one_with`:
  the recursion's `run_one_kept`, or the machine's `s_eval_ir_with`), for a host that runs a program at once,
  such as cli's `interpret`. Its contract is `specs/RunWith.antt`'s `run_at_w` of the program's children,
  and `env`'s state as that leaves it (`proofs/Answered.antt`).
- **A program whose `include`s its host loads** (#2355, layer 1): `run::begin_program_loading(root, fuel,
  top, p)` is a `Running` that stops before each top-level statement `include("path")` (a call of
  `include` on one string literal) when the name still holds the current module's own
  `Base.IncludeInto` (#3029). `advance` gives
  `Going::Needs(Load::File(path), statement, r, p)`, and the host runs the file in process `p`, then goes on
  with `resume(r, w, q)`, `w` the file's last value and `q` the process it left. It also stops before each
  top-level `using` or `import` that names a package not loaded (layer 6b; #3208 for `using P: x`, `import P`,
  `import P.x`, `import P as Q` and `import P: x`, `rn.needs_package`; `rn.load_here`: no dots, not `Core`,
  `Base` or `Main`, and no root module of that name, `pr.package_module`), with `Load::Package(name)`: the host
  loads the package, and `after_load(&l, statement, r)` puts the statement back to run again and find it (`rn.again`;
  `lemmas/Pause.antt`'s `reverse-again_kids` relates the code's order to the spec's). Each step keeps what
  `whole_in` (`specs/Run.antt`) says is left, an `Until`: the program's end, or the next `include` and what
  follows it (`proofs/Advance.antt`), and `whole_of`, with the `include` run as any other statement, as
  before. `put_back` hands a host that doesn't load the statement back. The test `includes_run_as_inlined`
  serves six programs' files from memory on both roots, 1, 7 and 10^6 moves at a time: in Main, in a
  module's body, nested, a file that throws, two on a line, and none in a `baremodule`; each does what the
  program with the files' text in place of its `include`s does. `include_requests_follow_the_binding`
  starts with Base and logs each request, including after a change of binding. Other values, and
  missing names, go to ordinary evaluation. Through a binding, `advance_to` hands on what it heard of what
  `whole_in` says is left (`TakenIn`, `lemmas/Pause.antt`: `whole_in` doesn't depend on the trace), as
  `Taken` does of `whole_of`; `take_trace` likewise. `resume_at(fuel, r, w, q)` is `resume` with the fuel
  given (`rn.resumed`'s `running_l`), for a host that keeps only the `Running`, and `child(&r)` the top-level
  child the `include` stopped in, for the host's report (cli's session, #2355 layer 3).
- **Which statement stopped a run** (#360): `run::run_program_at` runs a program as `run_program`
  does and also gives the number of the top-level child whose statement stopped it (`a; b` on one
  line is one child), for `julia FILE`'s `in expression starting at FILE:LINE`; `lemmas/RunAt.antt`
  proves its ending and process `run_program`'s (`run_program_at-run`, exported for the CLI). Three planted bugs were
  refused (a stop numbered 0, the count from 0, a false `flat-parts`); a test checks four programs.
- **`module n … end`** (#2353, layer 3): a top-level child's statements are opened (`rn.open_go`,
  `run::opened`): a module block becomes entering `n` (its head over `true` and `n`), its body's
  statements, then leaving (its head alone); a docstring on a module opens as the module, its text's parts
  before the leaving (`open_doc`, #2828). `begin_one` does a marker by eval's `enter_module` and
  `leave_module`, which set the process's `current` module, and then runs `nothing`. Other statements are
  lowered against the current module's bindings (`rn.here`), and their code and bodies are made the module's
  (`homes::home_ci`, `specs/Homes.antt`: Main's globals become `Module::User(k)`, and `declare_global`'s
  module is the module itself). `lemmas/Modules.antt` proves that a statement that is neither a module block
  nor a macro call opens to itself, is no marker, and run in Main (`Process.current` 0: neither in a user module nor in Base's own source, #2065) runs as before (`run_one-main`), so the M4
  agreement (`proofs/Front.antt`) holds for the statements it covers. The conformance programs
  `module_block.jl` and `module_globals.jl` agree with Julia 1.14.
- **`export` and `public`** (#2354, layer 1): a statement that is `export` or `public` over names
  (`rn.public_of`) is a marker too, `publish`, done by eval's `declare_public` in the current module. In a
  function's body it is validation's `this syntax is only allowed at top level`, as `using` and `import`
  are (`sc.top_form`); below the top level elsewhere (`begin export a end`) it is refused for now.
- **`using` and `import`** (#2354, layers 2 and 3): `using` of module paths (`rn.using_of`, `using_m`),
  `import` of paths (`import A.b as c, .D`: `rn.import_of`, `import_m`, each path split at its last name
  by `item_path`) and `import P: …` or `using P: …` (`rn.names_of`, `names_m`) are markers too, done by
  eval's `use_paths`, `import_paths` and `import_names` in the current module. `lemmas/Pause.antt` proves
  that none of them sees the trace (`marked-after`), and `lemmas/Modules.antt` that a statement whose head
  is none of these is no marker (`plain-marker`).
- **Forms only the top level allows** (#2353): desugaring makes a `module` or `baremodule` block
  `module_block`, its body unread. As the statement itself it is at top level (`top_module`: no error;
  `run` opens it, #2353's layers 3 and 4). Below that, in a function's body, it, a
  `struct` or an `abstract type` is 1.14's validation error "this syntax is only allowed at top level"
  (`top_only true`); elsewhere a `module` is desugaring's "`module` is only allowed at top level" (`top_only
  false`, `jl_first`). Validation's errors (`valid_first`: an `&` anywhere, a `const` or such a form in a
  function) come first, in tree order, then desugaring's. The conformance programs `module_in_function.jl`,
  `module_in_block.jl`, `struct_in_function.jl` and `module_in_function_order.jl` agree with Julia 1.14.
- **Macros in method bodies** (#3064). Resolve the binding before deciding whether an unexpanded
  call can wait. For example, a method can run past an untaken `@warn` branch. Reaching the
  call still stops it. A missing name or a form that needs expansion to check it stops the
  definition with R102. Quotes are data. The check handles ordinary regex groups, escapes,
  character classes and short counts on single atoms. It leaves extended mode, counted groups and other
  PCRE features to the compiler (#924). Byte strings use `unescape_string`. Command literals
  check quotes and leave redirects and pipelines to the shell parser. These checks cannot
  predict every expansion error, including errors in interpolated Julia expressions.
- **Plain jumps** (#1057) keep their target syntax until `check_jumps` has checked the whole statement,
  including untaken branches and uncalled functions. A function cannot jump to an outer loop. A
  `while` condition can break, but a loop header has no continue target. A jump in a header can still
  prevent execution (#962). Quotes and unopened macros hide their arguments.
- **Named jumps** (#962): desugaring makes `break name` or `continue name` (a name other than `_`)
  `label_jump`, and `label_first` reports it after validation's and desugaring's errors as 1.14's lowering
  error `bad_label`: inside a loop, lexically (through a function's or a closure's body, and a `while`'s
  condition), that no `@label name` encloses it; outside any, the absence of a loop. A `@label` block with a named jump stays
  unopened (`unexpanded`, #3068). The command line refuses it with R102. The conformance programs
  `labelled_break_name.jl`, `labelled_continue_name.jl` and `labelled_break_outside.jl` agree with Julia
  1.14, and the scope oracle reads by 1.14's grammar (`set_syntax_version`), as `julia FILE` does.
- **Jumps to `_`** (#962): `break _ v` desugars to a `break` with its value, and `break _` and `continue _`
  to the plain jumps (`jump_rest`). `jump_node` lowers the value's code, sets the loop's result slot to it
  and jumps (`break_to`); `reval`'s `break_r` breaks with it, and `Refine`'s `break-val-sim` proves the
  two agree. `labelled_break_value.jl` agrees with Julia 1.14, and the random statements
  (`testing::statement`) that `reval_agrees_with_lowered_code` and `LowersWellFormed` check draw all five
  jumps.
- **Writes to names of only underscores** (#3625). A source assignment to `_` or `__`
  keeps the right side as a single expression. This preserves its value and effects
  without creating a global binding or advancing the world. A discarded field of
  a destructuring assignment is an empty pattern, so iteration still consumes the
  field. Imports and loop headers keep their names.
- **Names of only underscores read** (#2266): `_`, `__` and the like are write-only. Validation
  (`valid_first`, in tree order with `&x`, before desugaring's errors) reports any `ref` of one, and `break
  __`'s label, as rc1's "all-underscore identifiers are write-only and their values cannot be used in
  expressions" (`under_read`, scopes' `syntax_code 3`). Assigning one reads nothing: `_ = v`, `for _ in xs`, a
  `let` or `catch` variable, and a destructuring's pattern, which `valid_first` doesn't look in. So that
  desugaring reads none itself, a `for`'s later specs don't copy one (`copies`), a keyword `_`'s value goes
  to the body through the local `#_` (`kw_local`; the sorter still finds it by `:_`), and `(; _)` is an
  invalid element. M4 (`proofs/Front.antt`) leaves such reads out, as `eval` reads one as a global. The
  conformance programs `underscore_read.jl` and `underscore_read_top.jl` agree with Julia 1.14.
- **`&x`** (#405): desugaring makes it `invalid`, and `first_err` reports it ahead of every syntax error
  of its statement but validation's earlier ones (a `const` or a top-level-only form in a function before
  it, #2353), as JuliaLowering does; a call whose keyword names repeat is marked
  but kept, so an `&` in it is still found. Four planted bugs were refused. 15 hand-picked programs
  agree with Julia 1.14 as runs and as scope errors, and `m5run` makes `print(&x)` now and then.
- **Repeated keyword names** (#397): `entry_name`, `entries_from`, `kw_name_of`, `arg_names`,
  `names_from`, `mem`, `has_dup`, `by_head` and `first_err` are proved equal to the spec
  (`proofs/Names.antt`); seven planted bugs were refused (the first name's check dropped, `same`
  negated, a bare entry's name dropped, the walk stuck on one argument, the check on tuples, the
  parts checked right to left, the error misnamed). 20 hand-picked programs agree with Julia 1.14
  both as runs and as scope errors (JuliaLowering's order against short tuples, `for outer` and
  conflicts), and `m5run` repeats a keyword name now and then.
- **Implicit multiplication** (#395): `by_head` is proved equal to the spec; three planted bugs were
  refused (`+` for `*`, the case skipped, the callee without its `call` head). 12 hand-picked
  programs agree with Julia 1.14, and `m5run` generates `2x` and `3(…)`.
- **Keyword arguments** (#379): `kw_split`, `sort_arg`, `classify`, `any_kw`, `pos_of`,
  `first_pass`, `prep`, `arg_ops`, `kw_node` and `call_node` are proved equal to the spec
  (`proofs/Kwargs.antt`); eight planted bugs were refused (in eval: the tuple not read, the error's
  condition flipped, `kwcall` misspelled; here: a global not simple, a keyword value pushed before the
  later ones', the blocks' values before the inline ones, a block taken for an argument, an empty
  block taken for a keyword). 23 hand-picked programs agree with Julia 1.14, the order-sensitive ones
  among them (an undefined name read after a keyword value prints), and so do 60,042 generated
  cases; the tree evaluator's `kwcall` (#307) orders the arguments the same way, and the property
  `lowers_as_evaluated` now makes some keyword calls.
- **Calls through a local** (#745): `call_read`, `read_call_r`, `callee_r` and `local_r` are proved equal
  to the spec, and so are `fill`, and `#self#` in `self_call` and `open_method`. Thirteen planted bugs were
  refused (the callee read after the arguments, its slot off by one, a local not lowered or not read, an
  undefined one's scope, `#self#` bound to a parameter or misnamed, a filled default bound before the call,
  not passed or passed twice, and three of these in the spec and the code alike, which `Refine` refuses).
  `lowers_calls_through_locals` runs eleven programs, and `statement` makes some for the property tests.
  12,000 generated programs with definitions agree with Julia 1.14 (`gen_def_run_program`): 9,996 have a
  call through a local, 1,042 a default that reads or calls a global with its own parameter's name, and 474 a
  default that assigns a name. Definitions aren't in the refinement theorem, so what a default's names mean
  rests on these and on `function_default_scope` in the conformance tests.
- **A pattern loop variable** (#390): `for (a, b) in xs` (`spec_pat`, `spec_names`, `takes_of`,
  `the_elem`) is proved equal to the spec; seven planted bugs were refused (a pattern dropped, its
  names declared global, a later spec not copying them, the element resolved to nothing, and three in
  `ast::copy_expr`). 13 hand-picked programs agree with Julia 1.14 (nested patterns, `(a,)`, an
  element too short or not iterable, a pattern spec before or after another), and both generators
  make some.
- **`for outer`** (#338): desugaring (`spec_outer`, `takes_of`) and its resolution (`outers`,
  `check_outers`, `next_outer`) are proved equal to the spec; four planted bugs were refused (the
  iteration's own block searched, a global taken for a local, the element taken by a new local, the
  check made after the block's declarations). 9 hand-picked programs agree with Julia 1.14, and both
  difftest generators make some `outer`; the two differences they found are regressions.
- **Lowering `for`** (#338): `for_node`, `take_slot` and `take_global` are proved equal to the spec,
  and `later` through desugaring and scopes. Six planted bugs were refused (several specs' `break`
  leaving only the inner one, the element as the state, `continue` with no label, the variable's
  slot off by one, every spec but the first not `later`, the next state in another slot).
  `lowers_for` runs ranges, tuples, a number, `nothing`, `break` and `continue` with one and with
  two specs, and the variable reassigned. The difftest found that several specs' `break` leaves
  the whole `for`.
- **Running programs:** `run::run_program` and its parts are proved equal to `specs/Run.antt`
  (`proofs/Run.antt`), with lemmas that name `lower_stmt`'s and `run_one`'s results so that `grind`
  doesn't unfold them. Twelve planted bugs were refused, among them running out of fuel reported as
  a lowering error or as going on, the `uncaught` event replaced, the last value not updated, the
  lowering error's check inverted, the globals' names reversed, a statement's arguments dropped, a
  `block` flattened as a `toplevel`, and false conclusions in two lemmas.
- **Lowering end to end** (`tests/src/lower_tests.rt`, with `expect` and `check`): programs lowered,
  well formed and run by `eval_ir` (calls and globals, `&&`, `||`, chains, `if`, `elseif`, `?:`,
  `let`, `while` with `break` and `continue`, Julia's soft scope in a file, `UndefVarError`s); and the
  property `lowers_as_evaluated`: on 2,000 generated M4 programs in four parts (#3269), `eval_ir ∘ embed ∘ lower` gives the
  tree evaluator's outcome and every byte it prints, on well-formed code (#336). A bug planted in both the
  spec and the code, which the proofs then accept, was caught and shrunk to `(true || 0)`.
- **Definitions' operands are arguments** (#1925): a `Main` global that a definition passes to
  `define_method`, `declare_type`, `declare_struct` or `new` (a parameter's or field's type, a curly's
  head and parameters, a supertype, a constructor's struct) is read by a statement of its own first, as
  1.14 reads it, and `ir`'s `well_formed` accepts the code. `proofs/Args.antt` proves the operands are
  arguments (`type_ops-args`, `sup_operand-arg`, `new_fields-args`, and `all_args-is_arg`: renumbering
  keeps it). `proofs/Operands.antt` proves it of every statement, over every tree (#2035: `lower-args`,
  `body-args`, by induction on the fuel in `cmp-args`), and that every literal is a valid value (#4391:
  `lower-literals`, `body-literals`). `proofs/Slots.antt` proves every slot is in range
  (`lower-slots`, `body-slots`; by induction in `cmp-slots`), given the resolved tree's slots below its
  bindings' (`slots_in`), which `resolve` gives but no proof states yet. `proofs/Ends.antt` proves the code ends with a
  terminator (`lower-ends`, `body-ends`): the `return` `lower_build` ends it with. `proofs/Labels.antt` proves every
  jump is to one of its statements (`lower-labels`, `body-labels`; by induction in `cmp-labels`): every
  form places each label it takes, and jumps only to labels already taken, with fewer than `top` labels. `proofs/Dominate.antt` holds part 5's invariant, that every use of a temporary is dominated by its definition (`Dm`). Each node's new items are a closed segment: the labels they place are the node's own, and they jump only to those or to the enclosing loops' labels. Each use names one of the node's temporaries, which `ys` splits around (`Dom`, which ir's `slice-dominates` turns into `dominates`), or one the context holds. A value's tail lets the parent extend the slice. `for_node-dom` proves `Dm` for `for`, given it for its parts (`DGo`), as the pilot. `proofs/DomSeg.antt` builds a form's `Dm` one lowering step at a time (`Seg`): emit a statement, take a label (pending), place one, or lower a part. A placed label that later jumps go back to, such as `while`'s top, is a back target, and no dominated slice places one. `proofs/DomForms.antt` proves `Dm` that way for `&&`, `||`, comparison chains, `if` and `while`. The other forms and the induction are still to come (#2035). `lowering_m5_gives_well_formed_code` checks whole codes, bodies included, on 1,000
  generated definitions (`lower_testing`'s `definition`), and `tools/typescript/src/ir_parity.ts` counts the
  codes `well_formed` refuses (0; 519 before).
- **Destructuring** (#378): desugaring (`pat`, `tup`, `pnames`, `decl_all`, and `eq_of`'s and
  `decl1`'s new cases, with `eq_of-other` in `proofs/Desugar.antt`) and scope resolution are proved
  equal to the spec. Six planted bugs were refused (a pattern taken on either part, the names in
  reverse, the pattern and the value swapped, the names not assigned, `local` declared `global`,
  and a false `eq_of-other`). The scopes difftest's `scopetle` destructures (plain, nested, after
  `local` and `global`).
- **Tests:** `tests/src/tests.rt` parses programs (through `desugar_first`, outside `#[cfg(test)]` so that
  its proof can be answered) and checks their cores, written as S-expressions and compared with
  `expect`: compound assignment (and `global x += 1`), `let`'s
  blocks (with and without values, and with none), `for`'s copies, declarations, `while`, and a
  keyword argument.
- **Scope resolution, planted bugs:** seventeen were refused, among them E1 and E2 swapped, the
  warning without its lookup, the top scope's assignments as declared globals, a neutral block's
  hardness forgotten, the top scope's globals counted, the environment not restored, `local-def`s
  found before `local`s, and globals checked from the first.
- **The differential test:** [`tools/typescript/src/difftest.ts`](../../../tools/typescript/src/difftest.ts) `lower` runs
  [`driver`](driver) on one top-level expression with some of `x`, `y`, `z`, `i` already globals
  (`scopetle`: assignments, `+=`, reads, `local` and `global` with and without values, `let`, `for`
  with one or two specs, `while false`, `if`, `begin`, nested), and compares its locals, warnings and
  error with Julia's ([`tools/julia/difftest/lower.jl`](../../../tools/julia/difftest/lower.jl)): the locals from
  `Meta.lower`'s slots (a `#k#x` rename counts as `x`), the warnings and the error from
  `include_string` in a module with those globals. 12,000 cases over three seeds agree (and 45,000 more,
  both ops, once it destructured); about 2% warn,
  2% are E1 and 0.6% E2. Warnings are compared sorted: their order is #340's.

  `lower`'s `run` (`lowerrun`) runs whole programs through `run::run_program` and through Julia's
  `include_string`, and compares the outcome and every byte printed. A quarter are programs with
  definitions (`defrun`, #656): one to three methods, long and short forms, typed and untyped
  parameters, redefinitions and second methods, `return`, a body's local, each body calling only
  functions defined before it; then calls of them, printed, some with no method or an ambiguous one.
  The rest (`m5run`) are several statements, some on
  one line with `;`, of assignments, `+=`, `local` and `global`, `let`, `if`/`elseif`, `while` with a
  counter and `break`/`continue`, `&&`, `||`, comparisons, and calls of `println` and arithmetic.
  Its `print` and `println` take keyword arguments now and then (#379: inline, in parentheses or
  not, and after a `;`, a bare name there too; distinct names). It destructures (#378: distinct names, nested, after `local` or `global`, from a
  tuple literal of at least as many elements, from `tt` or from a scalar; 1,572 of 5,000 programs do).
  It runs `for` (#338) over short ranges, tuple literals, `tt` and scalars, with one or two specs.
  Tuples (#378) are held only in `tt`,
  with scalar elements, and meet indexing (`Int64` and `Bool` positions, in and out of range),
  `length`, `==`, `!=`, `===` and printing (nested there): Julia orders tuples with `<`, which M5
  doesn't. 60,000 cases over three seeds agree, with destructuring too; it found that a line's `;`
  statements are top-level statements each.

## Pitfalls

- **flisp's block structure decides counts, not just bindings.** A `for` with two specs copies the
  outer variable into the innermost iteration's block, which also holds the loop's variable; a
  `local-def` and a `local` of one name are two locals. The difftest found each; read
  `expand-let`, `expand-for` and `resolve-scopes` before changing the core tree.

- **`a; b` on one line of a file is a `toplevel` inside the file's,** and Julia runs each of its
  statements on its own, so the second lowers knowing the globals the first made. Running it as one
  statement gave `y = 2; local y = y` the wrong scopes; the difftest found it.

- **`local a, b = 1` is a tuple's destructuring,** `local (a, b) = 1`, not two declarations. A test
  assumed otherwise.
