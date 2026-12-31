# Effects through calls: the soundness statement for E4's L4 and L5

The issue is #3914 (E4 of #3687's E-plan); the question is posted there with the `decision` label. This
page chooses how an effect mark (`xir`'s `Mark`) of a body that calls the program's methods is stated and
proved. Rows 1 to 4 of the inference (frame-only, pure frame, the builtin table, `nothrow` under definite
assignment) are on main or in review; each marks a body that enters no other body.

## Recommendation

**Option B: a table-level theorem.** Each body in the run's table carries its own marks; a proved
checker accepts a table of marks or not; a body's proof takes its callees' marks as premises, and the
theorem closes the loop by induction on call depth. This folds L4 (the meet over dispatch's candidates)
and L5 (the fixpoint over a call graph's strongly connected components) into one statement. The search for
the marks (an SCC fixpoint) stays unproved, as napes asked on #3687 ("prove a checker, not the search").
World-age changes need nothing new: E3's readings already decide them. Option C can come later as a
generalization of B, if separate checking of packages or checked `@assume_effects` needs it.

## The problem

- **`Through` and `ThroughLog` quantify over every body table `bs`** (`passes/specs/Effects.antt`). A
  call that runs a program method enters `body_at bs (suc (Entry.method e))` (eval's `s_apply`). With `bs`
  arbitrary, that body can do anything, so no mark of a caller that depends on its callee is provable.
- **`effect_free` through dispatch:** `s_apply` interns the call type into the type store
  (`d.with_store`), so a dispatched call is not `MachFree`, even when the callee is.
- **`nothrow` through dispatch** must rule out `MethodError` (no method) and ambiguity. That needs the
  argument types, or a reading that the lookup found exactly one entry.

## Facts every option builds on

- **The table only grows, and no entry is rewritten** (eval's `Marks.antt`). An entry's index names one
  signature and one body for good, and `bs` is fixed for a run. Redefining a method adds an entry, which a
  lookup then finds instead.
- **A mark holds at a world when each of its readings finds there what it found** (`holds_at`, E3). A
  `looked_up` reading of call type `ct` records the entries dispatch found. After a method is added, the
  lookup finds another entry and the mark no longer holds at the newer world. This is Julia's
  invalidation by backedges, decided lazily at the frame's world instead of eagerly at insertion.
- **A callee runs in its caller's world.** A caller's mark that relies on a callee's mark must make the
  callee's readings its own (the union of read sets), so `holds_at` of the caller implies it for the
  callee. Julia does this by chaining backedges: invalidating a callee invalidates its callers.

## How Julia does it (1.14.0-rc1, `~/git/julia`)

- **Where effects live:** `CodeInstance.ipo_purity_bits`, beside `min_world` and `max_world`
  (`src/julia.h`, `jl_code_instance_t`). Effects are per specialization, valid for a world range.
- **The meet over candidates:** `abstract_call_gf_by_type` (`Compiler/src/abstractinterpretation.jl:118`)
  merges each matching method's effects (`merge_effects`, `Compiler/src/effects.jl:302`). If the matches
  don't fully cover the signature, or any is ambiguous, it clears `nothrow` and adds `MethodError`
  (`abstractinterpretation.jl:289-293`; `fully_covers` comes from `find_method_matches`, line 377).
- **Cycles:** `finish_cycle` (`Compiler/src/typeinfer.jl:433`) intersects the cycle's world ranges and calls
  `converge_cycle_effects!` (line 524), so every frame in an SCC gets one shared answer. `adjust_effects`
  (line 731) applies `@assume_effects` overrides, which are trusted, not checked.
- **Invalidation:** `store_backedges` (`typeinfer.jl:1032`) records, for each callee, that this
  CodeInstance depends on it; `jl_method_table_add_backedge` (`src/gf.c:2626`) records dependence on a
  signature with no match yet. `jl_method_table_insert` (`gf.c:3920`) bumps the world and, for each
  intersecting backedge, `_invalidate_backedges` (`gf.c:2346`) caps `max_world` and recurses through
  callers.

The mapping to Verne: `ipo_purity_bits` ≈ a mark's effects; `min_world`/`max_world` ≈ `holds_at` over the
mark's readings; backedges ≈ the readings, checked at use; Julia's eager invalidation is a cache
optimization whose soundness reduces to `holds_at`.

## The options

### A. Per XCode, against any table (today's)

A mark says its effects hold with any `bs`. Only bodies that enter no other body get marks; a call to a
program method gets nothing.
- **World age:** readings only; there is no callee to depend on.
- **Cost:** none.
- **Gives the optimizers:** marks on leaves. `#3916` (drop `enter`/`leave` around a `nothrow` body),
  `#3917` (dead-statement elimination) and `#3919` (folding) apply only where the protected code or the
  call enters no body, which excludes almost every call into Base (`+`, `getindex` and `<` are methods).

### B. A table-level theorem (recommended)

- **Statement:** `TableSound bs` says that every body of `bs` meets each effect its own mark names, run
  to depth `d`, given that every body it enters meets its own marks at depth `d - 1`. Induction on `d`
  gives `Through` for every body of a table whose check passes, with no premise left. A body that calls
  nothing keeps today's statement, against any table, as a corollary.
- **The checker:** for each body, its mark's effects are the meet of its own statements' rows and, for
  each call, the marks of the bodies the call can enter. A `looked_up` reading of a concrete call type
  names one entry; a coarser reading, "the entries of this function at the world", gives the meet over
  every method of the function, and needs no types (enough for `quiet`). Each callee's readings are added to the
  caller's. Recursion and mutual recursion need nothing extra: depth induction handles any SCC.
- **The search:** an SCC fixpoint in Rattle, unproved. The checker validates its output, and a rejected
  table falls back to the leaf marks.
- **World age:** a new method changes what a reading finds, so the caller's mark stops holding at
  the new world, and through the union of read sets so does every mark that relied on it. No body is
  rewritten, so a callee's mark never goes stale under a reading that still holds.
- **`effect_free`:** decide between a weaker condition, where the type store only grows (`MachFree`
  up to new types), and a reading that the call type is already interned (monotone: once interned, always
  interned). The first fits napes's #3928 second round, which relates processes through an injective
  map of types, and needs no new reading. The second lets #3917 use a plain simulation. Recommended: the
  weaker condition now, and the reading later if #3917 or #3919 need it.
- **`nothrow`:** needs a reading that names exactly one entry (`found ≡ some (k ∷ [])`), so neither no
  method nor an ambiguity, and a typed column for the argument types (or a concrete call type).
- **Cost:** 4 layers, about 16-22 h:
  1. eval: a step that applies a call whose `looked_up` reading holds at the frame's world enters
     `body_at bs (suc (Entry.method e))` for that reading's entry (`EntersIn`, from `reads-lookup_reading`),
     3-4 h.
  2. passes: the relative statement, `TableSound`, and the depth induction, including the depth-0 and
     fuel-out base cases (each effect holds of a cut run), 4-6 h.
  3. passes: the checker and the unproved SCC search; `quiet` over calls (and `effect_free`, after the
     decision above), 4-6 h.
  4. passes: `nothrow` through dispatch, with a single-entry reading and a typed column, 4-6 h.
- **Gives the optimizers:** marks on any body whose callees check, through Base. #3916 and #3917 work
  on calls into the program's methods; #3920's verdicts on annotations can cite a checked mark.

### C. Marks relative to an assumed callee summary, discharged at link time

A body's mark is proved against a summary `Σ`, a map from (function, call type) to effects, instead of
against the bodies in `bs`. At link time, a theorem checks that the table meets `Σ`.
- **World age:** as B; also, `Σ`'s entries carry readings.
- **Cost:** B's 4 layers plus about 2 (the summary's type, the link check), about 8 h more.
- **Gives:** what B gives, and also separate checking (a package's marks proved before its callees'
  bodies exist), `@assume_effects` as a summary entry to discharge (#3920's checked mode), and FFI
  contracts as summary entries (env bindings, #2473).
- **Relation to B:** B is C with `Σ` read off `bs`'s own facts. Build B so that its checker takes the
  callee marks as an argument, and C becomes a change of where that argument comes from.

## Not decided here

- **Whether the coarse reading (all of a function's entries at the world) is a new `Reading` kind** in
  `xir`, or a list of `looked_up` readings. Decide in layer 3.
- **The cross-check against Julia's `SLOT_USEDUNDEF`** is #4368.
