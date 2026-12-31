# Keyword methods: a survey of Julia 1.14, and the layers for #1851

The issue is #1851, under M7 (#26). A method with keyword parameters, `scaled(x; by = 2) = x * by`, is
lowered by JuliaLowering into several ordinary methods. This page records which, from
`JuliaLowering/src/desugaring.jl` at `v1.14.0-rc1` (`~/git/julia`, `origin/verne/base-1.14.0-rc1`):
`expand_kw_args` (line 2731) and `keywords_method_def_expr` (line 2770), called from
`expand_function_def` (line 3051). Each behaviour quoted below was probed under 1.14.0-rc1, through
`tools/shell/lower_probe.sh` (the lowered code) and `tools/shell/julia_probe.sh` (what a program prints).
Keyword *calls* are #2046: a call `f(x; k = 1)` lowers to `Core.kwcall((k = 1,), f, x)`, and how `Core.kwcall`
reads the `NamedTuple` is that issue's.

## What a keyword definition lowers to

`f(x; k = 1) = x + k` becomes, in this order:

1. **Two function declarations**, `Core.define_method(Main, Symbol("#f#kw_body#1"))` and
   `Core.define_method(Main, :f)`, each followed by `latestworld`.
2. **The body method**, `#f#kw_body#1(k, #self#::typeof(f), x)`: the user's body, with `(meta nkw 1)`
   (the number of keywords) at its front. Its parameters are the keywords, each with its declared type and
   no default; then `#self#`, the function `f` itself; then every positional parameter, defaults dropped.
   Its own first slot is named after it (`Base.method_argnames` gives `[Symbol("#f#kw_body#1"), :k,
   Symbol("#self#"), :x]`), so `#self#` in its body is `f`.
3. **The plain methods**, as for any definition with positional defaults (one per default, each calling
   `#self#` with one more argument), the last one calling the body with each keyword's default:
   `f(x) = #f#kw_body#1(1, #self#, x)`. When no default names a keyword, the defaults are written into the
   call. When one does (`f2(a; b = a, c = b + 1)`), each keyword is bound in turn, in nested scopes
   (`scope_nest` of `make_assigns`), and the call reads them. A default sees the positional parameters and
   the keywords before it: `f2(1)` is `(1, 1, 2)`. A default that names the keyword itself reads the global:
   with `k = 100`, `f1(; k = k) = k` gives `100`.
4. **The keyword sorters**, methods of `Core.kwcall`, one per positional default and the last with every
   positional: `(::typeof(Core.kwcall))(kws::NamedTuple, #self#::typeof(f), x)`. For each keyword in order it
   computes `isdefined(kws, :k) ? getfield(kws, :k) : default` into `#kwtmp#` (with a declared type, the value
   is checked by `isa` first, and a wrong one throws `TypeError(Symbol("keyword argument"), :k, T, v)`:
   `TypeError: in keyword argument k, expected Int64, got a value of type String`). Then, with no `kws...`,
   `isempty(Base.diff_names(Base.keys(kws), (:k,)))` or else `Base.kwerr(kws, #self#, x)`. Then the body call.
   A shorter sorter calls the longer one with the positional default: `#kwcall_self#(kws, #self#, a, 2)`.
5. **`kws...`**: the body method takes the rest as a parameter after the named keywords. The sorter binds it
   to `Base.pairs(Base.structdiff(kws, NamedTuple{(:k,)}))` (`Base.pairs(kws)` with no named keyword) and
   passes it; the plain method passes `Base.pairs(NamedTuple())`.

The body's name is `#f#kw_body#N`, `N` the module's counter (desugaring.jl:2799), taken in desugaring, so
before any closure of the statement is named (`specs/Mangle.antt`'s `kw_body_name`; #1545). A function that
isn't named by a plain name (a call method, `(q::Q)(x; k)`) gives `_` for `f`.

A keyword with no default has the default `throw(UndefKeywordError(:k))` (desugaring.jl:2749): calling
`need(x; k) = x + k` as `need(1)` throws `UndefKeywordError: keyword argument `k` not assigned`, with the
plain method `need(x::Int64)` as the frame.

## What the user sees

- `methods(g)` prints a keyword method's keywords, `g(x; k)`, by reading the body method's argument names
  past its `nkw`. A keyword method replaces a plain method of the same signature: after `g(x) = 1` and
  `g(x; k = 2) = 3`, `g(0)` is `3` and `g` has one method.
- `#f#kw_body#1` is an ordinary global: `var"#scaled#kw_body#1"(10, scaled, 3)` calls the body, and its
  method prints `var"#f#kw_body#1"(k, ::typeof(f), x)`.
- A keyword the method doesn't take throws through `Base.kwerr`:
  ```
  MethodError: no method matching scaled(::Int64; times::Int64)
  This method does not support all of the given keyword arguments (and may not support any).

  Closest candidates are:
    scaled(::Any; by) got unsupported keyword argument "times"
  ```
- A keyword named like a positional is a syntax error, `function argument name not unique`, since the body
  method has both.

## Verne's plan

*Task list frozen at 2026-12-27; the plan is [#26](https://github.com/crutcher/verne/issues/26)'s sub-issues.*

ADR 0011: the tree evaluators stay plain, so the keyword methods are made by lowering, as rc1 makes them,
and evaluation sees ordinary methods. The names follow rc1's, so that printing and `methods` agree.

- **a. This survey**, and conformance programs from rc1 in `tests/conformance/unsupported/`: called with
  no keywords (`kw_def_defaults.jl`), with keywords (`kw_def_calls.jl`, and `keyword_def.jl` from #1784), a
  keyword with no default (`kw_def_undef.jl`), a keyword the method doesn't take (`kw_def_unsupported_kw.jl`)
  and `kws...` (`kw_def_rest.jl`).
- **b. Desugaring**: a definition whose signature has `parameters` becomes `function f end`, the body
  method, and the plain methods. The body's name is a placeholder in desugaring, which closure naming
  replaces with `#f#kw_body#N` before it names the statement's closures, so the counter advances as rc1's
  does. Keywords with defaults and typed keywords; positional defaults beside them. Each keyword is bound by a
  hard `let` in the plain method, in order, around the body call: the same values as rc1's two shapes. Still
  refused: a keyword with no default (`UndefKeywordError` is not one of eval's exceptions yet), `kws...`,
  and keywords on a call method or under `where`.
- **c. The keyword sorter**, in two parts.
  - **c1. Lowered and defined**: each sorter is a call method on `typeof(Core.kwcall)` (`Core.kwcall` is a
    builtin row for its value alone), its parameters `#kwcall_self#`, `#kws#` (a name no program binds, where
    rc1's is a hygienic `kws`; untyped, where rc1's is `::NamedTuple`, as eval defines no method on
    `NamedTuple`'s wrapper yet), `#kwself#::typeof(f)` (rc1's `#self#`, which in Verne's scopes always names
    slot 1, the callee), `#self#::typeof(f)` and the positional ones, one per method
    `methods_split` gives. Each keyword is bound in turn by a hard `let` to
    `isdefined(#kws#, :k) ? getfield(#kws#, :k) : default`, a typed one checked by `isa` against its type
    as written and else `throw(TypeError(Symbol("keyword argument"), :k, T, v))`; then
    `isempty(Base.diff_names(Base.keys(#kws#), (:k, …))) || Base.kwerr(#kws#, #kwself#, x…)`; then the
    body's call. eval defines a method of `Core.kwcall` only on a `NamedTuple` and then a program function's
    type (`sorts_own`). Nothing calls the sorters yet.
  - **c2. Called**: (c2a, done) in a run with method bodies, every call of `Core.kwcall`, lowered from a keyword
    call or of its value, dispatches on `Core.kwcall`'s methods (`eval_ir`'s `s_kw`): a program's sorter where one
    applies, else `keywords::kw_call`'s answer, as before. The tree evaluators define no method with a body, so their
    `kw_call` stands. (c2b, done) what a sorter calls on its way to the body: `isdefined` of a `NamedTuple` by a
    name (`named_tuples::isdefined_of`), `isempty` of a tuple or a `NamedTuple` and `Base.diff_names`, stand-ins
    (builtins.tsv rows) until Base's tuple.jl and namedtuple.jl load, whose rc1 source eval can't run yet. Left
    (c2c): `Base.kwerr` (refused, R4601 today), the keyword `TypeError` and `UndefKeywordError`. The plan as first
    written: `Core.kwcall` dispatching to a program's methods, from a keyword call and from a call
    of its value (a shorter sorter calls `#kwcall_self#`), after #2046's calls land; and what the sorters
    call: `isdefined`/`getfield` of a `NamedTuple` by name, `Base.diff_names`, `isempty` of a tuple,
    `Base.kwerr` (a `MethodError` through `Core.kwcall`, as #2046 reports it), the keyword `TypeError`'s
    text, and `UndefKeywordError`.
- **d. `kws...`**, in parts.
  - **d1. Defined** (done): a rest keyword, last among the keywords, is the body method's parameter after the
    named keywords (`kwd_rest`, `with_rest`). The plain methods bind it to `Base.pairs(Core.NamedTuple())`; a
    sorter binds it to `Base.pairs(Base.structdiff(#kws#, NamedTuple{(:k, …)}))` (`Base.pairs(#kws#)` with no
    named keyword) and makes no `Base.kwerr` check, as rc1's do. Departure: rc1 types the body's parameter
    `Base.pairs(Core.NamedTuple)`; it is untyped here, as `#kws#` is. A call of such a method is refused at
    `Core.NamedTuple()` or `Base.pairs` until `Base.Pairs` exists (#2045, after #2041 and #2043); the
    definition runs.
  - **d2. In a user module** (done): the body's name `#f#kw_body#N` isn't an identifier, and eval refused a new
    function of such a name in a user module (R1510, for an operator's). A name that starts with `#`,
    which only lowering makes, is now declared as in Main (`eval_ir::declare_stmt`). Its type and `repr` print
    without rc1's `var"…"`, in Main as in a module: #3122.
  - **d3.** Splats at a call, `f(x; kw...)`: rc1 merges the groups left to right into one `NamedTuple`
    (`Core.NamedTuple()` first when a splat comes first, `Base.merge` for each later group), and with no
    named keyword calls `f(x)` plainly when it is empty (`Base.isempty`). Needs `Base.merge` of two
    `NamedTuple`s; of a `Base.Pairs` (a forwarded `kws...`), #2045.

Printing a keyword method's keywords (`g(x; k)` in `methods` and in a `MethodError`'s candidates) needs
the body method's argument names, and comes after c.
