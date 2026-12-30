# RFC 04: One call semantics, so that the lowering theorem is about real runs

> **Adopted by the maintainer on 2026-12-27,** with one condition on the refusals of a partial `Base`: they may stop
> only the calls for which `Base` is truly partial. Second version, against `main` at `e287c9f27`.
> It replaces [the first][v1] and takes in
> [RFC 11][v11] and the question of a partial `Base` (#3031). Tracking issues: #975, #946.

*The reference is Julia 1.14.0-rc2. The bridge trials used rc1. The example gives the same on rc2.
**Proved**: accepted by AnTT, without holes. **Ran**: computed or compared.*

## What this decides

[`lower-refines`][refine] relates a covered resolved statement to its lowered code, subject to three size
bounds. For a value, return or throw in `reval` it gives the same outcome and process at all sufficient
fuels. Its [`s_eval_ir`][roots] takes **no method bodies**. The bridge that this RFC and #975 described
is false. The true one isn't worth merging. So the theorem should cover the run **with** bodies
([decisions](#decisions)).

## The old bridge is false

It said: a statement that defines nothing runs the same with the program's bodies as without, unless the run without
them is refused.

```julia
struct S end
Base.length(::S) = 3
s = S()
length(s)
```

The last line defines nothing. With bodies Verne gave `3`, as Julia does. Without them it threw a
`MethodError`, which isn't a refusal (proved from the specs at `b08fa24ea`).

**Why:** without bodies, a call of `length` goes [straight to the builtin][call]. With bodies,
[the evaluator can look for the program's method first][builtin].

**It starts at the first statement.** The proof counted [24 bodies][base] in that prelude. Even as
a first statement, `reverse((1, 2))` gave `(2, 1)` with bodies and was refused without them (proved).
Today the binary starts from [`base_process`][process], which runs a larger prelude including
`Base.Sys`. For code with bodies [the binary][session] uses [`eval_ir_in_told_by`][in].
[SPEC.md][spec] says that `lower-refines` covers a program's "statements before its first definition".
Even those need a theorem about the bodies already there.

## When bodies make no difference

**The code and the method table can't tell.** Keep the code, the table and the bodies of the example, but let `s` hold
a tuple. Now both runs agree. So no test that sees only these three can be right (proved). The state of the process at
entry decides.

`quietAt f` is a test on the code and that process. It is true **exactly when** the two runs with fuel `f` have the
same result, output and globals of `Main` (proved). It may have to run both to find out.

Top-level statements of the conformance programs that agree at every fuel (ran; 418 programs, `a449d1648`):

| Statement | Total | Agree | Differ | Other |
|---|---:|---:|---:|---:|
| before the program's first definition | 1,365 | 1,321 | 25 | 19 |
| a definition | 2,683 | 2,646 | 17 | 20 |
| after a definition | 1,188 | **507** | **670** | 11 |
| all | 5,236 | 4,474 | 712 | 50 |

With the five programs added up to `b08fa24ea` it is 4,484 of 5,247. "Other" doesn't lower, or follows a statement
that ends the program. Two long programs were counted in pieces.

**The total flatters the bridge.** `lower-refines` leaves definitions out anyway. After a definition, fewer than half
of the statements agree. How many meet the theorem's own premise, `Supp`, isn't counted.

**Agreeing isn't being equal.** Without the extension, `length(s)` gives the same `MethodError` in both runs, but the
one with bodies has added a type to the store (proved). A theorem about a program would have to carry that along.

## The theorem over the run with bodies

ADR 0011 [lets `reval` call the shared method runner][adr]. [Today's `reval`][calls] still calls
builtins and constructs types without running method bodies. [#2813's trial][port] beside it reaches
whole files, including some method bodies from source. It shares dispatch, frames and some definition
steps. Its port waits for #3379. The target for a statement is:

> For a covered statement, start with the same process, bodies, world, call depth and binding states.
> Use the same answers to requests. When `reval` finishes with a value, return or exception, the
> lowered code with enough fuel gives the corresponding outcome, process and binding states.

Keep the no-bodies case. To join statements, carry the states and the exchanges between them.

1. **Fuel.** [A callee gets what its caller has left][runner]. The caller resumes on its own balance.
   `reval` counts otherwise. [#3551][limits] proves stability for runs with bodies that
   neither exhaust fuel nor overflow, at larger fuel and depth with fixed answers. It awaits a port
   after #3379 (#346).
2. **A callee that runs out of fuel** must give “out of fuel” in the tree too. [The root with bodies][roots]
   already maps `exhausted` this way. A foreign reply can still supply that exception (#3647).
3. **The world.** [Dispatch reads it from the frame][apply]. `reval` has [`RState.at`][at] and can
   advance it [at a global store][bind]. #3538 moves the declaration and world advance earlier,
   first before the right side, then at rc2's precise point. Preserve where worlds advance. Across
   runs [#3696][queue] calls for strictly increasing renamings of worlds and handles.
   #3540 tracks the law for worlds.
   [The current relation][relation] allows only the identity.

**What sharing doesn't prove.** Running a body as the same lowered code on both sides leaves its
lowering open until step 4. A mistake in a shared step, such as answering before asking the
program's own method (#3065), is invisible to the comparison.

## The way there

| Step | Done when |
|---|---|
| **1. The fuel lemma,** #3551 | it checks in the build |
| **2. `reval` calls the shared runner,** #2813 | the example gives `3` in `reval` |
| **3. `lower-refines` with bodies,** also #2813 | it applies to the example, and SPEC.md says what it covers |
| **4. The same for a method's body,** from any frame | a body's lowered code does what its resolved tree does |
| **5. The forms left out,** #975 | no clause of `Supp` is `⊥` |
| **6. A whole program** | it starts from the binary's process, fuel and bindings and follows its loading and replies |

In [`Supp`][supp] fifteen resolved forms give `⊥` directly. There are also five exclusions on calls,
`catch`, `try`, `finally`, vectors with assignments and heads matching `bring_head`.
On an older `main`, covering `abstract type` took 160 lines, because `reval` ran
`eval_ir`'s own step. The others should share it too.

## Proofs about programs (was RFC 11)

`main` has [a first claim][claims], about `n < n + 1` from its bytes, and the proof that [later definitions don't
change dispatch in an earlier world][frame].

- **What a claim names:** [`run_program_from`][from] for a collecting run from the binary's process
  with its fuel. A claim about the binary itself must also follow loading and the replies it heeds
  (#3686), including failed writes. The shipped tree assumes successful writes (#3694). Arbitrary
  replies on the tree are research (#3710). `reval` is where the proof is done.
- **How:** rules in AnTT over `reval`, one for each form, with a visible bound on fuel. Two are proved on a
  [toy][logic].
- **When:** loop rules can start now. Step 3 reaches statements with bodies, step 4 a function's source.
- **A semantics that others can read** starts with one page on `<:` without `where`, for Julia 1.14. We write it.

## A partial `Base` (#3031)

Verne has some of `Base`'s methods. Before the checks below, for 48 of the 156
functions and types that the prelude or host code answered, we found a program with a wrong answer and no error. Among
108,863 calls in 3,191 existing programs we found none (ran), but most of these were chosen because Verne passes them.

Two checks on `main` protect different paths. A builtin can answer without a full dispatch.

1. **[Before accepting dispatch][apply]**, even to a program method, or reporting no method:
   could an unheld method win or make the call ambiguous? Refuse when the check says so (R1584, #3339).
2. **[Before a builtin answers][builtin]**, `may_take` or `meets_base` can trigger a probe for a method.
   There are also [guards on builtin answers][guard]. [#3065][cases] reports all 18 known examples
   refused at `30fa7226b` and asks for a conformance test.

**The condition is per call.** R1584 tests the call's types and the winning method. It lets through
a winner known more specific than the missing methods or one on the program's own types alone.
The test is conservative. It can confuse a program's type with a namesake in `Base`, such as a
`NamedTuple` inside a module, and refuse a safe call. The programs that came with
`Base`'s methods on user types and its generic comparisons (#2944, #2998, #2976, #2990) ran with the same output,
on `main` of 2026-12-28: `base_derived_cmp`, `base_setproperty`, `base_methods_compare`, `base_methods_chain`, and
`base_method_unmatched`, which the fourth replaced.

## Alternatives

- **The true bridge,** with `quietAt` as its premise. It may need both runs, fails for most statements after a
  definition, and leaves two different stores.
- **Run bodies as resolved trees in `reval`,** as our first version had it. It needs a second runner.

## Decisions

1. **State `lower-refines` over the run with bodies,** because the binary makes that run.
2. **No bridge goes into `main`,** because after step 3 it has no use.
3. **The run without bodies stays as a special case, for regression.** `length(s)` and `1 + 2` after the same
   definitions become tests. The first must differ, the second must not.
4. **The fuel lemma comes first,** because #346 needs it in any case.
5. **No further ADR.** SPEC.md says that a program means what its IR does, and ADR 0011 what the tree evaluators are
   for. We withdraw the proposed ADR and presubmit warning. #975 lists what is left out.
6. **A claim about a program names the binary's start and fuel**, and fixes the replies for its effects.
7. **Where a method that the prelude lacks could win for this call, Verne refuses,** because a wrong answer without an
   error is worse. Partial coverage elsewhere is no reason to refuse. The check concerns only functions for which
   the prelude lacks methods.

The bridge proofs and original fuel lemma were checked at `b08fa24ea`, outside the build.

[v1]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/frontier/rfcs/04-reference-semantics-and-coverage.md
[v11]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/frontier/rfcs/11-proofs-about-programs.md
[call]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/eval/specs/EvalIr.antt#L1217-L1221
[builtin]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L1077-L1084
[base]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/lower/specs/BaseSource.antt#L178
[process]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/specs/BaseSource.antt#L261-L268
[session]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/cli/src/session.rt#L772-L781
[in]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/src/run.rt#L1818-L1837
[spec]: https://github.com/crutcher/verne/blob/e287c9f27/docs/SPEC.md?plain=1#L180-L187
[adr]: https://github.com/crutcher/verne/blob/e287c9f27/adr/0011-plain-tree-evaluators/README.md
[runner]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L2246-L2274
[apply]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L495-L516
[supp]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/proofs/Refine.antt#L5366-L5476
[refine]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/proofs/Refine.antt#L6060-L6078
[roots]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L2652-L2662
[calls]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/specs/Reval.antt#L248-L254
[at]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/specs/Reval.antt#L155-L163
[bind]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/specs/Reval.antt#L686-L695
[from]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/specs/Run.antt#L496-L500
[limits]: https://github.com/crutcher/verne/blob/bd9bfd6d2/crates/verne/eval/lemmas/Limits.antt#L461-L475
[port]: https://github.com/crutcher/verne/issues/2813#issuecomment-8174822890
[guard]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L1024-L1046
[cases]: https://github.com/crutcher/verne/issues/3065#issuecomment-8157451029
[claims]: https://github.com/crutcher/verne/blob/e287c9f27/docs/design/proofs-about-programs.md
[frame]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/dispatch/lemmas/Frame.antt
[logic]: https://github.com/crutcher/verne/blob/55d06de68/docs/frontier/reviews/11/Logic.antt
[relation]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Interaction.antt#L37-L53
[queue]: https://github.com/crutcher/verne/issues/3696
