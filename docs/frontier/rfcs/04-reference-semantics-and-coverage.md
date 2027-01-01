# RFC 04: One call semantics, so that the lowering theorem is about real runs

> **Adopted by the maintainer on 2026-12-27,** with one condition on the refusals of a partial `Base`: they may stop
> only the calls for which `Base` is truly partial. Second version, against `main` at `e287c9f27`;
> what it says of worlds, of failed writes and of `Supp` is as of `4d69d33fc`. It replaces [the first][v1] and takes in
> [RFC 11][v11] and the question of a partial `Base` (#3031). Tracking issues: #975, #946.

*The reference is Julia 1.14.0-rc2. The counts below come from rc1; the example gives the same on both. **Proved**:
accepted by AnTT, the proof checker, without holes. **Ran**: computed or compared.*

## What this decides

Verne lowers a statement to intermediate code and runs that. A second evaluator, `reval`, runs the same statement as a
tree, before lowering. The theorem [`lower-refines`][refine] ties the two together. If `reval` ends in a value, a
`return` or an exception, the lowered code ends in the same, and in the same process (the globals, definitions, types
and output), with any fuel that is large enough. Three premises bound the size of the code.

When this was written, the [run in the theorem][roots] had **no method bodies**: a call could reach only what Verne has built in. The binary
runs programs with bodies. This RFC and #975 described a bridge between the two kinds of run, and it's false. A true one
exists and isn't worth merging. So the theorem should be about the run **with** bodies ([decisions](#decisions)). Since #2813 it is.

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

**It starts at the first statement.** The binary starts every program from [a process][process] that has run the
*prelude*, the part of `Base` that Verne keeps as Julia source. So [the binary][session] always runs [with
bodies][in]. There were [24 of them][base] when we wrote the proof, and there are more today. Even as a first
statement, `reverse((1, 2))` gave `(2, 1)` with bodies and was refused without them (proved). [SPEC.md][spec] says
that `lower-refines` covers a program's "statements before its first definition". Even those need a theorem about the
bodies already there.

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
of the statements agree. How many are of a form that the theorem covers (its premise `Supp`) isn't counted.

**Agreeing isn't being equal.** Without the extension, `length(s)` gives the same `MethodError` in both runs, but the
one with bodies has added a type to the store (proved). A theorem about a program would have to carry that along.

## The theorem over the run with bodies

ADR 0011 [lets `reval` call the shared method runner][adr]. [Today's `reval`][calls] still calls builtins and
constructs types without running method bodies. [A trial for #2813][port], built beside it, proves the theorem for
whole files, and for some method bodies from their source. Both sides share dispatch, frames and some steps of a
definition. It can move to `main` now that #3379, the rework of the evaluator, is done. In the target a *binding* is
the host's code that takes output and answers foreign calls:

> For a covered statement, start with the same process, bodies, world, call depth and binding states.
> Use the same answers to requests. When `reval` finishes with a value, return or exception, the
> lowered code with enough fuel gives the corresponding outcome, process and binding states.

Today's theorem is the case "no bodies", so nothing is lost. To join statements into a program, the states and the
replies used so far are carried from one to the next. Three things need care:

1. **Fuel.** [A callee gets what its caller has left][runner]. Afterwards the caller goes on with the fuel it had,
   whatever the call spent (RFC 01). `reval` counts otherwise. What joins them is a lemma, proved in [#3551][limits]:
   a run with bodies that ended neither out of fuel nor at the depth of calls ends the same with more of either, if it
   gets the same replies. It isn't on `main` yet (#346).
2. **A callee that runs out of fuel** must give "out of fuel" in the tree too. [The run with bodies][roots] already
   does so. A foreign reply can still supply that exception (#3647).
3. **The world.** [Dispatch reads it from the frame][apply]. `reval` has [`RState.at`][at] and can advance it [at a
   global store][bind]. Since #3538 a top-level assignment [declares its new global][declare], and steps to a new world
   with it, where rc2 does (RFC 07). Both sides have to step at the same places. Two different runs may number their
   worlds differently, as long as the order is the same ([ADR 0010, case 0008][order]). The law for this is proved
   (#3540), [also for `reval`][renamed]: a covered statement ends alike when the versions in its process are
   renumbered in the same order and the binding sees only that order. For the numbers of objects it is still to
   come (#3669).

**What sharing doesn't prove.** Running a body as the same lowered code on both sides leaves the lowering of that body
open until step 4. A mistake in a shared step, such as answering before asking the program's own method (#3065), is
invisible to the comparison.

## The way there

| Step | Done when |
|---|---|
| **1. The fuel lemma,** #3551 | it checks in the build |
| **2. `reval` calls the shared runner,** #2813 | done: the example gives `3` in `reval`, and every call goes that way, with method bodies or without |
| **3. `lower-refines` with bodies,** also #2813 | done: `lower-hears-in` holds for any bodies, `CalledMethod.antt` meets its premises with `f(a, b) = a + b` (not the `length(s)` that this step named), and SPEC.md says what it covers |
| **4. The same for a method's body,** from any frame | a body's lowered code does what its resolved tree does |
| **5. The forms left out,** #975 | no clause of `Supp` is `⊥` |
| **6. A whole program** | it starts from the binary's process, fuel and bindings and follows its loading and replies |

[`Supp`][supp] says which statements the theorem covers; `⊥` stands for "not covered". Fifteen forms are `⊥` in it,
most of them definitions. So are five kinds of call, a `try` with an `else` or a `finally`, a vector with an
assignment inside, and a `using` or `import` inside another statement. A `try` with only a `catch` is covered since
#3710, if its body's own code declares nothing and it ends or throws. A method that it calls may make a new binding
(#2813): then both evaluators refuse the catch (R1565, #3140). On an older `main`, covering `abstract type` took 160
lines, because `reval` ran `eval_ir`'s own step. The others should share it too.

## Proofs about programs (was RFC 11)

`main` has [a first claim][claims], about `n < n + 1` from its bytes, and the proof that [later definitions don't
change dispatch in an earlier world][frame].

- **What a claim names:** [`run_program_from`][from], the process that the binary starts from, and the binary's fuel.
  This run collects its output, and every write succeeds. A claim about the binary itself must also cover included
  files and writes that fail (#3686). `reval` is where the proof is done. It takes the replies to its writes and to its
  requests from lists given beforehand, so a failed write throws from it, too (#3844). For the statements that
  `lower-refines` covers, it [agrees with the machine][agree] under every lawful binding. The trees are to keep
  every law of the binding that the other evaluators keep, also under a live binding (#3852).
- **How:** rules in AnTT over `reval`, one for each form, with a visible bound on fuel. Two are proved on a
  [toy][logic].
- **When:** loop rules can start now. Step 3 reaches statements with bodies, step 4 a function's source.
- **A semantics that others can read** starts with one page on `<:` without `where`, for Julia 1.14. We write it.

## A partial `Base` (#3031)

Verne has some of `Base`'s methods. Before the checks below, for 48 of the 156
functions and types that the prelude or host code answered, we found a program with a wrong answer and no error. Among
108,863 calls in 3,191 existing programs we found none (ran), but most of these were chosen because Verne passes them.

It takes two checks, because a *builtin*, code of Verne's own that stands for a function of `Base`, can answer without
dispatch. Both are on `main`:

1. **[Before the method that dispatch chose is entered][apply],** or a `MethodError` thrown: could a method that the
   prelude lacks win, or make the call ambiguous? Then Verne refuses (R1584, #3339). This holds for a method of the
   program's own too, so even that one doesn't always run.
2. **[Before a builtin answers][builtin]** for a value of the program's own type, or of one that `Base`'s source declares:
   does a method apply? [Further guards][guard] refuse where the builtin's answer could be wrong. All 18 programs that we
   knew [were refused at `30fa7226b`][cases], and #3065 still asks for a conformance program that keeps it so.

**The condition is per call.** The first check looks at the types of the call at hand and the method chosen. A call goes
on if that method surely is more specific than every missing one, or takes only the program's own concrete types. If in
doubt it refuses. It can confuse a program's type with a namesake in `Base`, such as a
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
6. **A claim about a program names the binary's start and fuel,** and the replies that its writes and foreign calls
   get. Otherwise it says nothing about `verne`.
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
[supp]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/lower/proofs/Refine.antt#L6245-L6401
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
[declare]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/lower/specs/Reval.antt#L743-L768
[order]: https://github.com/crutcher/verne/blob/4d69d33fc/adr/0010-foreign-call-environment/0008-world-age-renaming.md
[renamed]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/lower/proofs/TreesRenaming.antt#L146-L172
[agree]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/lower/proofs/TreesAgree.antt#L105-L126
