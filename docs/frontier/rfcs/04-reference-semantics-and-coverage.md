# RFC 04: One call semantics, so that the lowering theorem is about real runs

> **Adopted by the maintainer on 2026-12-27,** with one condition on the refusals of a partial `Base`: they may stop
> only the calls for which `Base` is truly partial. Second version, against `main` at `b08fa24ea`; the section on a
> partial `Base` is brought up to `main` of 2026-12-29. It replaces [the first][v1] and takes in
> [RFC 11][v11] and the question of a partial `Base` (#3031). Tracking issues: #975, #946.

*Julia means 1.14.0-rc1; the example gives the same on rc2. **Proved**: accepted by AnTT, without holes. **Ran**:
computed or compared, not proved. **Expected**: not tried.*

## What this decides

`lower-refines` proves that a lowered statement does what `reval`, the evaluator of the resolved tree, does. It is
about runs **without method bodies**, and the `verne` binary makes no such run. The bridge that this RFC and #975
described is false. The true one isn't worth merging. So the theorem should be stated over the run **with** bodies,
which #2813 makes possible ([decisions](#decisions)).

## The old bridge is false

It said: a statement that defines nothing runs the same with the program's bodies as without, unless the run without
them is refused.

```julia
struct S end
Base.length(::S) = 3
s = S()
length(s)
```

The last line defines nothing. With bodies Verne gives `3`, as Julia does. Without them it throws a `MethodError`,
which isn't a refusal (proved from the specs).

**Why:** without bodies, a call of `length` goes [straight to the builtin][call]. With bodies, [dispatch looks for a
method first][builtin].

**It starts at the first statement.** Every program starts from a process that already holds [24 bodies of `Base`'s
source][base] (proved), and [a program that has bodies keeps them][next]. So the binary runs every statement by
[`eval_ir_in`][in]. Even as a first statement, `reverse((1, 2))` gives `(2, 1)` with bodies and is refused without
them (proved). [SPEC.md][spec] says that `lower-refines` covers a program's "statements before its first definition".
In the binary it covers none, until something joins the two runs.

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

ADR 0011 [lets `reval` call the shared method runner][adr], and #2813 is that work. Then both sides make the same
call, with the same dispatch, body and store. The theorem reads:

> For every covered statement, in any process and with whatever bodies it holds: if `reval`, given these bodies, ends
> in a value, a `return` or an exception, then with enough fuel the lowered code ends in the same, and in the same
> process.

Today's theorem is the case "no bodies", so nothing is lost. Since the processes are equal, statements join into a
program directly.

To settle (the answers are expected, except the lemma):

1. **Fuel.** [A callee gets what its caller has left][runner], and `reval` counts otherwise. What joins them is a
   lemma: a run with bodies that has ended ends the same with more fuel. It is **proved** over today's `main`, in 119
   lines, and is the open half of #346.
2. **A callee that runs out of fuel** throws `exhausted` inside the run. In `reval` that must be "out of fuel", or the
   theorem would claim an error that Julia doesn't have.
3. **The world.** [Dispatch reads it from the frame][apply], and `reval`'s state has none. A statement that defines
   nothing runs in one world, so it can be given at entry.

**What it won't say.** Both sides run a method's body as the same lowered code, so how that *body* was lowered stays
open until step 4. And a mistake that both sides share isn't seen, such as host code that answers before the program's
own method is asked (#3065).

## The way there

| Step | Done when |
|---|---|
| **1. The fuel lemma,** in `eval/lemmas`: ours, a pull request of its own | it checks in the build |
| **2. `reval` calls the shared runner,** #2813 | the example gives `3` in `reval` |
| **3. `lower-refines` with bodies,** also #2813 | it applies to the example, and SPEC.md says what it covers |
| **4. The same for a method's body,** from any frame | a body's lowered code does what its resolved tree does |
| **5. The forms left out,** #975 | no clause of `Supp` is `⊥` |
| **6. A whole program** | it starts from the binary's process, with its fuel |

In [`Supp`][supp] twelve forms are `⊥`, and `try` and five kinds of call. On 23 December it was five forms, since each
feature lands in `eval_ir` first. On an older `main`, covering `abstract type` took 160 lines, because `reval` ran
`eval_ir`'s own step. The others should share it too.

## Proofs about programs (was RFC 11)

`main` has [a first claim][claims], about `n < n + 1` from its bytes, and the proof that [later definitions don't
change dispatch in an earlier world][frame].

- **What a claim names:** `run_program_from`, the process that the binary starts from, and the binary's fuel. `reval`
  is where the proof is done, not what the claim says.
- **How:** rules in AnTT over `reval`, one for each form, with a visible bound on fuel. Two are proved on a
  [toy][logic].
- **When:** rules for loops can start now. They reach the binary with step 3, and a function's source with step 4.
- **A semantics that others can read** starts with one page on `<:` without `where`, for Julia 1.14. We write it.

## A partial `Base` (#3031)

Verne has some of `Base`'s methods, not all, so dispatch can choose one that Julia wouldn't. For 48 of the 156
functions and types that the prelude or host code answers, we found a program with a wrong answer and no error. Among
108,863 calls in 3,191 existing programs we found none (ran), but most of these were chosen because Verne passes them.

It takes two checks in the shared step. One isn't enough, because host code never reaches dispatch. **Both are on
`main`:**

1. **Before a method of the prelude is entered,** or a `MethodError` thrown: could a method that the prelude lacks
   win, or make the call ambiguous? Then refuse (R1584, #3339).
2. **Before host code answers:** does a method of the program apply? Then don't answer for it (#3065). All 18 programs
   that we knew are refused; what is left is a conformance program that keeps it so.

**The condition holds by the test itself:** it looks at the types of the call at hand, and not at the function alone.
A call goes on if the chosen method surely is under every missing one, or takes only the program's own concrete types,
which `Base`'s source can't name. The check goes by names today, so a type of the program's own that is called as one of
`Base`'s, such as a `NamedTuple` inside a module, is refused although it would be safe. The programs that came with
`Base`'s methods on user types and its generic comparisons (#2944, #2998, #2976, #2990) all run with the same output,
on `main` of 2026-12-28: `base_derived_cmp`, `base_setproperty`, `base_methods_compare`, `base_methods_chain`, and
`base_method_unmatched`, which the fourth replaced.

## Alternatives

- **The true bridge,** with `quietAt` as its premise. It may need both runs, fails for most statements after a
  definition, and leaves two different stores.
- **Run bodies as resolved trees in `reval`,** as our first version had it. It needs a second runner.

## Decisions

1. **`lower-refines` is stated over the run with bodies,** because the binary makes that run. We'd change it if step 2
   showed that the two fuels can't be joined.
2. **No bridge goes into `main`,** because after step 3 it has no use. We'd reconsider if #2813 were dropped.
3. **The run without bodies stays as a special case, for regression.** `length(s)` and `1 + 2` after the same
   definitions become tests: the first must differ, the second must not. Once nothing uses the case, it can go.
4. **The fuel lemma comes first,** because #346 needs it in any case.
5. **No further ADR.** SPEC.md says that a program means what its IR does, and ADR 0011 what the tree evaluators are
   for. We withdraw the ADR and the presubmit warning on our branch `rfc/04`; #975 lists what is left out.
6. **A claim about a program names the binary's start and fuel.** Otherwise it says nothing about `verne`.
7. **Where a method that the prelude lacks could win for this call, Verne refuses,** because a wrong answer without an
   error is worse. It never refuses because a function is partial somewhere else. The check goes when the prelude has
   all methods of that function.

The proofs check against `main` at `b08fa24ea`, outside the build. The fuel lemma comes with step 1, the rest stays in
our research.

[v1]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/frontier/rfcs/04-reference-semantics-and-coverage.md
[v11]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/frontier/rfcs/11-proofs-about-programs.md
[call]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/eval/specs/EvalIr.antt#L1217-L1221
[builtin]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/eval/specs/EvalIr.antt#L646
[base]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/lower/specs/BaseSource.antt#L178
[next]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/lower/specs/Run.antt#L138
[in]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/eval/specs/EvalIr.antt#L1336
[spec]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/SPEC.md?plain=1#L181
[adr]: https://github.com/crutcher/verne/blob/b08fa24ea/adr/0011-plain-tree-evaluators/README.md
[runner]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/eval/specs/EvalIr.antt#L1299
[apply]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/eval/specs/EvalIr.antt#L417
[supp]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/lower/proofs/Refine.antt#L5310
[claims]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/design/proofs-about-programs.md
[frame]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/dispatch/lemmas/Frame.antt
[logic]: https://github.com/crutcher/verne/blob/55d06de68/docs/frontier/reviews/11/Logic.antt
