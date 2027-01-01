# RFC 01: A limit ends the run, and no program sees it

> **Second version. The maintainer said yes on 2026-12-30,** with three changes that are in the text now: the evaluators
> that run syntax trees are under the same law, a failed allocation is no limit, and the check on replies stays whatever
> is known of a binding (decision 3). A later answer of that day settles decision 5: #664 is fuel through calls, not the
> host's budget. Written against `main` at `e287c9f27`, with memory as of `4d69d33fc`, passes and the binary's session
> as of `d80328e311`, and the law for whole runs and the trees as of `4e9264474`. It replaces [the first][v1]. How
> limits are set is in RFC 12 (#3534). Tracking issue: #1454.

*Julia means 1.14.0-rc2. **Proved**: accepted by AnTT without holes. **Ran**: seen on some programs. **Read**: from
the source. AnTT is the proof checker; IR is the intermediate code that Verne lowers a program to.*

## What this decides

A run of Verne can stop for two reasons that Julia doesn't have:

- **It reaches a limit,** a number that the host, the program that starts Verne, could raise. One is the depth of
  calls. The other is *fuel*, the number of IR statements that may run. Each top-level statement starts with fresh
  fuel. A call starts with what its caller has left, and afterwards the caller goes on with that same number. What the
  call spent isn't taken from it, so fuel bounds each call by itself and not the whole run.
- **Verne refuses,** because it doesn't support something. A missing feature isn't a limit: there is no number to
  raise.

**Running out of memory is neither.** A program asks for memory, and the answer may be no. A Julia program can see that
answer and go on ([below](#memory-that-runs-out-is-an-answer)).

This RFC gives [six decisions](#decisions) about limits and refusals.

## The rule

1. A limit or refusal ends the run. No `catch` or `finally` handles it, even in a caller.
2. With a larger limit, a run that had ended in another way ends in the same way, with the same output.
3. A run that did end at the limit had printed a beginning of what the longer run prints.

The rule holds for every evaluator, those that run syntax trees included.

Points 2 and 3 compare runs of the same code from the same state that get the same replies from outside, to writes as
well as to foreign calls and allocations. The host's code that gives these replies is the *binding*. If one write
succeeds and the same write fails in the other run, the program may take different paths.

`try` is what could have broken this. Were a limit catchable, a program could answer 1 with little room and 2 with more.

**Point 1 is on `main`.** Two evaluators run the IR: the recursion, which keeps waiting calls on the native stack, and
the machine, which keeps them as data. Both use [`catches_kind`][catch], and so does [`reval`][handled], the one that
runs lowering's syntax trees. The other one for trees, `eval`, runs no `try`. The test excludes `Unsupported`
(including [coded and foreign refusals][kinds]), fuel exhaustion and call-depth overflow. A failed write in the binary
raises a catchable `IOError` at the write (#3370). The [report][report] then names the place that refused by a code,
or the foreign function, or says just "not supported by verne yet".

## What is proved

| Claim | Status | What it doesn't say |
|---|---|---|
| Points 2 and 3 with `try` and method bodies, on both IR evaluators, raising fuel, call depth or both | proved on `main` for the same replies in both runs, also when a write fails: [`eval.machine-limits`][machinelimits] and [`eval.limits`][limits] | anything about source text, or about two runs that the system answers differently |
| If the machine's run of a covered statement ends, under any binding, then the evaluators that run syntax trees end the same way under that binding, from the same state of it. The output is the same, and they leave the binding in the same state | proved on `main`, for [`reval`][trees] (`lower.trees-agree`) and for [`eval`][evalagrees] (`lower.eval-agrees`) | anything about a tree that runs out of its own fuel, which counts nesting (the next row has that), or about what lowering's theorem leaves out. Calls into method bodies are covered for `reval` (`trees-agree-in`, #2813), where no call ran out of fuel, and not for `eval` (RFC 04) |
| Points 2 and 3 on the trees, for their own fuel: with more of it, a run goes on from what the cut run told and asked, under any binding. A run that didn't run out stays the same | proved on `main`, for `reval` ([`reval-cut`][revalcut] and `reval-mono`, `lower.trees-cut`) and for `eval` ([`eval-cut`][evalcut] and `eval-mono`, `lower.eval-cut`) | which requests the longer run adds, only that some exchanges lead from the one state of the binding to the other |
| A settled parse stays the same at greater depth | proved [on `main`][parse] | |
| A host's budget, counted in turns of the machine (a turn runs one IR statement or serves one request): the cut run printed a beginning of the full run's output | proved, for one run and for a whole file, on [`napes/664/budget`][budget]. It has to be moved to today's `main` | that the cut falls on exactly turn `N`; anything about time or memory |
| A host that stops before a move stops in a state the run visits | proved on [#2247's machine][host] | needs a port to today's turns and requests |

The [entry points that the binary uses][told] describe a run by the replies it got ([`Relayed`][relay]). They say that
some replies explain the run. To compare two such runs, both have to get the same replies.

**Output** here is what the program tried to write, without the final error report. What arrived is another matter. A
[law for the bytes that stdout accepted][accepted] is proved on `main` too (`eval.accepted-prefix`), if the host's log
[keeps exactly those bytes][records]. When a write fails, the binary [counts none of its bytes][writes], because it doesn't know how many
got out. That [each step of the binary's session][step] follows the replies is proved on `main` (#3686) under two
conditions. One is that a request is made while no event is waiting to be told. The other, that a run leaves the
binding's file as it was, is still read from the code (#3941).

### Two things that don't follow

- **Nothing yet covers the way from source text to output.** The parser has its law and the run has its law. Lowering
  lies between them with a limit of its own, [how deep a type may nest][curly], and has no such law.
- **The ending doesn't say why.** A [foreign reply][reply] may still throw any exception. [`taken`][taken] passes it
  through. So a binding can report exhaustion with fuel left (#3647), or overflow at every depth (#3551,
  `reply-overflow`). Decision 3 closes this. A reply that refuses is no problem: the run then ends with a refusal that
  names the foreign function.

### Memory that runs out is an answer

A new object is a request to the binding, and "out of memory" is one of the possible replies ([ADR 0010, case
0004][alloc]). In Julia this is an `OutOfMemoryError`. A program may catch it, and some allocate just to see whether it
works. On rc2 the failure of `zeros(UInt8, 2^50)` in a `try` is caught, and the program goes on (ran). So a failed
allocation is a reply like a failed write, and no limit in the sense of the rule.

- **A program that never catches it** ends with Julia's uncaught error, `OutOfMemoryError()`, and not with a limit
  of Verne's.
- **`main` doesn't do this yet.** Only a new mutable object [asks the binding][ask] (#2881). If the reply is "out of
  memory", [the run ends][grant] with the refusal R4832, because Verne has no `OutOfMemoryError` yet. #3601 makes it
  throw. If the memory of Verne's own process runs out, the process dies without a message (#1737).

**What stays open.** Most programs never probe, and still they behave differently with less memory: they end in an error
where they would have given an answer. Point 2 doesn't exclude that, since the two runs got different replies. It
matters for transformations too. One that drops an allocation also drops its possible failure, so the new program may
go on where the old one threw. That every allocation is granted ([`alloc_succeeds`][succeeds]) isn't enough as a
condition: the dropped request is still missing from the exchanges, and later objects get other numbers. `main` now says
what a pass owes ([`Passes`][passes], #3908): if the input's run ends, and not at a limit or by a refusal, the output
ends the same way, with the same exchanges except for dropped allocations that had been granted. What it owes where one
of these is denied has to be said when a denied allocation throws (#3601).

## Where Julia stands

Julia has no limit on calls, only its stack, and it leaves a stack that really runs out outside what it promises about
exceptions. The documentation of `:nothrow` says that "environment-dependent errors like `StackOverflowError`" are
["not modeled by this effect"][nothrow]. So the compiler may remove a `try` around such a call, and does (ran; #1655).
Whether a program catches its own overflow then depends on what was compiled.

On 29 December both Verne evaluators were tried at a depth of 200,000 calls:

| Program | Julia | Verne |
|---|---|---|
| prints, then `throw(1)` in `try … catch … finally` | caught, `finally` runs, the program goes on | the same |
| prints, then calls itself without end in the same `try` | warns that the "program state may be corrupted", then goes on as above | prints what came before, then ends with `StackOverflowError`. Neither `catch` nor `finally` runs |
| 150,000 calls deep, in a `try` | the answer | the answer |
| 250,000 calls deep, in a `try` | the answer | ends with `StackOverflowError`, uncaught |
| `throw(StackOverflowError())` in a `try` | caught | not supported yet |

The last program isn't about a limit. It throws an ordinary object, whose type happens to be `StackOverflowError`.

## Decisions

1. **A limit ends the run, and no handler sees it,** in every evaluator. Otherwise a finished answer could depend on
   the limit.
2. **A limit of Verne's is no Julia exception,** although the depth limit ends with Julia's text (#1255).
   A `StackOverflowError()` thrown by the program itself must be catchable once Verne has that type.
3. **Only Verne may say that a limit was reached. The check for this is always there.** At [the reply
   boundary][taken], `catches_kind` turns a foreign throw that no handler may see into a refusal that names the foreign
   function. With some bindings such throws really happen, so the code has to handle them. The check isn't built yet.
   - **What may be known of a binding is a regime, and no law that every binding must keep.** A *regime* is a condition
     on a binding's replies. The one for this check says that a foreign call throws only what a program can catch: no
     limit (#3647's law), and no refusal either, since the check stops both. Under it the check provably never
     refuses, so a proof across a foreign call may leave that outcome out. Regimes are one family, planned in
     [#3687][regimes].
   - **For a real binding outside Verne, a regime may be trusted instead of proved.** Whoever embeds Verne states it, as
     part of the environment they build, for instance for Verne in WebAssembly. A Julia program can neither state nor
     read one. If a trusted regime is wrong, the check makes a visible refusal of it, and no wrong run.
   - **Only a proved regime may remove the check,** as a bounds check goes once it is proved to hold. A trusted one
     never does.
4. **A new limit comes with its law.** Whoever adds one shows points 1 to 3 for it. The next is the memory of
   waiting calls, beside their depth (#2214, RFC 12). What a program allocates is no candidate, because a failed
   allocation is a reply that the program may catch. A limit that can't have the law, such as wall-clock time, belongs
   to the host and not to the meaning of a program.
5. **Fuel goes through calls, in every evaluator's specification** (#664). A caller is to go on with the fuel that the
   call left, and not with what it had before the call. Then fuel bounds a statement together with all its calls. It
   isn't built, and the law for fuel has to be proved again for it.
   - **A host may also count the machine's turns.** That is a tool of the host and doesn't settle #664, since only the
     machine takes turns. The proposed `verne --budget N FILE` counts through calls, statements and included files. It
     leaves fuel and the step of the machine as they are. The trial exits with status 3 at the cut, so that a script can
     tell it from an error of Julia's.
6. **Only the host may interrupt a run, and only between turns.** A program can neither read nor set
   a limit, as [`semantics`][sem] already has it. Serving a pending request takes one turn.

## The way into `main`

| Step | What it is | When |
|---|---|---|
| **1. The law for whole runs** | #3551: proofs only | on `main` |
| **2. The check on replies** (decision 3) | one case where a reply is taken, in the specification and in the code, so that a reply can't pass for a limit; then #3647's regime, under which the case is dead | next |
| **3. Fuel through calls** | every evaluator's specification hands on the fuel that a call left, with the law of step 1 for it | #664 |
| **The host's budget** | the branch, moved to today's session, in which a write can fail. It counts turns across calls and included files | on its own; it can also be folded into step 3 |
| **4. `docs/SPEC.md`** | [line 282][spec] still counts the depth limit among Julia's errors | open |
| **5. From source to output** | a law for lowering's type depth, then all of them in one statement | after 1; how much work it is, isn't known |
| **6. The trees under every binding** | both tree evaluators take any binding, also a live one, and keep all its laws, with none left out for them | on `main`, also with the bindings of the binary's session. #3852 is open for two clean-ups in the binding with recorded replies: a function that nobody calls, and its count of objects (with #4384) |
| **7. `OutOfMemoryError`** | a refused allocation throws it, in place of R4832 | #3601 |

Two gaps are left. The evaluator's usual entry points take the depth of calls from the binary's profile, and lowering
the depth of types, whatever the host chose (#1727, RFC 12). And the memory of waiting calls has no limit (#2214).

## What became of the first version

- **A separate outcome, `aborted`:** not needed. The kinds stay in `Exception`, and one test keeps them from every
  handler. That is smaller, and the law is proved for it.
- **Subtyping may give up:** built. Dispatch [says so][gave], and the run ends as "not supported".
- **Exceptions are values:** built. A program's own object travels as [`thrown_value`][value].

[v1]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/frontier/rfcs/01-honest-outcomes.md
[alloc]: https://github.com/crutcher/verne/blob/4d69d33fc/adr/0010-foreign-call-environment/0004-allocation.md
[ask]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/EvalIr.antt#L1882-L1885
[grant]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/EvalIr.antt#L1376-L1385
[succeeds]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/Foreign.antt#L305-L311
[passes]: https://github.com/crutcher/verne/blob/d80328e311/crates/verne/eval/specs/PassRelation.antt#L408-L412
[step]: https://github.com/crutcher/verne/blob/d80328e311/crates/verne/cli/src/session.rt#L915-L933
[handled]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/lower/specs/Reval.antt#L639-L646
[trees]: https://github.com/crutcher/verne/blob/4e9264474/crates/verne/lower/proofs/TreesAgree.antt#L102-L107
[evalagrees]: https://github.com/crutcher/verne/blob/4e9264474/crates/verne/lower/proofs/EvalAgrees.antt#L80-L86
[evalcut]: https://github.com/crutcher/verne/blob/4e9264474/crates/verne/lower/proofs/EvalFuel.antt#L402-L410
[revalcut]: https://github.com/crutcher/verne/blob/4e9264474/crates/verne/lower/proofs/RevalFuel.antt#L777-L786
[catch]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L189-L200
[kinds]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/base/specs/Lib.antt#L390-L396
[limits]: https://github.com/crutcher/verne/blob/4e9264474/crates/verne/eval/lemmas/Limits.antt#L463-L464
[machinelimits]: https://github.com/crutcher/verne/blob/4e9264474/crates/verne/eval/lemmas/Limits.antt#L358-L361
[accepted]: https://github.com/crutcher/verne/blob/4e9264474/crates/verne/eval/lemmas/Output.antt#L127-L129
[host]: https://github.com/crutcher/verne/blob/d05494d3a/crates/verne/eval/lemmas/Hosts.antt#L49
[told]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/eval_ir.rt#L4705-L4714
[records]: https://github.com/crutcher/verne/blob/4e9264474/crates/verne/eval/lemmas/Output.antt#L25-L40
[report]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/cli/src/lib.rt#L1356-L1427
[relay]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Binding.antt#L231-L242
[writes]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/cli/src/session.rt#L653-L725
[parse]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/syntax/lemmas/Depth.antt#L91
[budget]: https://github.com/crutcher/verne/blob/50b393bdf/crates/verne/eval/lemmas/Budget.antt#L19
[curly]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/specs/Desugar.antt#L515-L516
[reply]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Foreign.antt#L78-L83
[taken]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Foreign.antt#L548-L558
[regimes]: https://github.com/crutcher/verne/issues/3687#issuecomment-8235260027
[nothrow]: https://github.com/JuliaLang/julia/blob/v1.14.0-rc2/base/expr.jl#L717-L719
[sem]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/semantics/README.md?plain=1#L15
[spec]: https://github.com/crutcher/verne/blob/4e9264474/docs/SPEC.md?plain=1#L282-L283
[gave]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/dispatch/PROOFS.md?plain=1#L11
[value]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/base/specs/Lib.antt#L359
