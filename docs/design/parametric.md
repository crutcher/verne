# Parametric types (M9, #28): a survey of Julia 1.14, and a design

**Status.** The design direction is decided: RFC 05 (#947, branch `rfc/05`) was accepted as revised on 2026-12-24, and Stage B transcribes Julia 1.14.0-rc1's `subtype.c`. This page is the survey that decision rests on, with a representation, a first slice and M9's task list (#28). Julia sources are from `~/git/julia` (the fork) at `origin/verne/base-1.14.0-rc1`. **S:** is `src/subtype.c`, **J:** is `jltypes.c`, **B:** is `builtins.c` and **G:** is `gf.c`. Each probe ran on 1.14.0-rc1. Papers: Zappa Nardelli et al., OOPSLA 2018 ([paper](https://www.di.ens.fr/~zappa/projects/lambdajulia/paper.pdf)), and Belyakova, Chung, Tate and Vitek, [*Decidable Subtyping of Existential Types for Julia*](https://dl.acm.org/doi/10.1145/3656421) (PLDI 2024).

## 1. What Julia 1.14 does

**Terms.**
- A `TypeVar` holds a name, `lb` and `ub`. It is mutable, so it has identity: `TypeVar(:T) === TypeVar(:T)` is `false`.
- `UnionAll(var, body)` binds it. Applying a type (`P{Int}`) checks each parameter against its declared bounds, putting the earlier parameters into the later bounds (J:2165–2224): `Q{String}` for `struct Q{T<:Integer}` gives `TypeError: in Q, in T, expected T<:Integer, got Type{String}`.
- Parameters may be values. `Vector` is `Array{T,1} where T`, and `Val{3}` is valid.
- `===` on `UnionAll`s pairs the binders, but compares the variables' names and bounds (B:225–233). So `(Ref{S} where S) === (Ref{T} where T)` is `false`, while two separately built `Ref{T} where T<:Integer` are `===`.
- `Vector{<:Number}` names its variable `#T1`. It isn't `===` to `Vector{T} where T<:Number`, though the two are `==`, and it prints in the short form.

**Normalization.**
- When a `UnionAll` is built (J:1065–1112), `T where T<:S` becomes `S`, and a variable the body doesn't use is dropped. So `(Vector{T} where T where S){Int}` is `Vector{Int64}`: the 2018 paper called this wrong, but it is now by design.
- A parameter is normalized when a type is applied to it (J:2559–2575, `normalize_unionalls` J:2267). The variable is replaced by its upper bound when it has no invariant occurrence, and at most one covariant occurrence or a concrete bound (`may_substitute_ub`, J:2239–2265).
  - `Tuple{Tuple{T} where T<:Int}` gives `Tuple{Tuple{Int64}}`.
  - At the top level, `Tuple{T} where T<:Int` stays as written.
  - `Vector{T} where T<:Int` isn't `==` to `Vector{Int}`, but it is with `Int<:T<:Int`.

**Invariance.**
- `A{x…} <: B{y…}` walks `A`'s instantiated supertype chain to `B`'s name. Then each pair of parameters must be equal under `forall_exists_equal`, which checks `x<:y` and then `y<:x` (S:3292–3317, S:3519–3576).
- So `Vector{Int} <: Vector{Integer}` is `false`, and `Vector{Int} <: Vector{<:Integer}` is `true`.
- A tuple is covariant, and so is a `Vararg`'s element.
- `Vararg{T,N}`:
  - a fixed `N` expands: `Tuple{Vararg{Int,3}} === Tuple{Int,Int,Int}`;
  - a variable `N` is matched invariantly against an `Int` length (`check_vararg_length`, S:2184);
  - `(Tuple{Vararg{Int,N}} where N) == Tuple{Vararg{Int}}`, but not `===`;
  - `Tuple{Matrix{Int},Int} <: (Tuple{Array{T,N},Vararg{Int,N}} where {T,N})` is `false`.

**The environment** (`jl_stenv_t`, S:174–225).
- It holds a stack of `jl_varbinding_t` (S:82–152), one per `UnionAll` entered, each with:
  - `lb` and `ub`, narrowed as the search goes;
  - `existential` (a right-side variable is ∃, a left-side one ∀);
  - the counters `occurs_inv`, `occurs_cov` and `cov_diag`, and the flags `concrete` and `intvalued` (a `Vararg` length);
  - `depth0`, its count of enclosing invariant constructors.
- It also holds the union choice stacks `Lunions` and `Runions`, `invdepth`, `envout` (the static parameters) and `Loffset` (a `Vararg` length difference).
- The union choices are enumerated by two loops. `forall_exists_subtype` loops over the left side's choices, and `exists_subtype` over the right side's, restoring the environment between tries (S:3578–3623).
- **A variable on the right**:
  - `var_lt` meets its `ub` with the type (`simple_meet`, possibly into an internal `Intersect` node);
  - `var_gt` joins its `lb` with the type (S:1332–1441);
  - each call checks the bound on the other side (`subtype_ccheck`).
- **A variable on the left** is checked against its own bound.
- **Two variables:** comparing `depth0` turns ∀∃ into ∃∀ across an invariant constructor (S:3090–3118). So `Vector{Vector{T} where T} <: (Vector{Vector{S}} where S)` is `false`, and with `Int<:T<:Int` it is `true`.
- **When a `UnionAll` is left** (`subtype_unionall`, S:1961–2180):
  - the diagonal rule is applied;
  - outer bounds that mention the variable are renamed;
  - `envout` is filled.
- **Static parameters** are the least solution, `lb`. When it can't be pinned, the parameter is a `TypeVar`, read as undefined (S:1892–1950).
  - After `k(x::T) where T<:Integer`, `k(1)` gives `(:int, Int64)`.
  - After `h(x::Vector{T}) where {T,S} = S`, `h([1])` throws `UndefVarError: S not defined in static parameter matching`. With a body that doesn't use `S`, the call runs (Julia warns when the method is defined).
  - Dispatch gets them from `jl_subtype_matching` (S:6886, used at G:5638) or from `jl_type_intersection_env` (G:6336).

**The diagonal rule.**
- A variable is diagonal when it occurs twice or more in covariant position, never in invariant position, and its *declared* lower bound is a leaf (`is_leaf_typevar`, S:1489, from #26453's fix). It then needs a concrete lower bound (S:2004–2033).
- `Type{X}` counts as concrete ("quasi-concrete", #1140).
- Probes:

  | Query | 1.14.0-rc1 |
  |---|---|
  | `Tuple{Int,String} <: (Tuple{T,T} where T)` | `false` |
  | `Tuple{Integer,Vector{Integer}} <: (Tuple{T,Vector{T}} where T)` | `true` (an invariant occurrence) |
  | `Tuple{Int,String} <: (Tuple{T,T} where T>:Integer)` | `true` (lower bound not a leaf, so not diagonal) |

- The devdocs' "Diagonal types" section doesn't mention that exception.
- On the ∀ side, a covariant-only variable with a union bound is split arm by arm (S:1998–2002). So `(Tuple{T,T} where T<:Union{Int,String}) <: Union{Tuple{Int,Int},Tuple{String,String}}` is `true`.

**Specificity with variables** (S:7575–7814).
- A `UnionAll` pushes its variable with `count_occurs`.
- A variable compares as its `ub`.
- In an invariant position, a variable whose bound equals the other side is more specific only if it occurs twice or more (`num_occurs`, S:7776, S:7796).
- Probe: `morespecific(Tuple{typeof(g),T,T} where T, Tuple{typeof(g),Any,Any})` is `true`.

**Lowering** (`Meta.lower`, 1.14).
- `function f(x::P{T}) where T<:Integer` lowers to `Core.TypeVar(:T, Main.Integer)`, `Core.apply_type(Main.P, %4)` and `define_method(Main, f, svec(svec(TypeEqOf(f), %8), svec(%4), line), body)`. In the body, `T` is `Expr(:static_parameter, 1)`.
- `struct P{T}` makes `TypeVar`s, then calls `Core.resolve_typegroup` and `Base._defaultctors`.

**Known to be incomplete, wrong or non-terminating.**
- **Undecidable** (PLDI 2024, a reduction from F≤ᴾ). Its looping gadget overflows the stack on 1.14:
  - `Theta` and `Kappa` are from its footnotes, `Theta=Pair{Z,<:Neg(Kappa(Z))} where Z` and `Kappa(T)=Pair{Y,<:Neg(Y)} where Y>:T`;
  - `Neg(T)=Ref{S} where S>:T` is my reconstruction;
  - `Kappa(Theta) <: Theta` gives `StackOverflowError`.
- **Not transitive**:
  - `Tuple{Number,Number,Ref{Number}} <: (Tuple{T,T,Ref{T}} where T)` is `true`;
  - `… <: (Tuple{S,S,Ref{Q}} where Q where S)` is `false`.
- **Incomplete on finite ranges:** `(Ref{T} where T<:Int) <: Union{Ref{Int},Ref{Union{}}}` is `false`. RFC 05 copies this.
- **Wrong yeses and noes,** already filed:
  - `Tuple{String,Ref{Float64}} <: (Tuple{S,Ref{T}} where {S,S<:T<:Float64})` is `true` (#926);
  - #915's `Intersect` regression;
  - #944, #1137–#1151 and #1198.
- **The fork's patches** on `origin/verne/1.14-patches` fix #926 (`2de6e445ac`), #915 (`39cf8de6d7`) and #944 (`9f5d58f6c2`), and Stage A's #540, 0005 and 0006 (`91eb7bf300`, `7f0cb414ac`, `0bd8bb5ee4`).
- **The devdocs say it themselves** of the concreteness test: "We have not yet worked out a complete algorithm for this."

## 2. The first fragment

M9 first needs calls to work: `struct P{T}` and `P{Int}`, `typeof(P(1))` as `P{Int64}`, dispatch of `f(x::P{T}) where T` and `g(x::Vector{T}) where T<:Integer`, and bound static parameters.

Those calls ask one kind of query: a closed, concrete dispatch tuple on the left, and a signature with `where` on the right.
- It has only ∃ variables, no left unions and no ∃∀ inversion.
- An invariant position pins its variable, and a covariant one raises the variable's `lb`.
- Then come the diagonal check and a closed check of the bounds.

This fragment is decidable by structural recursion on the right side, with no give-ups, so completeness can be proved. Method insertion also needs specificity, so `<:` between two signatures, with a skolemised ∀ left side. The full search comes second.

**Can wait:**
- variable `Vararg` lengths (`NTuple{N,T}`);
- unions inside invariant positions (`Ref{Union{T,Int}}`);
- lower bounds that mention variables;
- `typeintersect` with variables (only for ambiguity messages);
- `Dict` and `NamedTuple` (after M8's heap).

## 3. Representation and spec

**Closed applied types are declarations** (RFC 05 proposal 12).
- `Decl` gains a wrapper and a parameter list (`Ty(handle) | Int | Bool | Sym`).
- A wrapper declaration holds its parameters (name, `lb`, `ub`) and *templates* for its supertype and field types.
- `instantiate` finds an existing instance by `teq` on its parameters, so the first spelling wins as in Julia. It checks the bounds with `is_sub`, and instantiates the supertype.
- `P{Int}` is then `Nominal(d)`. Stage A's `Node`, `Sets`, `Atoms`, `Fast` and `Specific` don't change: for closed invariant parameters, nominal subtyping is exact.

**Open terms live in a second, interned store**, layered on Stage A's, in locally nameless form:

```
GNode = Closed(h)                      -- a Stage A handle; the only form of a variable-free, binder-free term
      | App(w, Vec<GArg>)              -- wrapper w applied, ≥1 argument open
      | BVar(k)                        -- bound variable, de Bruijn index
      | Free(id)                       -- a Core.TypeVar value; name and bounds in a side table
      | All(name, lb, ub, body)        -- UnionAll; lb/ub under the outer binders only
      | GUnion(Vec) | GTuple(Vec) | GVararg(Vec, r, Option<n>) | GTypeOf(g)
```

- **Indices, not levels or names.** A body like `Vector{#0}` is one shared node at every depth, and opening a binder needs no shifting.
- **Names in the binder** make interning's handle equality agree with `===` (B:225–233).
- **`Free` ids are `TypeVar`'s identity.** `Core.UnionAll(tv, body)` abstracts one to a `BVar`, applying J:1065's rules.
- **Why two stores.** Otherwise each of Stage A's ~190 exhaustive `Node` matches needs an arm (RFC 05's count). Here none does, and `Closed` queries go to `is_sub`, so conservative extension is by construction.
- **Type values** become `Type(TyRef, shown)`, where `TyRef = A(u32) | G(u32)`. `Vector` is `G`.
- **Well-formedness** is `parts_below`, plus `scoped h d`: `BVar k` only under more than `k` binders.

**The spec, in AnTT.**
- **The meaning extends `Sets`.** Membership in a `GNode`, under a valuation `ρ` of `Free` ids and a stack `σ` of binder values, is a relation, not a `Bool`, because `All` quantifies over types:

  ```
  memG ρ σ v (All x lb ub b) = Σ (t : closed type of an extension of the store) .
        leq ρ σ lb t × leq ρ σ t ub × diag b lb t × memG ρ (t ∷ σ) v b
  memG ρ σ (inst d) (App w ps) = wrapper d ≡ w × params of d teq (ps under ρ, σ)
  subG a b = ∀ ρ ok. ∀ v valid. memG ρ [] v a → memG ρ [] v b
  ```

  - `t` ranges over an *open world* of types, as Stage A's abstract types are open.
  - `diag` encodes S:1489's rule. `Type{X}` is allowed only as #1140's copied exception, stated outside the set theorem.
- **The procedure** is `sub_env f store decls a b : Verdict`, where `Verdict` is `Yes env | No | GaveUp`. It follows S's functions one for one, without the shortcuts (RFC 05 proposal 3). Its fuel counts calls.
- **The claims, which replace SPEC's "ends, sound, complete on a fragment":**
  1. *Total:* `sub_env` recurses structurally on fuel.
  2. *Conservative:* `sub_env` on `Closed` inputs is `is_sub`, lifted.
  3. *Certified yes:* `check env a b ≡ true → subG a b`. `check` substitutes `env` into the right side and puts its closed queries to `is_sub` (`is_sub-sound`). The first slice proves that `sub_env`'s `Yes` passes `check`. With variables on the left, soundness needs the search's own invariants.
  4. *Complete on the dispatch fragment* (§2): if `subG ct sig` holds, then `sub_env` with fuel `B(ct, sig)` says `Yes`, with `env` the least solution. `B` is computable, so on this fragment the procedure ends with yes or no, like Stage A's `deep store`. Before claiming it, check that none of RFC 05's copied noes can be reached with a concrete left side.
  5. *Later:* complete on PLDI 2024's stratified, conservative fragment, with nominal inheritance added, and without the diagonal rule. The diagonal rule gets a soundness theorem of its own.

## 4. What changes, and what it disturbs

- **types:**
  - `Decl`, `DeclsOk`, `reaches`, `builtins` and `Typeof` change (`UnitRange{Int64}` becomes an instance).
  - `Show` prints instances, aliases (`Vector`, `NTuple{2}` → `Tuple{T, T} where T`), `where` clauses, `<:X` for `#` names, and a shadowed `T1`.
  - `Order` gets parameters, and `Layout` the instance field types.
  - `Specific.antt` gains S:7575–7814. `more_specific-irrefl` is reproved; asymmetry (#646) may not survive.
- **dispatch:** `applicable` and `beats` call `sub_env`. `dispatch-runs`, `-none` and `-ambiguous` are restated with the static parameters, and any `GaveUp` is the call's give-up.
- **lower:**
  - A recursive `PType` (#764).
  - `where` clauses and `{<:X}` desugar to `TypeVar`, `apply_type` and `UnionAll` calls.
  - A static parameter is read as `static_parameter i`.
  - A parametric `declare_struct` takes `TypeVar`s.
  - `specs.lower` and `Refine` gain a case for each.
- **ir:** a `static_parameter` operand, whose index `well_formed` checks.
- **eval:**
  - `apply_type_d`'s missing branch.
  - `define_method` with parameters (`sig_of`), and frames that carry them.
  - `Instance` holds its type's handle, which changes `base`'s `Value`.
  - Default constructors: the inner one dispatches on `Type{P{T}}` (`GTypeOf`).
  - `typeof(P)` is `UnionAll` (#1067).

## 5. Tasks for the M9 epic, in dependency order

*Task list frozen at 2026-12-24; the plan is [#28](https://github.com/crutcher/verne/issues/28)'s sub-issues.*

1. SPEC and #28 restated as §3's claims, and this page. *Blocked by* RFC 05's decision.
2. ADR 0001 cases for proposal 5's fixes. *Blocked by* 1.
3. types: closed instances as declarations, with value parameters and bounds checks. *Blocked by* none; may land under M8.
4. show: instances and aliases. *Blocked by* 3.
5. types: the `GNode` store, interning, `scoped`, opening and abstracting, J:1065's rules. *Blocked by* 3.
6. show: `UnionAll`. *Blocked by* 5.
7. types: normalizing parameters, and unions with variables. *Blocked by* 5 and 9.
8. types: `Verdict` and `check`, proved sound. *Blocked by* 5.
9. types: `sub_env` on the dispatch fragment, theorems 1–4, and a difftest of static parameters. *Blocked by* 8.
10. types: the rest of `sub_env` (∀ variables, ∃∀ inversion, union choices, budget). *Blocked by* 9.
11. types: `Vararg{T,N}` with a variable `N`. *Blocked by* 10.
12. types: specificity with variables. *Blocked by* 10.
13. dispatch: `where` signatures and static parameters. *Blocked by* 9 and 12.
14. lower: curly in curly (#764). *Blocked by* none.
15. lower: `where` and `static_parameter`. *Blocked by* 14.
16. ir and eval: `TypeVar`, `UnionAll`, open `apply_type`, and `define_method` with parameters. *Blocked by* 5, 13 and 15.
17. Parametric `struct`, `new{T}`, constructors. *Blocked by* 3 and 16.
18. eval: `typeof`, `isa`, `fieldtype` and printing of parametric values. *Blocked by* 6 and 17.
19. `Pair`, `Vector{T}`, `Dict{K,V}`, `NamedTuple`. *Blocked by* 18 and M8.
20. Conformance: the paper's examples, the PLDI gadget (refused), RFC 05's held-out cases, and an oracle difftest. *Blocked by* 10.
21. Completeness on the stratified fragment (theorem 5). *Blocked by* 10.

## 6. Risks and open questions

- **The spec route (#947, decided).** RFC 05 argued that only a transcription gives static parameters, and it was accepted. §3 keeps both: the set model as the meaning, the search as the spec the code equals.
- **Fuel.** Instantiating supertypes during a query grows the store, which breaks a `deep store`-style bound. Comparing (handle, environment) closures avoids that. Expansive supertypes (#1198) need care.
- **Recursive supertypes.** `struct V <: AbstractVector{V}` breaks `DeclsOk`'s "supertype first" order.
- **`memG` is a relation.** Stage A's Bool-valued membership lemmas don't carry over, and the witness lemma needs fresh types (skolems).
- **Normal forms with variables** need `<:` with variables. A `GaveUp` refuses the whole union rather than leaving it unmerged (#1367), so a normal form is Julia's or refused, and `===` is never wrong.
- **History-dependent printing** (RFC 05 proposal 13) needs a seed table of Base's spellings.
- **Static parameters:** #930, #944, #979 and #1151 stay open.
- **Upstream.** Every wrong answer the probes for this survey met is already filed. One gap could be filed upstream as a documentation issue rather than a bug: the devdocs' "Diagonal types" omits the declared-lower-bound exception (#26453's deliberate fix). `f(x::T, y::T) where {T>:Integer} = T; f(1, 2)` dispatches, then throws `UndefVarError: T not defined in static parameter matching`.
