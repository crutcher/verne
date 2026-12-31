# Proofs about programs: Jules, Juliette, and a first worked claim

The issue is #356, under the horizon epic #101, for RFC 11 (#949). This page does three things:
- it follows one small Julia program from its bytes to a proved claim about what the `verne` binary
  does with it;
- it sets the two published Julia calculi beside Verne's IR and evaluator:
  - Jules, from Pelenitsyn et al., *Type Stability in Julia*, OOPSLA 2021 (arXiv 2109.01950);
  - Juliette, from Belyakova et al., *World Age in Julia*, OOPSLA 2020 (arXiv 2010.07516);
- it ranks three candidate first theorems for #949.

Definition and theorem numbers are the papers' own (extended versions). File references are to
`main` at the time of writing.

## A worked path: `n < n + 1`

The program is one line, `n < n + 1`. Julia's `Int64` wraps, so the line is true for every `n` but
`typemax(Int64)`. `crates/verne/lower/proofs/Claims.antt` proves this, from the bytes, for every
`Int64`:

```antt
pub greater : (w : ℕ) → w < i64.W
    → (k : ℕ) × (q : pr.Process)
      × ((f : ℕ) → run_one (k + f) stmt (P w) ≡ go_on (bool (not (eqb w tmax))) q)
      × MatchesP (S w) q
```

- **The input.** `stmt` is the first statement of `program_of (bytes "n < n + 1\n")`, which lexes,
  parses, validates and builds the bytes as the `cli` spec does. `P w` is a process where Main holds
  the global `n = w` and nothing is defined.
- **The function.** `run_one` is the step `run_program` takes for each top-level statement: desugar,
  resolve, lower, renumber, then run by `eval_ir`.
- **The claim.** With enough fuel the statement goes on with `true`, or with `false` at
  `tmax = 2^63 - 1`. It leaves a process `q` that matches `S w`: Main's globals are unchanged and
  nothing was printed.
- **A whole-program check.** `at-typemax` runs `n = 9223372036854775807; println(n < n + 1)` through
  `run_program`, by computation, and gets `false\n`.
- **Agreement with Julia.** Julia 1.14.0-rc1 prints `false` for that program. It gives `true` at
  `0`, `5`, `-1`, `typemin` and `typemax - 1`, and `false` at `typemax`.

### What it stands on

| Step | How | Rests on |
|---|---|---|
| bytes to `Expr` | `refl`: the lexer, parser and `to_expr` compute in the kernel | the front end's specs (20 opaque helpers, opened by one `unfolding` line) |
| `eval` of the statement, for any `w` | `eval-is`, by `refl`: the result is `bool (i64.less w (i64.add w 1))`, and the state is unchanged | `eval/specs/Eval.antt`, the tree evaluator |
| the closed form | `succ-less`, one `grind`: signed `w < w + 1` holds unless `w = 2^63 - 1` | `base/specs/Int64.antt` |
| the statement is in M4, and its code is small | `m4` as a term; `count-is` (7 statements), `labels-is` and `slots-is` (0), all by `refl` | `Front.antt`'s `M4` and `StmtOk` |
| `eval`'s run is the binary's step | `stmt-runs` (`Programs.antt`) | `m4-lowers` (`Programs.antt`), by `m4-hears` (`Front.antt`), which composes `corr` (`eval` against `reval`) with `lower-hears` (`Refine.antt`, `reval` against `eval_ir`) |

The module is about 120 lines; the proof proper is under 30. The only work specific to this program
is `eval-is` (a computation), one `grind` on Int64, and the M4 term, which follows the tree's shape.
Everything else is #336's program theorems, applied as they stand.

Two things cost time:
- **The front end in the kernel.** Lexing an identifier asks for its grapheme properties
  (`lexer/specs/Lex.antt:220`). Those live in `util/unicode`, which `lower`'s proofs could not name.
  `lower` now lists `//crates/util/unicode` as a direct dependency. It was already linked through
  `syntax`, so the binary is unchanged.
- **The `unfolding` line**, 20 names, found by trial (each refusal names the next one).

The RFC 11 review's demonstrator (`Demo.antt` on branch `rfc/11`, a `while` loop) took the other
route: it went straight through `lower-refines`, with a hand-written `Supp` tuple and a loop
invariant over `reval`.

### What the claim does not say

- **That the binary's fuel is enough.** The claim holds for every fuel past some `k`, and `k` is
  not bounded. The binary gives each statement `lim.cli`'s fuel (`2^62`, `semantics/specs/Lib.antt:8`).
  To reach the binary, the claim needs:
  - a visible bound on `k` (RFC 11 Proposal 1's `K`);
  - fuel monotonicity for `run_one`. `eval_ir-mono` (`eval/lemmas/Walk.antt:95`) covers code without
    bodies, which an M4 statement is, but it is not yet carried up to `run_one`.
- **A program-level claim for every input.** A Verne program has no input but its source: no `ARGS`
  and no stdin. So "for every `n`" is a claim about a statement in a process (as here), or about a
  function. `prog-cons` (`Programs.antt`) composes statement claims into program claims, but the
  statement that sets `n` must then be a literal in the source.
- **More than M4.** The tree-evaluator route covers M4: builtin calls, comparison chains,
  assignment to globals, `&&`, `||` and blocks. `if`, `while`, `for`, `let` and functions need the
  `reval` route (`lower-refines` and a `Supp` term). Functions need more than that: `reval` has no
  methods (`Refine.antt:4760`).
- **Anything about a function's body.** No theorem relates a method body's run (`run_from_with`,
  `EvalIr.antt:565`) to `reval` or `eval`.

## Two routes, and what each has

| Route | Covers | Theorems | Per-program work |
|---|---|---|---|
| tree evaluator | M4 statements, programs of them | `program-lowers`, `prog-runs`, `stmt-runs`, `m4-lowers`, `eval-mono` (`EvalFuel.antt`) | `M4 n x` as a term, three counts by `refl`, and the claim about `eval` |
| `reval` | adds `if`, loops, `let`, locals, `break`/`continue`/`return`, destructuring, keywords, `a.x` | `lower-refines` | a `Supp` term (a nested tuple that mirrors the tree), three counts, and the claim about `reval`: for a loop, an invariant |
| method bodies | none | none | – |

**Missing, in the order a program logic would want them:**
1. Hoare-style rules over `reval` (RFC 11 Proposal 1–2). PR #1974 (#1394, in review) gives facts
   outcome-indexed triples (`HTriple`, `facts/lemmas/Triple.antt`). `reval`'s step is facts'
   `State` monad (`lower.reval-monad`), so it can use them as they are.
2. A decision procedure for `Supp` and `M4`, proved sound, so that a concrete program discharges
   them by `refl`.
3. Fuel monotonicity through calls (#346): `run_from_with` passes its remaining fuel to the callee.
4. The world and store frame lemmas (below, and #1553).
5. `reval`, or a relation, with method bodies.

## Jules (*Type Stability in Julia*)

### The calculus beside Verne's IR

Jules has a type table, a method table, and method bodies made of register instructions. It has no
loops and no mutation (Fig. 5). It is parameterized over dispatch `D`, type inference `I` and a JIT
`jit` (§4.2).

| Jules | Verne | Note |
|---|---|---|
| registers `%i`, numbered in order (Def. 4.3(3)) | `CodeInfo`'s SSA values, plus slots | Verne's slots are mutable; Jules has none |
| `%i ← p` (an integer) | `atom` of a literal | Verne has `Int64`, `Bool`, `Float64`, strings, symbols, tuples and types |
| `%i ← %j` | `atom` of an SSA value or a slot | |
| `%i ← T(%k)` | `new_struct` (#740) | Verne's structs can be mutable (`Process.heap`) |
| `%i ← %j[k]` | `getfield`, on tuples only (`Builtins.antt:1173`); `a.x` goes through `getproperty` (#826) | |
| `%i ← %j ? m(%k) : %l` | `gotoifnot`, then `call` | Jules folds control into calls; Verne has `goto` and loops |
| `%i ← %j ? m!T(%k) : %l` (a direct call) | none | needs `invoke` (#353) |
| method table: original methods and compiled instances | `Defs.table`'s entries: a signature, a body, and first and last worlds | no instances: Verne compiles nothing |
| type table `D`: `T!ty <: A`, single inheritance | `Defs.decls` and the type store | Verne adds unions, tuples, `Vararg` and `Type{T}` (Stage A, no type variables) |
| `D`, a parameter | `dispatch` (`dispatch/specs/Lib.antt:69`): specificity, ambiguity, world | |
| `I`, a parameter | none | |
| `jit`, a parameter | none | RFC 13's compile crate is where it would go |

Verne has what Jules leaves out: exceptions, globals with world-aged bindings, world age itself,
effects (the trace), keyword calls, closures, fuel and depth limits. Jules has what Verne lacks:
inference, compiled instances and direct calls.

### Definitions and theorems over Verne

| Jules | Over Verne today? | Needs | Programs covered |
|---|---|---|---|
| Def. 4.1: *erred* (no method) vs *wrong* (stuck) | Partly. A `MethodError` is `thrown (method_error …)`; *wrong* matches Verne's `unsupported` | "never `unsupported`" for a fragment, with model aborts kept apart from Julia exceptions (RFC 11's risk R1) | any fragment that is named |
| Def. 4.2: Dispatch Contract | Yes, in its own form: `dispatch-runs` (`dispatch/lemmas/Dispatch.antt:135`) gives applicable, and beats every other applicable entry | Jules asks for the subtype-least method; Julia's specificity is not subtyping (`dispatch.md`). Show they agree on concrete signatures over single-inheritance nominal types | positional methods over declared types |
| Def. 4.3: well-formed table | Partly. Distinct signatures (4.3(5)) is false in Verne: a redefinition keeps both, and the newer one wins | state it per world | – |
| Req. 4.1–4.2: soundness and monotonicity of `I` | No | an IR type checker. RFC 13 decided that inference (RFC 06) becomes an analysis pass in the compile crate, and its soundness is Req. 4.1 | – |
| Def. 4.4: stable and grounded, relative to `I` | **Semantically, yes, today, for statements.** "Every run on arguments of concrete types `T` that returns gives a value of type `R`" is statable over `eval` or `reval`. `greater` is an instance (`Bool`, for every `Int64`) | for functions, claims about method bodies. Groundedness needs a per-statement predicate along every run | M4 statements; with bodies, typed positional methods |
| Lemma 4.6, Fig. 8: maximal devirtualization | No | `invoke`, a devirtualizing pass, and `I` | – |
| Thm 4.10: callees reachable from grounded code are stable | No | context-insensitive `I` (Def. 4.9) | – |
| Thm 4.12–4.16: the optimized table, compilation and the JIT are correct | No, and not #949's | the compile crate. These are the template for a devirtualizing pass: RFC 13's "one relation" (same result and effects) is Thm 4.16's bisimulation, stated per pass | – |

**Covered fragment, once method bodies have claims:** functions over `Int64`, `Bool`, `Float64`,
tuples and structs, with positional typed methods, calls, and (beyond Jules) loops and exceptions.
Jules's central example, a field of abstract declared type, needs `getfield` on structs.

## Juliette (*World Age in Julia*)

### The calculus beside Verne's evaluator

Juliette's state is a global method table and an expression (Figs. 12–13). A world is a frozen copy
of the table, written into the term as `⦇e⦈_M`. There is no counter. `docs/design/world-age.md`
already sets Juliette beside Julia 1.14; this table sets it beside Verne.

| Juliette | Verne | Note |
|---|---|---|
| `M • md` (E-MD) | `define_method`, which adds an entry with a first world | JuliaLowering puts a `latestworld` after it; so does Verne's lowering |
| `⦇X[m(v)]⦈ → ⦇X[⦇m(v)⦈_M]⦈` (E-CallGlobal: a top-level call takes a snapshot) | a run's frame starts in the newest world (`entry`, `EvalIr.antt:62-67`) and moves on at each `latestworld` | 1.14, and Verne, take the snapshot per top-level statement, not per global call (`world-age.md`) |
| `⦇X[m(v)]⦈_M′ → …` (E-CallLocal: dispatch in the frame's table) | `dispatch` at `frame_at` (the frame's version handle, #2878); a callee's frame starts at its caller's (`entry_frame`, `call_entry`) | |
| `getmd = min ∘ applicable ∘ latest` | `live w e`, then `applicable` and `decide` (`dispatch/specs/Lib.antt:24-69`) | `latest` drops an older method with an equivalent signature; Verne keeps both, and the newer one wins |
| `⦇e⦈` anywhere: `eval`, `invokelatest` | none: no `eval` or `invokelatest` builtin | |
| no globals | world-aged bindings (`world-age.md`, binding partitions) | |
| E-VarErr, E-PrimopErr, E-CalleeErr, E-CallErr | `UndefVarError`, a builtin's exception, `MethodError` (not callable), `MethodError` (no method or ambiguous) | |

### Definitions and theorems over Verne

| Juliette | Over Verne today? | Needs | Programs covered |
|---|---|---|---|
| Thm 4.2: progress | As "no run ends in `unsupported`" for a named fragment | the fragment's predicate, and the aborts kept apart (R1) | that fragment |
| Thm 4.3: determinism | **Free:** `eval_ir` and `run_program` are functions | – | all |
| Lemma 4.4–4.5: context irrelevance | The useful analogue is a **world frame**: dispatch in world `w` is unchanged by entries whose first world is after `w` | proved: `world-frame` (`dispatch/lemmas/Frame.antt`, #2111) | every contract about a function, in a world |
| E-CallLocal as an invariant: a running call doesn't see later definitions | Statable: with no `latestworld` in the code, every step keeps `frame_at` | an induction over `run_from_with`, callee frames included | programs that define methods between calls |
| Lemma 4.6–4.9, Thm 4.10: table optimization (inlining, direct calls, specialization) is correct | No | `invoke`, the compile crate, an optimization relation. Juliette's inlining applies only to value arguments, so that effects aren't repeated (Fig. 16). That is the same condition as rewriting code that can't throw and can't observe reflection | – |

**Covered fragment:** top-level definitions, calls and redefinition between statements, without
`eval` or `invokelatest`. In that fragment, Verne's rule (a snapshot at each statement's start and at
each `latestworld`) is the whole of world age.

## Candidate first theorems for #949, by cost

### 1. The world frame (Juliette's Lemma 4.4, cheapest; #2111)

```antt
-- An entry born after world `w` changes no dispatch in `w`.
pub world-frame : (store : List Node) (ds : List Decl) (table : List Entry) (e : Entry) (w ct : ℕ)
    → w < first_of e
    → dispatch store ds (table ++ e ∷ []) w ct ≡ dispatch store ds table w ct
```

- **Proved** (#2111), fresh on `main` rather than moved from the review's branch, since RFC 11 isn't
  adopted: `crates/verne/dispatch/lemmas/Frame.antt`, about 90 lines with `world-frame-all` for any
  number of later entries.
- **Use:** a contract for `f`, proved in world `w`, survives later definitions.
- **Not covered:** the type store growing (`SameBelow`, #1553).

### 2. Semantic type stability of a statement (Jules's Def. 4.4(1), statement level; #2112)

Stage 1 is proved, in `crates/verne/lower/proofs/Stable.antt`:

```antt
-- For every input `i` of kind `In`, a run of `x` from `P i` that goes on gives a value `R` accepts.
abbrev pub Stable : {A : Type 0} → (A → Type 0) → (A → pr.Process) → a.Expr → (Value → Bool) → Type 0
Stable {A} In P x R = (i : A) → In i → (k : ℕ) (v : Value) (q : pr.Process)
    → ((f : ℕ) → run_one (k + f) x (P i) ≡ go_on v q) → R v ≡ true

pub greater-stable : Stable Int64 P stmt is_bool
pub and-unstable : (Stable Int64 P and_stmt is_int → ⊥) × (Stable Int64 P and_stmt is_bool → ⊥)
```

- **What it took:** `same-run`, which shows that two "every fuel past `k`" claims name one value.
  With it, `stable-of` turns a claim like `greater` into stability, in one line. `and-unstable` is
  for `0 < n && n`, Jules's kind of unstable code: `5` at `n = 5`, `false` at `n = 0`, as in Julia.
  It comes from the binary's step at those two points.
- **Stage 2 (#2127):** for every statement in a class, a small type checker over M4, proved sound
  against `eval` and carried over by `stmt-runs`. The forecast is 400–800 lines. That checker is the
  seed of Req. 4.1, and so of RFC 13's inference pass.
- **Use:** a stated type for a statement in the fragment, the property Julia programmers check with
  `@code_warntype`.

### 3. A running call keeps its world (Juliette's E-CallLocal, as an invariant; #2113)

```antt
-- Code with no `latestworld` runs every step, its calls' bodies included, in the world it started in.
pub world-kept : (ci : CodeInfo) → NoLatest ci → (bs : Option (List CodeInfo)) → AllNoLatest bs
    → (d f i : ℕ) (m : Machine) → frame_at (run_from_with (runner bs d) bs ci f i m).1 ≡ frame_at m
```

- **Cost:** the most of the three. It is an induction over `run_from_with`, with the callee's frame
  (`call_entry`) and the body's own run. `AllNoLatest` should hold for every body lowering makes,
  if `latestworld` appears only in top-level code. That is a lowering lemma of its own, and closures
  (#1578) are the case to check.
- **Use:** together with candidate 1, a call inside a function runs in the statement's world, even
  after an `eval`-free definition in between. That is the core of world age as Julia 1.14 has it.

Each candidate is an issue under #101: #2111, #2112 and #2113.

## Sources

- Pelenitsyn, Belyakova, Chung, Tate and Vitek, *Type Stability in Julia: Avoiding Performance
  Pathologies in JIT Compilation*, OOPSLA 2021; extended version arXiv 2109.01950.
- Belyakova, Chung, Gelinas, Nash, Tate and Vitek, *World Age in Julia: Optimizing Method Dispatch
  in the Presence of Eval*, OOPSLA 2020; arXiv 2010.07516.
- RFC 11 and its review, on branch `rfc/11`: `docs/frontier/rfcs/11-proofs-about-programs.md`,
  `docs/frontier/reviews/11/` (`Demo.antt`, `WorldFrame.antt`, `StoreFrame.antt`), and
  `docs/frontier/research/programs.md` §2.6, the first reading of the two papers against Verne.
