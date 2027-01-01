# Pitfalls

Mistakes that cost a rewrite or a build cycle here, and how to avoid them. Rattle's and AnTT's own
skills (`skills/rattle/SKILL.md`, `skills/antt/SKILL.md` in the Rattle checkout) come first; this page
adds what they leave you to find out. When a mistake costs you a cycle, add it here, in the group it
belongs to.

## AnTT: names, imports and syntax

- **A local binder silently hides a module alias of the same name** (spill 004). A parameter `b`
  hid `use Rattle.eval.specs.Builtins as b`, and `let ast` was hidden by a later binding. The error
  never says so: it reads "record `lw.Build` has no field `printed`", or a type mismatch. Give
  module aliases names no binder uses (two letters or more: `bt`, `dl`), and suspect shadowing when
  a projection lands on the wrong type.
- **`std.List` and `native.List` count in different `ℕ`s** (spill 003): `std.List.replicate` takes
  `std`'s unary `ℕ`, `native.List`'s the native one. Import list functions from `native.List`
  unless a lemma you need is stated over `std`'s.
- **`from` lines go in the file's header,** above every declaration. In a `proofs/Lib.antt`, the
  header is `from RattleGenerated.Prelude use ThisTarget`, then `mod proofs ⦃this_target : ThisTarget⦄
  where`, then the `from` lines. An import appended at the end of a file is refused.
- **No type ascription.** Write `let x : T = e in …`, not `(e : T)`.
- **A variable named after an imported constructor is a pattern.** After `from RattleIntegers.Integer
  use pos`, a clause argument named `pos` matches `ℤ.pos`. The same goes for `zero`, `true`, `false`.
  Call it `nz`, `none`, and so on.
- **Implicit arguments are given by name:** `mul-div-mul_right {m = c} n k pos`. `{c}` is read as a
  level.
- **`elim` takes a name, or something in parentheses:** `elim (power_is a e) [ … ]`.
- **Where names live:**
  - `T` (a `Bool` as a proposition) is in `RattleTriples.Tests`, not the prelude.
  - `||` and `&&` need `◌||◌` and `◌&&◌` imported. `×`, `→`, `⊥`, `¬` are built in, and importing
    `◌×◌` is an error.
  - `native.Nat` mixes styles: `mul_assoc`, but `mul-pos`, `pow-add`, `mul-div-mul_right`.
  - Before proving a general lemma, search: `bun tools/typescript/src/lemmas.ts`.
- **Enum variants are bare in clauses:** `types.Below`, even when the type has a module prefix
  (`compare-Side`).
- **A trait's ghost member shadows a namespace:** a member named `specs` hides `specs.*` in clauses.

## Comparing with Julia

- **Julia writes a file's path two ways in one report.** `julia FILE` names it in full in `# Error @`
  and `in expression starting at`, but with `~` for the home directory in a stack frame's `@`. Replace
  both when a test names it `FILE` (`tests/conformance/regenerate.sh`, #533).
- **The parser marks a tombstone trivia,** over a dotted operator's `.` (`a .== b`), with the
  operator under it. A walk over the green nodes that drops trivia first drops the operator too:
  check for a tombstone first, whose children stand in its place (`syntax_treeform`, #755).
- **A call's `parameters` block comes first in `Expr`, not last.** `f(x; k = 1)` is
  `(call f (parameters (kw k 1)) x)`: ast's `reorder` (JuliaSyntax's `_reorder_parameters!`) moves the
  block next to the callee, unlike the green tree and JuliaLowering's `argl[end]`. A keyword-only test
  such as `h(; k = 1)` can't tell the two apart (spill 093).

## Proofs and tactics

- **A lemma's existential witness is opaque to another lemma** (#3540 B4, the trees, part 2): a `pub` lemma
  is not unfolded elsewhere, so `(tree-replay …).0` is not the `Over.taken (reval-over …).1` it was built from,
  and a second lemma about the same witness can't meet it (one build cycle). When callers will combine
  facts about a witness, name it (`abbrev pub tree_taken …`) and state the lemma at that name, not under `×`.
- **A spec that looks a literal up in a generated table runs the tactic out of steps when the table
  grows.** `uh.ids_of` called `index_flat` over `prelude_methods`' heads, and `arg_ids`'s `bytes "Tuple"`
  made the tactic walk the table: at 158 heads it fit, at 177 (#3398, two prelude methods added) `arg_ids`
  and `sure_ids` failed with "goals that its tactic doesn't prove" and no false goal. Put the lookup
  behind a plain `pub` (opaque outside its file, `uh.head_at`) with a `refl` lemma under `unfolding`, and
  give the code a wrapper whose one goal cites it.
- **A goal about `match-st.value` covers all branches that join there.** The last branch in the
  listing can be a distraction. In eval's `s_step_julia` (#2787) the listing ended in `LatestWorld`.
  An explicit `return` on the assignment arm isolated `returns-in-Assign`, where the proof needs
  just the right side's result, its state and the destination.
- **A fact every function must carry: an opaque conjunct of `fits`, kept by an implication on the
  primitives.** syntax's `follows` (the leaves follow the tokens, #634) as a transparent conjunct left 133
  goals; as an `unfoldable` atom, with `ensures follows { follows old → follows new }` on the 24
  primitives that state `same_input`, the tactic carried it through ~400 functions untouched.
- **A relation composed along `keeps` must be pointwise equalities, not a `Σ` or an opaque atom.** The
  frame added to `keeps` (nodes below the bound keep leaf, span, kind) failed in 100 functions as `(i) →
  … → (n' : Node) × …` and as an opaque atom; written with `get_or` as three equalities per index, the
  tactic composed it everywhere, as it does the good-marks conjunct.
- **A premise can be uninhabited, and then the theorem holds vacuously.** `PinsDecide` (#1230 4c-iii)
  asked every pair of type parameters with the same values to be `same_param`; an out-of-range `Ty a` has
  no values and isn't `teq` to itself, so no store had it, and `match-agrees` proved nothing. Quantify a
  premise over what the proof meets (the declarations' parameters, `DeclParam`), and check a premise by
  its smallest instance (one parameter, against itself) before building on it.
- **`NAME.dev -- --only PREFIX` doesn't check the crate's lemma modules.** A planted false lemma passed
  an `--only` run; check `lemmas/` with a full `.dev` run.
- **A new `prove!` renumbers the later ones.** Adding one before `parse_all`'s two turned their facts
  `known.prove`/`prove-2` into `prove-2`/`prove-3`, breaking an answer that cited them (#914).
- **A `pattern abbrev` names a pattern, a tuple's too, but a tuple's heads no `elim` case.** lower's run
  `Step` is facts' `Step Ended Value × Process`, with `go_on w q = (done w, q)` and `stop x q` as pattern
  abbrevs: clauses match `(go_on w q)`, but an `elim` over a `Step` matches its `.0` (`done w`, `halt x`)
  and uses `.1`. A synonym that computes to a constructor (`two+ n = suc (suc n)`) heads cases freely (#864).
- **A large fuel constant must be opaque to `grind`** (spill 055). A spec that recurs on a fuel
  given as a big numeral (`print_fuel = 2^60`) gets evaluated, clause by clause, by any `grind` that
  unfolds its caller. That runs out even under `grind only`. Make the constant `unfoldable`, with a
  `…-is` lemma (`print_fuel-is : print_fuel ≡ 1152921504606846976`, proved with
  `unfolding print_fuel`) that links it to the code's literal. Keep the function that uses it
  transparent, since downstream proofs compute with it, and compose equalities through the fuel by
  hand (`ap`, `∙`). Making the function opaque instead broke lowering's proofs (#822).
  [strategies/choose-what-unfolds.md](../strategies/choose-what-unfolds.md) has the reasoning.

- **`extend_from_slice` gives `Appends`, not `++`.** In a hand proof, turn it into an equation with
  `equal_appends` (`Rattle.core.specs.Lemmas.Traits.Clone`) in a typed `let`: `let e : new ≡ old ++
  bytes "x" = equal_appends known.extend_from_slice.ensures.value in`. An array literal
  (`&[226, 139, 174]`) unifies with its list written out (`226 ∷ 139 ∷ 174 ∷ []`; goals print it as
  `cons … empty_list`, abbrevs of `∷` and `[]`).
- **A plant that takes a fact out of `grind`'s list plants nothing:** `grind` also reads the local
  context, so a hypothesis still in scope still proves the goal. Plant by changing the statement: drop
  the hypothesis from the signature, or change the conclusion (#559's `intern-wf`).
- **`&&` is `infixl` too**: `a && b && c` is `(a && b) && c`, so `and-l a (b && c)` doesn't fit it;
  bracket a definition's conjunction the way its proofs take it apart.
- **`++` is `infixl`.** `old ++ a ++ b` is `(old ++ a) ++ b`, equal to `old ++ (a ++ b)` only by
  `append_assoc`, not by conversion: bracket a typed `let`'s right side as the fact has it. The error
  prints the left-nested term without its brackets. (#553 took this for an opaque array literal.)
- **A proof checks the code against the spec, not the spec against Julia.** BigFloat's parser was
  proved equal to a spec that stripped U+2028 and U+2029, which Julia's `isspace` keeps (they are
  Zl and Zp, not Zs); only the comparison with Julia found it. Write a spec's edge cases into
  difftest's edges, not only its generators.
- **Write each spec function's difftest when the spec is written, not when the code is.**
  `validate_tokens`' spec was compared with Julia only through `spec_parse.py`, by hand, on the
  corpus, which has none of its edges. Its difftest, written with the code, found four bugs at
  once: the underflow tie, zero's overflow, invalid characters shown by code point, and an
  invalid-UTF-8 token holding a whole string's text.
- **A planted bug that survives may be a spec bug.** Swapping `||` for `&&` in the float underflow
  check survived because the spec's two tests were the same bound (`v ≥ 2^-1075` written twice).
  So the spec missed the tie at `2^-1075`, which rounds to even, to zero, and which Julia warns on
  (`0x1p-1075`). Before you call a survivor equivalent, check that the spec says what Julia does
  there.
- **A generic impl's trait laws can't be exported from `proofs/Impls.antt`** (#3370, 15 minutes): for
  `impl<T: Teller> Binding for Telling<T>` there is no importable name for `T-Teller`'s type, so give each
  ghost member inline in the impl, `ghost keep = { λ h e w. … };`. A test file's impls owe the trait's
  clauses too.
- **To list what a goal knows, answer it with `known.zzz`**: the error names every fact.
- **A file left out of the build passes silently:** a new proofs file needs its `pub mod` in
  `proofs/Lib.antt`. Its importer then reports it as an "import cycle". Proof modules import one
  another as `Rattle.CRATE.crate.proofs.X`, and `unfolding Sound` from another module needs `Sound`
  declared `unfoldable pub` (spills 065, 073).
- **`as` is reserved in AnTT:** a spec variable named `as` fails with "no `=` before `as`", and every
  module that imports the spec reports an error after it (spill 073).
- **`grind` can't conclude that a product is zero only when a factor is.** Split on the factor and use
  `mul-pos`.
- **`grind_qf` has a step limit.** On a bit pattern with large constants, spell out the fields:
  `let sign : leb (2 ^ 63) b ≡ false = … in rw (sign, field, digits) refl`.
- **`omega` doesn't know `2 ^ 0 = 1`, or what `limb_weight` is.** Give such values as typed facts.
- **A struct's invariant is a record:** `known.invariant_of-self.trimmed`, not
  `known.invariant_of-self`.
- **A `Vec`'s facts:** in `vec-Vec-facts`, the item bound is `.1`, which `limbs-of-items` takes. A
  `Vec` clone's `ensures` needs `auto` in `grind`.
- **Other crates can't see a crate's `proofs/`.** A lemma another crate needs goes in `specs/` or
  `lemmas/` (#203).
- **A clause that matches on an earlier argument first splits every later case on it** (#1625).
  `smem_node R zero … (All …) = A` above `smem_node R f … (Closed c) = B` makes the case tree split on
  the fuel before the node, so `smem_node R 0 … (Closed c)` is stuck at a variable fuel. Move the
  split into a helper (`smem_bind R f … l u b`, matched on `f` alone) that the `All` clause calls, and
  prove its two directions by `subst` on `linfo` (`bind-some`, `bind-none` in `lemmas/GInner.antt`).
- **A `Vec` of tuples joined by `extend_from_slice`** leaves an `Appends T-Clone.is_clone` that no
  lemma turns into `++` for tuples; `append(&mut rest)` ensures `self.new ≡ self.old ++ other.old`.
- **Proofs through `&mut [bool]`** are easier than through a `Vec`'s deref, since writes are plain
  `set` facts.
- **A quantified clause on every function weighs on the tactic.** `keeps` (#21) is `(k : Mark) → … →
  good out k → good out' k`, ensured by all 239 functions that take the parser's state.
  - **Opaque is worse.** Made `unfoldable`, with its steps as rules, it left 249 goals: the tactic
    doesn't discharge a rule's side conditions (the bounds).
  - **Transparent, with no rules for it:** the tactic chains it through calls. A big dispatcher whose
    result it then can't find (`parse_resword`, `parse_if_elseif`) gets the one step of `runs` it
    needs, by hand.
  - **Rules whose conclusion is common hurt unrelated goals.** The `keeps` rules made `glue_two`'s
    result unprovable. Rules on rare predicates (`indents_ok`, `keeps_but`) were harmless.
  - **A long chain of calls with an `if` in it** may need a `prove!` partway, to split it. Inside a
    body, `s.old` is what a `&mut s` points to now.

- **A guard in front of a spec that other crates compute must test the operation before the arguments**
  (#2057, two build cycles of `lower`). `lower`'s proofs compute eval's `call_full` for a builtin's
  literal name with symbolic arguments. A guard written `g (v ∷ vs) = …`, by cases on the argument list,
  is stuck there, and every such proof fails far from the edit; `scalar_op o && head_unscalar vs` reduces
  to `false` from the operation alone. A guard for an operation that a proof runs on a symbolic value
  (`!` in `reval-iter_r`) goes inside that operation's own cases instead, as `unary` has `!f`. Build
  `//crates/verne/lower` after any change to `call_full` or `refusing`.

- **A test that every call of `Builtins.call` passes must compute on concrete names alone** (#1682, #1735).
  `lower`'s specs call builtins by name (`tuple`, `iterate`, `!`) on arguments their proofs don't know, and
  unfold `call`. A new condition there that starts with a test of the arguments (`leb (length vs) 2 && …`,
  a value's kind) is stuck, and `reval-iter_r` and a `tuple` proof fail far from the change. Put the test
  that the name settles first, so `&&` computes to `false` for the names `lower` uses; and make it one atom
  for a name no proof knows (`index-end-run`'s `fname`): a bit of a number (`in_mask call_mask o`), then an
  `unfoldable` rest. A chain of `eqb o k` tests there is a case each, and `grind` stops at its depth limit.
  Lower's M4 checker (`Check.antt`) also computes `call` by `refl` on numbers: put a test those settle
  (`texts_in vs`) before the rest, or its rows wait on the rest; and a row that must read an `unfoldable`
  (`Candidates.listed`, for the constructors) names it on its `unfolding` line.
  Where the name is in the mask and the value is unknown (`iter_r`'s `!` of `===`'s answer), shut the call in
  the caller's spec instead (`Reval.not_r`, #1735): `grind` hits its 600 case splits on the stuck tests.
- **A `refl` about `base_process` runs all of Base's source** (#4420): about 42 of the 50 million steps, so the next file
  of Base puts it over the limit. Compute from `prelude_laws`' `P`, and state the law of `base_process` by `base-is`.

## Rattle code and contracts

- **"is for whatever some types hide, so a definition that cites it has to take those too"**, with the
  `⦃…-Hidden {𝓁}⦄` arguments already there, means their level is wrong: a function that calls a `level l`
  function (`ended`, `serve`) takes them at `{1 ⊔ 𝓁}`, though `.dev`'s suggested text prints `{𝓁}`. Copy the
  level from a proof of a caller of the same functions (#3686, layer 3b; one cycle).
- **A `ghost { from … use }` takes a constructor only under its declared name.** AnTT files accept
  `pub from M use done as ok` and import `ok` from there; a Rattle ghost import of that `ok` is refused
  ("a constructor can be imported only under its declared name"). Import `done` itself, or name it
  qualified (`bs.ok`) (#897, base's `ok`/`thrown`).
- **"this name is already taken" at a `#[derive]`** means the derive is duplicated: an insertion landed
  between an item and its attributes (spill 005).
- **A NaN that `MaybeNan` arithmetic gives has no bits you may rely on.** Rattle's model forgets
  them (`forget_nan_bits`), and `to_bits` of one may give any NaN. Julia's `===` and `reinterpret`
  do see the bits (x86: `0/0` is `0xfff8…`), so `base::float64` checks for a NaN and makes the bits
  itself. Plain `f64` operators also carry a proof goal that the result isn't NaN.
- **`as` must be exact outside the dialect.** Round an integer to a float with
  `f64::rounded_from(i64)`, cut a float to an integer with `core::num::casts::FloatCast::cast`
  (saturating), and read a word as signed with `cast_signed`.
- **When a float contract fights the tactic, state the spec in the operations the code uses**
  (`to_int`: the range, then the cast rounding back to `x`), let the difftest show it is Julia's,
  and file the proof that it equals the declarative form (#301).

- **A cast out of range is a goal, not a wrap.** `w as i64` for `w ≥ 2^63` must be proved impossible.
  Build `i64::MIN` as `-MAX - 1`, and draw test values already in range.
- **`x as f64` on an integer is defined only when it is exact** (`|x| ≤ 2^53`).
- **A shift by the width or more is a goal:** `1u64 << k` needs `k < 64`.
- **`u128` sums are goals too.** In tests, `checked_add` and compare the `Option`s.
- **Short-circuit `||` and `&&` give the proof a tree of branches.** For a decision that the contract
  states as a formula, write `|` and `&` on `bool`, so the fact is the formula.
- **A function that isn't total still needs every bound proved;** a `requires` or an `assert!` states
  what the code needs.
- **An `f64` argument carries `fits`:** `known.ranges.x.0`, which RattleSep's `of_bits-to_bits` needs.
- **A constant that names other constants** needs `const_eval = True` on its crate.
- **Rattle enforces the orphan rule.** `Show` and the comparison traits are implemented in the type's
  crate, or in the trait's (this is why `show` is a crate of its own).
- **A type that holds a `Vec` of itself needs no model.** Rattle makes `Tree` and a list of its own,
  `Tree-list` (`-nil`, `-cons`, with `Tree-list-back` from a `List`), in one `mutual` block, so specs and
  proofs recurse over both in a `mutual` of their own (`crates/util/treeform`, #755). Its derived `Drop`
  is total given a size: each child is smaller, and `always_ends`
  (`Rattle.alloc.specs.Lemmas.Global`) answers for the allocator.
- **Its derived `PartialEq` can't be total:** a `Vec`'s `==` asks that comparing any two items ends, not
  just its own, so the goal `eq-…-ends` is false (#755). Compare such values another way.
- **A linear value must be passed on:** a `Recorder` is `finish`ed, not dropped.
- **`gen` is a keyword** (reserved, as in Rust 2024), so a module can't be named `gen`.
- **A new IO helper in a crate with `specs/Allows.antt` needs its own row,** even when it is
  `#[unconfined]` and its only caller has one: `goal metadata-effects: DoesNoOther (… (is_dir-allows …))`
  is the sign (#2967, the verne binary's `is_dir`). Add `("NAME", unrestricted)` in the list's order,
  and name it in `limits.ts`' `HOSTS` too.
- **A public function named like a module row takes that row's allowance.** A crate's
  `specs/Allows.antt` keys its rows by path, so a root function named `tests` falls under the
  `("tests", unrestricted)` row that is meant for the test module. Its callers then can't prove they do
  nothing else (`goal tests-effects: DoesNoOther (tests-allows …)`). `semantics`' test-runner profile is
  `testing()` for this reason (#1251). Don't name a public function after a module that has a row.

## Macros and tests

- **After a call whose contract is a spec of the new state, a test knows only that spec** (#1226): a
  later call that `requires` the state's length (`union_all`, `scoped`, with `length g < 2 ^ 32`)
  is a goal the tactic can't close once `g` came back from such a call. Make the checks that need it
  first, or use a fresh store for each case that needs one.
- **A `rattle_test`'s `size` doesn't lengthen one test's limit** (B98, B100): Rattle's runner
  (`@rattle//bazel:run_tests.sh`) runs each `#[test]` in its own process and stops it after its
  SECONDS argument, 60 by default, whatever Bazel's `size`. Give the target `args = ["120"]`, or split
  a slow test: a corpus by `corpus::run_part` (#3230). `--test_arg=600` raises it for one run.
- **A test compares a generated table's length with its `COUNT`, never a literal** (spills 023
  and 052): `assert!(ds.len() == 35)` broke when a builtin was added, first in eval's tests and then,
  after eval's fix, in types' (`types/tests/src/store_tests.rt`). Read `types::builtins::COUNT` or `OPS`; eval's
  README lists what else changes when the table grows.
- **A test function's goals can't be answered in `proofs/`** (spill 028): `crate.needs` doesn't
  list test-only functions. A test helper whose goals need a hand proof (`desugar_first`,
  `tree_run`) goes in the library, outside `#[cfg(test)]`.
- **`prove_*!` sees through a macro, not a function** (#1714, #1718): a test helper `fn` with no
  `ensures` leaves its result unknown to a proof, so prove-up gives the claim back. Build the
  values and read the results with `macro_rules!` helpers (treeform's `leaf!`, `why!`; utf8's `first!`).
  The verne skill's `references/tests.md` says the same.
- **On literals, the default tactic computes Bools and enums, but compares only short byte lists**
  (#1714): treeform's `well_formed` on literal trees and `read`'s `Reason` prove, and so does `write` of
  `x::K`, but not of `x::Identifie`. A claim near that edge can stop proving when the other claims in
  its closure change. Leave such a claim a runner check, and say why in the test. normalize's table
  lookups don't prove at all, since the tactic doesn't evaluate the specs over the tables.
- **Line numbers in expected text break when lines move.** Use `let line = line!();` on the line of
  the check.
- **A macro variable inside ghost text** may be only a number, `true`/`false` or a path. This is why
  there is no `field!` macro.
- **`&mut` and macros:** `&mut $why` fails when the argument is itself a `&mut` parameter. Take a
  `&mut` expression.
- **Macros from another crate** are imported by name: `use expect::{expect_that_pure, …}`.
- **No macro can write a closure's `total_if`** (#1116): Rattle's `docs/MACROS.md` forbids a
  contract written in a body, or in another crate. So there is no `body!` for the runner's closure
  header, and the error is a misleading "syntax error" at the `macro_rules!`. `ladder.ts`'s passes
  write the header (Rattle note #942).
- **IO in a `#![total]` crate:** a test that prints is `#[partial]`, and so is a `Property::holds`
  that calls `check`'s generators. A test with `assert_that_panics!` declares `always io { ⊤ }` and `panics_only_if { ⊤ }`.
- **A generator's value is a fact only if the generator says so:** `check`'s `Gen` has `gives`, and
  each constructor names its fields, so `words(1, 9).draw(c)` gives `1 ≤ x ≤ 9`.
- **A library's tests that use `expect`** live in a package of their own (`crates/rattle/check/tests`)
  when `expect`'s tests use the library: test dependencies are built with the library, so the two
  would be a cycle.
- **Reading a file in a test:** there is no `include_bytes!`, and `rattle_test` takes no data. Use
  `rattle_files` and `testfiles` (`crates/rattle/testfiles/README.md`). No spaces in the file's path.
- **A mutation run of a library runs only its own tests,** not its users': cover it in its own tests.
- **A planted `assert!` that can't fail plants nothing** (#950): `assert!(1 + 1 == 2)` is proved never
  to abort, so a `#![never_panics]` crate accepts it. Plant one that can fail, such as
  `assert!(Vec::<u8>::new().len() == 1)`.
- **Under `#![never_panics]`, a test's `assert!` is a goal:** give the test `panics_only_if { ⊤ }`, or
  check with `expect_that_io!`, which records and doesn't abort (or move the test to the runner, #943). A `Property::holds` can't take the clause
  (an impl can't add one), so what it calls mustn't panic.
- **A `run/*.out` starts with Verne's status line, not with what Julia printed.** Each
  `tests/conformance/run/X.out` is `ok` (or the error's line), then the warnings, then the output
  (`run_check`'s `run_text`); an `unsupported/X.refused` is that line with its `[R…]` code. A file
  written from `julia_probe.sh`'s stdout fails as "verne gives: ok …" beside text that looks the
  same. Write expectations with `tests/conformance/regenerate.sh` (under `tools/shell/probe.sh`),
  never by hand (eleven spills, 064 to 201).

## Crates and the build

- **Find the repository's root by `MODULE.bazel`, never by a path's depth:** a script at
  `parents[3]` broke when its crate moved a level down (#785, spill 048).
- **A new crate exists for the tools only once `git add`ed:** `crate_dirs` (Python and TypeScript) lists crates by
  `git ls-files`, so crate_docs, group_check, spec_check and lemmas don't see an unstaged one (spill 047).
- **Moving crates:** `tools/typescript/src/move_crates.ts` rewrites paths and links, but not the tools' tests'
  sample layouts (data), and not a path written by depth; tests read real files through `crate_dirs`
  (#785, spill 046).
- **An edit to `tools/typescript/lib/toolkit.ts` (or `lib/crate_dirs.ts`, `lib/crate_size.ts`) stales
  every keyed generator.** Each key hashes `crate_dirs.ts`'s imports, so the static presubmit then
  asks to rerun all seven slow Julia generators (`base_methods.jl` alone is about 11 minutes). Put a
  new shared helper in a lib no keyed generator imports (`generated.ts`' `keyOf`; parsimony pass
  2026-12-30, where `pySuffix` went to `lib/pyrepr.ts` for this reason).
- **A spec that imports a new crate needs that crate in `tools/shell/spec_check.sh`'s project**
  (spill 021): its standalone AnTT project lists `lexer` and `syntax` (and what they import), and
  leaves out lemma files that use `RattleGenerated`. `tools/shell/presubmit.sh --static` runs it in
  seconds, so the miss now shows before committing.
- **`--only` with a prefix that names no function checks nothing.** The output, "no function's name
  starts with 'zzz'", reads like a pass, but nothing was compiled: a spec with a missing import
  (`Option`, `||`) passes it and fails on the next full run. It cost about 25 false checks over 22
  hours (spill 001). To check a new spec alone, give `--only` a real function's name, one whose
  contract uses the spec: the crate's specs are checked with it. Rattle has no specs-only target;
  #552 asks for the message to say that nothing was checked.
- **A crate takes its package's `src/`, `proofs/` and `specs/`.** Generated sources must be a crate's
  root (the compiler finds modules relative to the root, and a generated file is under `bazel-out`),
  so `rattle_files` makes a crate of its own, in a package of its own.
- **A second checkout or worktree** needs `../rattle` beside it (a link will do) and a copy of
  `user.bazelrc`, which git doesn't track. Worktrees under `.claude/` are in `.bazelignore`, so that
  `bazel //...` doesn't build them.
- **A test that runs a program with deep calls needs the binary's 1 GiB stack.** Calls nest up to
  100,000 deep (#663, about 3 KB of native stack a level), and a test thread has 8 MB: it fails as "ran
  out of room". Run the evaluation in `std::thread::join_with_stack(1 << 30, …)`, in a function without
  `io` clauses: a closure can't call one that has them (`corpus::run` does; a `Checker`'s `agrees`
  doesn't, so `tests/conformance/run_check` runs each program there).
- **A new `Value` or `Exception` variant reshapes every positional default-arm proof** (`elim …in_default….is [ … | inr^k x ↦ … ]`): the last arm splits in two. `bun tools/typescript/src/split_default_arms.ts FILE…` does it; then the trials name what is left (#740).
- **A larger `Exception` or `Value` variant overflows deep recursion's stack.** Every `Outcome` and
  `Valued` on the stack is as large as the largest variant: `MethodAmbiguity` with two more `Vec`s
  made lowering's `reval_agrees_with_lowered_code` fail as "ran out of room" (exit 133, a stack
  overflow; #642). Box a new variant's large payload (a `Box`'s model is its content, so the spec
  doesn't change; the derived equality's `NAME-fields` then has one field for it).
- **`//crates/verne/cli` doesn't build the `verne` binary, and a driver package has no default
  target.** The binary is `//crates/verne/cli/verne`; the drivers are
  `//crates/verne/{eval,lower}/driver:{eval,lower}_driver_unproved`. Building the package leaves the
  old binary in `bazel-bin`, which answers with retired codes, or shows up as difftest's "the
  operation tables are out of step". `layer_check.sh` builds the binary (#3531); by hand, build the
  target, check its time, and read `quiet.sh`'s last line, not a `| tail` of a background run
  (spills 109, 137, 140, 165, 167, 176, 183, 196).

## Workflow

- **Only a full presubmit run clears its stamp** (`build/presubmit.ok`, which `ship.sh` and the pre-push
  hook read). Before #794's fix a `--static` run deleted it too, so a lint after a snapshot pass made
  `ship.sh` refuse the commit that had passed; the snapshot worktree keeps its own copy.
- **Squashing with `git reset --soft` stages only what was committed before.** Edits made after the
  last work-in-progress commit stay unstaged, so a plain `git commit` after the reset leaves them out.
  The presubmit's guard reports it ("there are changes that aren't committed"), and the presubmit
  then passed on the working tree, not on the commit. Run `git add -A` between the reset and the
  commit, and check `git status --short` is empty before pushing (#437).
- **Squash onto the branch's own base, never `origin/main` by name.** `git reset --soft origin/main`
  after any fetch (`schedule.py`, `gh stack` and the hooks fetch) moves the branch onto the newer main
  with the old tree, so the commit reverts everything that landed since: #1611's first push undid 7,772
  lines of others' work. Reset to `$(git merge-base HEAD origin/main)`, or to the layer below, and check
  `git show --stat HEAD` names only your files (#1484).
- **A stack's layer gets its own fixes.** A bug found while building a higher layer, in something a
  lower layer did, is fixed in that lower layer (amend it, `gh stack rebase`). Fixed above, the lower
  layer doesn't hold by itself, and a later halving search through the history stops at it (#784,
  spill 050; since #3680 the layers below the top get `--static` only, so nothing else catches it).
- **Chain a commit on the static check with `&&`, not `;`** (spill 061): `presubmit.sh --static; git
  commit` commits whatever the check said. Write `presubmit.sh --static > LOG && git commit …`.
- **A failed `gh stack init` leaves you on `main`,** and the commits that follow land there (2026-12-24:
  the branch name was taken by an old branch, and the output went to `/dev/null`). Never hide its
  output; check `git branch --show-current` before the first edit. Never commit to `main`.
- **A stack of one PR is no stack to GitHub:** `gh stack merge` refuses it; use `gh pr merge` (spill 051).
- **Search before filing:** `gh issue list --state all --search "WORDS"`, or a duplicate gets filed
  (spill 008).
- **A PR in a GitHub stack merges only through `gh stack merge`.**
- **A stack layer of two commits merges under its branch name** (#1001 landed as "exception kind"): `gh stack
  submit` titles a PR from its commit only when it has one, and `gh stack merge --squash` uses the title
  as the commit's subject. Keep one commit per layer, or set the title before merging, through REST:
  `gh api -X PATCH 'repos/{owner}/{repo}/pulls/N' -f title=…` (see the next entry).
- **`gh pr edit` fails under gh 2.46 (Ubuntu's package) and changes nothing** (#1108): "GraphQL:
  Projects (classic) is being deprecated … (repository.pullRequest.projectCards)". Change a PR's title
  or body through REST, as `tools/shell/ship.sh` does: `gh api -X PATCH 'repos/{owner}/{repo}/pulls/N'
  -f title=… -F body=@FILE`. gh 2.102 doesn't fail this way; REST works under both. Labels have their
  own REST call: `gh api -X POST 'repos/{owner}/{repo}/issues/N/labels' -f 'labels[]=handoff'`.
- **`gh stack submit` fails on a stale remote-tracking branch** ("stale info") of the same name as an
  old, deleted one: `git fetch --prune` first.
- **A planting script that backs files up by base name clobbers one with another**: `specs/Atoms.antt`
  and `lemmas/Atoms.antt` shared `Atoms.antt.pb`, and the spec was "restored" with the lemmas' text.
  Name each backup by its whole path, and compare each restored file with a copy taken first.
- **Plant with `bun tools/typescript/src/plant.ts` (#650)**, which guards against the four entries below. Its own
  pitfall: a check counts as catching the plant when it fails, so a check that greps for the failure
  (`… | grep -q "did NOT complete"`) inverts it; give the command whose failure is the catch.
- **Never run two planting scripts at once, or plant while anything builds or commits.** Two runs
  of one script shared its backup path: the second backed up a file the first had planted, and
  "restored" the plant. A commit and its presubmit then caught two other planted bugs in
  `specific.rt` (#638); killing the first run mid-plant left two more. Before planting, check with
  `pgrep -af` that no other planting run is alive. Give each run a backup of its own
  (`tempfile.mkdtemp`). After every run, `diff` the file with the copy taken first.
- **Never `git checkout FILE` to undo a planted bug:** it discards every uncommitted change in the
  file. Restore from a copy, and write planting scripts to restore in a `finally`.
- **A planted "false" conclusion can be true.** `cmp-head`'s `node (cmp (n - 1)) … []` planted as
  `node (cmp n) … []` was accepted, by a full build too: with no arguments `node` never calls the
  function it is given, so both sides compute alike. Before reading an accepted plant as a hole,
  check that the planted statement is false; plant one that fails on a concrete case (#378).
- **Don't edit the working tree while presubmit runs.** It checks that the tree is clean only at the
  start, and its later stages build from the files as they are then: a difftest's driver can be
  built from half-written code of the next layer. Run it with `tools/shell/presubmit_snapshot.sh`,
  which checks the commit in a worktree of its own, and keep working (#794); if a run in the tree was
  edited under, rerun the stages that ran after the edit on the commit alone (#378).
- **A git worktree outside the checkout's folder finds no Rattle.** `MODULE.bazel` and presubmit look
  for `../rattle` beside the tree, and `user.bazelrc`, which can say where else it is, is ignored by
  git, so a new worktree has none. Presubmit fails at once with "there is no Rattle checkout". In the
  worktree, write `user.bazelrc` with `common --override_module=rattle=$HOME/git/rattle/rattle` (the
  full path) before building. `tools/shell/worktree.sh PATH [REV]` makes a sibling worktree with the
  checkout's `user.bazelrc` and the reference Julia's override (#794).
- **A background presubmit's "exit code 0" is its wrapper's.** Run as `tools/shell/presubmit.sh > out;
  echo "presubmit-exit $?" >> out`, the task reports the `echo`'s status. Read the `presubmit-exit`
  line, and gate the push on it (`grep -q 'presubmit-exit 0' out && git push …`): #680 was pushed
  and opened on a failed run.
- **Changing a difftest generator reshuffles the presubmit's seed-1 cases.** A rare known-slow
  case (#644) then fails the gate on a layer that didn't cause it. Find which part is slow
  (`time` the driver on the case, and on it with the new construct swapped out) before deciding
  whose fix it is.
- **Never write a closing keyword before an issue number in a PR body, unless that issue is meant to
  close.** GitHub reads close, closes, closed, fix, fixes, fixed, resolve, resolves and resolved, in
  any case, with or without a colon. #2337's body said "listed to close: #122 #843 …", and GitHub
  recorded 11 closing references. `handoff.sh` then posted **Handed off** on 15 unrelated issues and
  rewrote their actuals, and the merge would have closed them all. Write "listed for closing:", or
  name the issues without the keyword. `handoff.sh` now stops on a closing reference that the title
  doesn't name, nor a parent of it (#2340); `--yes` goes on when each one is meant.
- **A PR title names only the issues it works on.** `handoff.sh` posts a hand-off and records
  actuals on every open issue the title names: "#2079's last edges wait on #2671" handed off #2671.
  Name other issues in the body (spill 075).

## Many agents at once

Each of these passed its own layer's checks and failed at the batch presubmit, or cost a merge
repair, on the first day run with a pool of agents (#1720, #1717). An agent's own checks can't see
a sibling layer, so the rule is what to do before handing off.

- **Rerun the generators after every rebase onto `main`** (`bun tools/typescript/src/renew.ts`,
  or `git rebase origin/main --exec 'bun tools/typescript/src/generated.ts --fix --amend'` for a
  stack; since #3390 a generated file keeps one side of a merge, never conflicting, so it is stale until
  then; `renew.ts` in the middle of a merge settles the ones that git couldn't, #4424). A generated table is stale as soon as a sibling layer adds a row to its source:
  `NAME_MODULES` and `NAME_INITS` were generated over 36 declarations, #744 had added four, and the
  batch failed on the generated-file check (#1636).
- **A name imported twice merges cleanly and doesn't build.** One layer imported `builtin_supers` on
  a line of its own, another added it to an existing `use`; git kept both, and Rattle said "the name
  `builtin_supers` is already taken" (#1621). After a rebase, build the crates whose import lines the
  rebase touched, even with no conflict.
- **A new variant or field on a shared type breaks what siblings wrote meanwhile.** #744's
  `Value::Str` and `Value::Char` left another layer's three `match`es incomplete, and two new fields
  on `Decl` left sibling tests' record literals short (#1636, #1683). Say on the issue, before the
  layer lands, that a shared type is changing; in tests, build such records through the testing
  crate's constructor, never a literal.
- **Don't name a proof step after a number other layers move.** `INTRINSIC_DECL` is `COUNT + OPS`;
  a sibling added a builtin, and `if-d-eq96` had to become `if-d-eq97` in `Tuples.antt` (#1646).
  Name the step for what it is about.
- **Builtin op numbers were allocated by hand, so parallel layers took the same ones.** Three rebases
  in one day repaired `canon`, `op_of` and hand-kept ranges in `eval/src/builtins.rt` (#744's layers,
  #1556, #1574 and #1583). Since #1766 a builtin is a row of `eval/builtins.tsv`, numbered by its
  place, and the rest is generated: after a rebase that merged two layers' rows, rerun
  `bun tools/typescript/src/builtins_table.ts` and take its outputs, never either side's. Test an
  operation with its generated `ops::is_<key>(o)` (spec `ops.is_<key>`, `ops.OP_<KEY>`), never
  `o == N`: a number, even a named constant, ends up in the goal's name (`if-o-eq36`), and the
  predicate's goal is `if-is_colon` (#1766). An order test takes the constants,
  `(ops::OP_FIRST <= o) & (o <= ops::OP_FIRSTINDEX)`, whose goal is named after `o` alone. `presubmit
  --static` runs `bun tools/typescript/src/ops_keys.ts --check`; after a rebase over #1766, `--write`
  rewrites a branch's numbers and its proofs' `if-o-eqN` names by key.
- **The spec's `op_of` is shut, so that the table's size never reaches a goal** (#2762). While it was an
  `abbrev`, every goal about `op_of name` let the default tactic unfold the whole table, and each new row
  made those goals dearer, until #2760's 18 rows pushed `sub_index` and `main_read` past the tactic. Now
  `op_of name` is one unknown: reason from `known.op_of-o.ensures.value` and the `is_KEY` tests. To
  compute it at a name written out, write `unfolding op_of` and import it from `Rattle.eval.specs.Ops`,
  where it is declared (`Builtins`' `pub from` passes on a name that can't be unfolded), as
  `proofs/Table.antt` and the generated `TableSound.antt` do.
- **A change to a driver's wire format lands alone, first.** The `types` driver moved from hex text to
  bytes while three sibling layers added ops in the old format; the driver, `types.jl` and three
  generators each needed a repair in the batch (#1664).
- **A program under `tests/conformance/unsupported/` must run cleanly in Julia.** The folder holds
  programs Verne refuses and Julia runs; the presubmit regenerates their expectations with the
  reference Julia and stops on one Julia itself rejects (two batches, #1675). Run
  `tools/shell/compare_julia.sh FILE` on it first; a program that errors in Julia belongs in `reports/`.
- **A copy of a dispatcher needs a parity test the day it is made.** The machine's copy of `apply`
  missed a check (`lacks_ctors`, #1052) that the recursive one had gained. They are one step now
  (#921), but any second path through the same decision goes stale the same way.
- **`git stash` is shared by every worktree.** A bare `git stash pop` in one worktree can apply
  another agent's entry. Set work aside as a commit on your own branch (#1745).
- **Don't wait on a background job with `sleep`.** 118 calls slept 7.6 agent-hours in one day, most
  of them polling a mutant run's log, each holding a worktree. Start the job in the background and
  take its notification, or report and let the coordinator resume you.
- **A question that blocks the coordinator idles the pool.** One blocking question held ten
  worktrees for 129 minutes. Put it on its issue with the `decision` label, go on with what it
  doesn't block, and fill free worktrees from the Ready queue before asking anything in the session.
- **"API rate limit already exceeded" with quota left is the burst limit, and only GraphQL is
  refused.** Every agent shares one account's limits, and a run of writes trips GitHub's secondary
  limit while `gh api rate_limit` still shows thousands of points. `gh pr create`, `gh pr edit`,
  `gh stack submit` and `gh project` all go through GraphQL and fail; the REST API usually still
  answers. Wait a few minutes before the next write, and pace writes seconds apart. If a PR must
  be opened meanwhile, REST does it: `gh api -X POST repos/crutcher/verne/pulls -f title=… -f
  head=BRANCH -f base=main -F body=@FILE`, and `gh api -X POST repos/crutcher/verne/issues/N/labels
  -f 'labels[]=handoff'` labels it. `handoff.sh` does the REST part itself, says what is left and
  exits 75; run it again later. REST can't set the project's Status.
- **Write a spill when one of these costs you a cycle.** `scratch/` is git-ignored and not shared
  between worktrees, so end your report with a "Spills" section
  ([AGENT_START.md](AGENT_START.md#5-hand-it-off), step 4; #1743); 101 agent runs wrote none.
- **GitHub says "rate limit exceeded" with quota left.** Every agent shares one account. Its
  GraphQL budget ran out several times on 2026-12-25, and the secondary limit (too many writes close
  together) refuses a call while `gh api rate_limit` still shows thousands remaining. Space writes
  about three seconds apart; on a refusal, wait and retry, don't loop. REST has its own budget: a
  PR's body, an issue's comments and a new comment all work through `gh api repos/crutcher/verne/…`
  while GraphQL (`gh pr view`, `gh issue view`, `schedule.py`) is out.
- **A `schedule.py` verb on one item takes minutes.** `review`, `kind`, `add`, `claim` and `release`
  each read the whole project first (#1943). Give the call five minutes, not a tool's default two: cut
  off, it has usually made its write and printed nothing. `schedule.py sync` with no flag is not a
  dry run of everything: it renumbers Rank and Iteration, and only the claim and label mirrors wait
  for `--apply`.
- **Ask before force-pushing a branch others build on.** A shared base (`rfc/base`, the bottom of
  someone's stack) was rebased and force-pushed with byte-identical content and a sound reason, and
  it was still everyone's branch: each PR on it shows as changed, and a sibling mid-rebase loses its
  base. Ask the coordinator first; your own layers' branches are yours to force-push.
- **Look for an open PR that deletes the file before you change it.** A port in Handoff
  (`binary_check.py` to `binary_check.ts`, #1907) deletes its Python file when it merges, and a
  change made to that file meanwhile is lost in the merge or has to be made twice.
  `gh pr list --search "FILENAME in:title,body"` before claiming; put the change after the port, as
  a follow-up issue that names it (#1930 did).
- **A record or tuple that grows a component breaks siblings with no textual conflict.** Loops as
  triples, `Matches`' ninth part and a leading `List Seal` argument each broke other layers' `.N`
  indexes and call shapes after clean merges (spills 090, 101, 146, 159 to 163). Make a context that
  layers extend a `record` with named fields. After rebasing over such a change, find the old
  shape's users with `where.ts NAME`, and grep the batch's added lines before building.

## Shell

- **Bash reads a script as it runs it:** a script in the checkout that outlives a branch switch reads
  the new file at its old offset. `presubmit_snapshot.sh` and `ship.sh` are each one function, called
  at the end, so bash parses all of it first (spill 054). The same holds for an edit:
  `tests/conformance/regenerate.sh` runs for four and a half minutes, reading itself and calling
  `compare.ts` throughout, so don't edit either, or switch branches, until it ends.
- **A daemon inherits a `flock`'s descriptor and keeps the lock:** Bazel's server, started inside a
  locked run, held `build/presubmit_snapshot.lock` after it ended. Close the lock's fd for such
  children (`cmd 9>&-`) (#794).
- **Probes and builds share the machine's memory:** a session measuring `verne`'s stack with very deep
  nesting and calls, beside other agents' builds, filled it, and the OOM killer ended the session
  (2026-12-24). Run a limit probe under `tools/shell/probe.sh` (a 1 GB cgroup cap), measure at small
  sizes and extrapolate. `tools/bazel` lets the machine's slot count (`~/.cache/verne/bazel-slots/slots`; 3 on the maintainer's machine since 2026-12-30, 2 if unset) Bazel builds run at once and queues the rest.
- **Bazel colours its output, so `grep "^ERROR"` misses a failed build:** the line starts
  `\x1b[31m\x1b[1mERROR:`, the build looked clean, and the old binary ran (spill 053). Gate on the
  build's exit code (`bazel build … && ./bazel-bin/…`), or pass `--color=no` before grepping.
- **A shell variable doesn't outlive its call:** each tool call is a new shell. Name scratchpad files
  by their absolute path in every call, never through a variable set in an earlier one (spill 037).
- **Rewrite prose by exact replacement.** A regex that replaced a README bullet "up to the next `- **`"
  ran into the next section and ate its `## Pitfalls` heading (#790, spill 045). Anchor such a regex at
  the next heading too (`(?=\n- \*\*|\n#)`), and prefer exact replacements that assert they match once.
- **Quote a heredoc that holds Markdown: `<<'EOF'`, not `<<EOF`.** Unquoted, the shell runs each
  backticked word as a command and drops it: a README edit in Python lost every `` `name` `` it
  wrote (#328). Use an unquoted heredoc only to substitute a shell variable, and then keep backticks
  out of it.
- **`pkill -f PATTERN` matches the shell that runs it**, whose command line holds the pattern: the
  call dies with exit 144, and nothing after it runs. It happened ten times, six of them after this
  entry was written (spills 013 and 060). Don't use `pkill`: `tools/shell/stop.sh NAME` stops processes by
  exact name, and `tools/shell/stop.sh -f PATTERN` by command line, skipping its own shell and its
  parents.
  Since #1390 a hook, `tools/shell/guard_pkill.sh`, refuses such a Bash call and names `stop.sh`. It
  reads the command's text, so a heredoc or quoted string that spells a kill command after `;`, `|`
  or a backtick is refused too: write that text with a file tool and pass the file.
- **`awk … > f.tmp && mv f.tmp f` drops the file's mode.** It cost `presubmit.sh` its `+x` (B101,
  "Permission denied"). Write back with `cat f.tmp > f`, and check `git diff --summary` for "mode
  change" (spill 116).
- **Run scratch Python with `python3 -I`.** Another agent's `bisect.py` in a shared scratch folder
  shadowed the standard library (spill 170).

## Julia oracles

- **`julia` outside the repository isn't the reference.** juliaup's directory override makes the
  repo's `julia` the reference 1.14.0-rc2; anywhere else (`/tmp`, the scratchpad) it is the default,
  1.13. Probes run there gave 1.13's answers: `a, b = (1,)` a `BoundsError` where 1.14 has a `syntax`
  error (#340), and `function argument name not unique: "x" around FILE:1` where 1.14 has no location
  (#656); both entries were written, and the second miss came anyway (spill 009). A third: rc1 seemed
  to name a program's first closure `#2#3` when run from the scratchpad, against `#1#2` in the repo;
  it was 1.13 naming it (#1784). Run every probe with `tools/shell/julia_probe.sh`, which runs the
  reference wherever it is called from and checks its version. Its `--command` gives the reference's
  binary by absolute path, so a script can run it from any folder; plain `julia`, or `Base.julia_cmd()`
  under a `julia` started outside the repo, can't be trusted there.

- **Julia 1.14 reads code as edition 1.13 in two places, without a warning (checked on 1.14.0-rc1).**
  `Meta.parse` and `Meta.parseall` without `mod`, and code run in a module made by `Module()`
  (base/meta.jl:308-314, src/module.c:763). There 1.14's syntax (`typegroup`, `+%`, `break` with a
  label) is an error, which `parseall` returns as an `:error` expression inside its `:toplevel`
  instead of throwing. Pass `mod=Main` (or `mod=Base`), or call
  `Core.set_edition(m, Base.LATEST_EDITION)` on a new module first, and after parsing files check that
  no `:error` came back. A search over Base parsed without `mod` missed two fifths of its statements
  (#1043, #1093). The scope oracle's `scopes` (tools/julia/difftest/lower.jl) still parses without `mod`, so
  it answers `error` for 1.14's syntax; `lower_probe.sh` once printed 1.13's `ParseError` for `try break
  catch e end` too, and an issue was filed against a parser that was right (#2896). A `ParseError` from
  an oracle is the reference's only if `julia_probe.sh FILE` gives it as well.

- **Pass mixed arguments to a Julia function as a tuple, not an array.** `[-70, false]` promotes
  the `Bool` to an `Int64`, so `println(args...)` prints `-700`. The difference looked like an
  interpreter bug for a cycle (#286).
- **Check Julia's evaluation order, on the reference Julia, instead of assuming it.** It changes
  between versions: 1.13's flisp ran a comparison chain's compound second operand first
  (`expand-compare-chain`, #309), and 1.14's JuliaLowering runs it left to right (#366). An `=` among a prefix call's
  arguments is a keyword argument, even in parentheses (#307). Print from each operand
  (`begin print(1); 1 end`) to see the order.
- **Julia counts bytes from 1, so its 0 means "none".** JuliaSyntax's `paren_content_byte_index` is
  0 when unset, and a mark's `byte_index` is never 0. Verne's bytes count from 0, so a 0 there is a
  real byte: a macro call at the start of a file matched the unset index (#366). Keep such a value
  counted from 1, as Julia does, and compare with the mark's byte plus one.
- **In Julia 1.14 a precedence lives on the token, not on the kind.** Most operators are one kind,
  `Operator`, and `is_prec_*` reads the token's numeric flags; a few kinds of their own are tested by
  kind, and `is_prec_colon(:)` is false. Ask 1.14 about a token of the operator's text
  (`tools/typescript/src/classes.ts`), not about a kind by name (#366).
- **Julia has no fuel, so a generated program that never ends hangs the oracle.** A loop's bound
  joined to a test by `&&` lost it to the test's `||` (`k1 <= 3 && a || true`), and a 20,000-case
  run spun for two and a half hours before anyone looked (#335). Parenthesize what a generator
  splices into a condition. The watchdog in `run_julia` now stops a case that takes more than
  `JULIA_PATIENCE` seconds and names it. The driver's `outoffuel` points to the same case.
- **Julia 1.14 has two lowerers, and they can disagree.** 1.14.0-rc1 lowers through JuliaLowering by
  default, whichever way it is asked: `include_string` with or without a file name, and `Meta.lower`
  (checked 2026-12-23, for a repeated keyword and for `&x`; an earlier version of this entry had the
  last two going through flisp). `JULIA_USE_FLISP_LOWERING=1` brings flisp back, and so does an older
  Julia. Their messages differ ("repeated keyword argument name" against "keyword argument "a" repeated
  in call to …"), and so can their order (flisp reports a repeated keyword name before a short tuple
  that comes first; JuliaLowering reports the first in the source). The scopes oracle
  (`tools/julia/difftest/lower.jl`) uses JuliaLowering, which the project follows. Probe with
  `tools/shell/lower_probe.sh`, which goes through the oracle's own `scopes`.
- **Fuel that drops by one is wrong for a recursion that starts again on another handle.** `cover`'s
  `Type{t}` case asks whether `t` equals `u` with one step less, but `t` comes from the other side
  and can be as deep as the store, so equality was cut short and answered wrongly on a raw store
  (#562). The difftest couldn't reach it: normalizing flattens the right side's path. Give such a
  restart enough fuel for the whole store (`deep store`), and test a store built to starve it.
- **A tool that nothing runs decays.** `tools/shell/spec_check.sh` broke twice over without a sign: a
  struct with a model (which Rattle passes to an enum as a type parameter) made its type ordering
  fail, and lemmas that came to lean on Rattle's own library couldn't be checked by AnTT alone. The
  spec tools that need its project then failed with an unrelated message (#610). Give every tool a
  presubmit step, or retire it.
- **A probe written down is not a probe run.** #360's decision recorded that Julia's scope warning
  points at the first assignment anywhere in the scope; #484 built on it, with a test fixing that
  place. Probing Julia 1.14 again for the rendering (#367) showed the opposite: the first assignment
  in the block's own body, not in nested scopes (#486). Before building on a recorded Julia behaviour,
  rerun the probe against the reference Julia, and keep each probe's program in the test that relies
  on it.
- **In a worktree, `tools/typescript/src/lemmas.ts` needs `RATTLE`** (the Rattle checkout's path) when there is no
  `../rattle` beside the tree. Without it, it searches only Verne's crates and doesn't say so: `length-append`,
  `take_left` and three more of `native.List` were proved again before that showed (#755).
- **One query word can bury a lemma.** `bun tools/typescript/src/lemmas.ts replicate` lists many
  lemmas, and `head` cut `facts`' `replicate-snoc` off the list; a crate proved its eighth copy (#361). Query
  with the lemma's two words (`replicate snoc`), and read the whole list.
- **A new constructor breaks every answer by branch over a default arm.** A `match` with `_ =>`
  gives a fact `in_default-X.is` whose alternatives are the constructors it covers; one more
  constructor adds an alternative, and each `elim` over it must split its last one (#653, #656).
  `bun tools/typescript/src/split_default.ts --name in_default-X --times N FILE` does it; run `.dev` first to see which
  lists fail.
  A goal the tactic proved alone can fail too, with no `elim` to split: ast's seventh `Expr`
  constructor (`Quoted`, #1407) pushed lower's `struct_of`, a nested `match` whose `_` arm covered
  `Expr`'s and `Lit`'s other constructors, past the tactic's search. Move the nested pattern into a
  helper with its own spec (`mutable_of`), so each goal splits one type.
- **An alias in a spec the Rattle tactic unfolds can push a contract past its search.** Writing
  syntax's `modify` as `ix_modify` (facts' copy, #864) made `stream-glue_two`'s goal fail, though it
  never calls `modify`: one more unfolding step was enough. Keep such a spec function written out
  and prove it equal to the library's once (`modify-is-ix`), then state its laws through that. The same
  contract broke again when syntax's `proofs/Lib.antt` dropped its own `leaf_span-append` (in its default
  ruleset) for `Leaves`' copy of the same statement: leave a ruleset's lemmas where they are.
- **In the reference Julia, `Type{T}` is a `Core.TypeEq`, not a `DataType`.** `Type{Int}.name.wrapper`
  is `Core.AnyType`, so code that rebuilds a type through `t isa DataType` and `t.name.wrapper` gets it
  silently wrong; test with `Base.isType(t)`. `repr` of a type with a free variable can print an alias
  that drops it, so never `Meta.parse(repr(t))` (spill 069).
