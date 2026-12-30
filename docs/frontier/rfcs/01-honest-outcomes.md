# RFC 01: A limit ends the run, and no program sees it

> **Proposed, second version,** 2026-12-29, against `main` at `e287c9f27`. It replaces [the first][v1]. How limits are
> set is in RFC 12 (#3534). Tracking issue: #1454.

*Julia means 1.14.0-rc2. **Proved**: accepted by AnTT without holes. **Ran**: seen on some programs. **Read**: from the
source.*

## What this decides

Verne bounds call depth and gives each top-level statement fresh *fuel*. A callee gets the caller’s remainder.
On return the caller resumes with that balance. A refusal also ends the run, but there is no number
to raise when Verne lacks a feature. This RFC gives [six decisions](#decisions) about both kinds of stop.

## The rule

1. A limit or refusal ends the run. No `catch` or `finally` handles it, even in a caller.
2. With a larger limit, a run that had ended in another way ends in the same way, with the same output.
3. A run that did end at the limit had printed a beginning of what the longer run prints.

For points 2 and 3 fix the code, initial states and answers to requests. Compare writes against the same
reply stream. Two different lawful replies to the same write can send a program down different paths.

`try` is what could have broken this. Were a limit catchable, a program could answer 1 with little room and 2 with more.

**Point 1 is on `main`.** Both IR evaluators use [`catches_kind`][catch]. It excludes `Unsupported`
(including [coded and foreign refusals][kinds]), fuel exhaustion and call-depth overflow. A failed write
in the binary raises a catchable `IOError` at the write (#3370). The [report][report] can give
a site code, a foreign entry name or just “not supported by verne yet”. No Julia caller can catch the refusal.

## What is proved

| Claim | Status | What it doesn't say |
|---|---|---|
| Points 2 and 3 with `try` and method bodies, on both IR evaluators, raising fuel, call depth or both | proved on [#3551][limits] for a fixed model of the exchanges, including failed writes | the tree evaluators, source text or two independent runs against the OS |
| A settled parse stays the same at greater depth | proved [on `main`][parse] | |
| A host's budget, counted in turns of the machine: the cut run printed a beginning of the full run's output | proved, for one run and for a whole file, on [`napes/664/budget`][budget]. It has to be moved to today's `main` | that the cut falls on exactly turn `N`; anything about time or memory |
| A host that stops before a move stops in a state the run visits | proved on [#2247's machine][host] | needs a port to today's turns and requests |

`main` has [the fuel lemma without method bodies][mono]. #3551 was checked against `b0ff74eaa`.
It needs a port after #3379. The [told roots][told] now specify a run by the binding's replies
([`Relayed`][relay]). Each run has some replies. To compare two runs we must fix the same ones.

**Output** excludes the final error report. The event trace records attempted writes. A separate
[law for stdout][accepted] assumes [`Records`][records]. Foreign requests leave the log alone,
and events append the stdout bytes the binding reports accepting. On failure the binary
[records none for that write][writes] because the count is unknown. The heeded session is checked by inspection (#3686).

### Two things that don't follow

- **Nothing yet covers the way from source text to output.** The parser has its law and the run has its law. Lowering
  lies between them with a limit of its own, [how deep a type may nest][curly], and has no such law.
- **The ending doesn't say why.** A [foreign reply][reply] may still throw any exception.
  [`taken`][taken] passes it through. A binding can report exhaustion with fuel left (#3647),
  or overflow at every depth (#3551, `reply-overflow`). A refusal reply instead names the entry.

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

1. **A limit ends the run, and no handler sees it.** Otherwise a finished answer could depend on the limit.
2. **A limit of Verne's is no Julia exception,** although the depth limit ends with Julia's text (#1255).
   A `StackOverflowError()` thrown by the program itself must be catchable once Verne has that type.
3. **Only Verne may say that a limit was reached.** At [the reply boundary][taken], use `catches_kind`
   to turn a foreign throw that no handler may see into a refusal naming the entry. This check is proposed.
   #3647's law on bindings would instead make the caller establish a premise.
4. **A new limit comes with its law.** Whoever adds one shows points 1 to 3 for it. The next candidate is the memory of
   waiting calls (#2214). A limit that can't have the law, such as wall-clock time, belongs to the host and not to the
   meaning of a program.
5. **One budget for a whole run is the host's, counted in machine turns** (#664). The proposed
   `verne --budget N FILE` counts through calls, statements and included files. It leaves per-statement
   fuel and `s_step` alone. The tree evaluators keep their fuel. The trial exits with status 3 at the cut.
6. **Only the host may interrupt a run, and only between turns.** A program can neither read nor set
   a limit, as [`semantics`][sem] already has it. Serving a pending request takes one turn.

## The way into `main`

| Step | What it is | When |
|---|---|---|
| **1. The law for whole runs** | #3551: proofs only | after #3379 |
| **2. The check on replies** (decision 3) | check foreign throws in the specification and in the code so that a reply cannot fake a depth failure | after step 1; it touches files of #3379 |
| **3. The budget** | port the branch to the heeded session | independently. Count turns across loads and calls, preserving the binding states and replies |
| **4. `docs/SPEC.md`** | [line 287][spec] still counts the depth limit among Julia's errors | with step 1 |
| **5. From source to output** | a law for lowering's type depth, then all of them in one statement | after 1; how much work it is, isn't known |

RFC 12 tracks two gaps. The usual entries still take call and type depth from `cli` (#1727).
Waiting calls have no separate memory budget (#2214).

## What became of the first version

- **A separate outcome, `aborted`:** not needed. The kinds stay in `Exception`, and one test keeps them from every
  handler. That is smaller, and the law is proved for it.
- **Subtyping may give up:** built. Dispatch [says so][gave], and the run ends as "not supported".
- **Exceptions are values:** built. A program's own object travels as [`thrown_value`][value].

[v1]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/frontier/rfcs/01-honest-outcomes.md
[catch]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L189-L200
[kinds]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/base/specs/Lib.antt#L390-L396
[limits]: https://github.com/crutcher/verne/blob/bd9bfd6d2/crates/verne/eval/lemmas/Limits.antt#L461-L475
[accepted]: https://github.com/crutcher/verne/blob/bd9bfd6d2/crates/verne/eval/lemmas/Output.antt#L109-L113
[host]: https://github.com/crutcher/verne/blob/d05494d3a/crates/verne/eval/lemmas/Hosts.antt#L49
[told]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/eval_ir.rt#L4705-L4714
[records]: https://github.com/crutcher/verne/blob/bd9bfd6d2/crates/verne/eval/lemmas/Output.antt#L21-L39
[report]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/cli/src/lib.rt#L1356-L1427
[relay]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Binding.antt#L231-L242
[writes]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/cli/src/session.rt#L653-L725
[parse]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/syntax/lemmas/Depth.antt#L91
[budget]: https://github.com/crutcher/verne/blob/50b393bdf/crates/verne/eval/lemmas/Budget.antt#L19
[mono]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/lemmas/Walk.antt#L155-L157
[curly]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/specs/Desugar.antt#L515-L516
[reply]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Foreign.antt#L78-L83
[taken]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Foreign.antt#L548-L558
[nothrow]: https://github.com/JuliaLang/julia/blob/v1.14.0-rc2/base/expr.jl#L717-L719
[sem]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/semantics/README.md?plain=1#L15
[spec]: https://github.com/crutcher/verne/blob/e287c9f27/docs/SPEC.md?plain=1#L287
[gave]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/dispatch/PROOFS.md?plain=1#L11
[value]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/base/specs/Lib.antt#L359
