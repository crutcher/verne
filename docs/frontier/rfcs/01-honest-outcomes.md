# RFC 01: A limit ends the run, and no program sees it

> **Proposed, second version,** 2026-12-27, against `main` at `930f6e047`. It replaces [the first][v1] and takes in what
> is still open of RFC 12 (#1248). Tracking issue: #1454.

*Julia means 1.14.0-rc2. **Proved**: accepted by AnTT without holes. **Ran**: seen on some programs. **Read**: from the
source.*

## What this decides

Verne always ends, so it has limits where Julia has none: a run's steps (*fuel*), the depth of its calls, and what
Verne doesn't support yet. This RFC says what a limit does to a run, what a larger limit may change, and who may set
one: [six decisions](#decisions).

## The rule

1. A run that reaches a limit ends there. No `catch` and no `finally` runs, in any caller.
2. With a larger limit, a run that had ended in another way ends in the same way, with the same output.
3. A run that did end at the limit had printed a beginning of what the longer run prints.

So a finished answer never depends on where a limit lies, and the output of a run that was cut off can be trusted as far
as it goes.

`try` is what could have broken this. Were a limit catchable, a program could answer 1 with little room and 2 with more.

**crutcher has built point 1.** `main` decides in one place, [`catch_in`][catch], what a handler may see, and #2240
settled the call depth. #2946 runs `try` on both evaluators and sends every exception through `catch_in`. #3008 and
#3009 give `catch e` its value, #2950 adds `finally`. These four are handed off, not merged.

## What is proved

| Claim | Status | What it doesn't say |
|---|---|---|
| The rule for a run with `try` and method bodies, on both evaluators, when fuel, call depth or both go up | proved over #2946: 63 declarations. Checked again for this text, also over `main` with #2946 merged in, and over #3026, the top of the `try` stack | anything about the source text or the tree evaluators; what changes when Verne supports more, since that is no number to raise |
| The same for the parser's depth | proved, [on `main`][parse] | |
| A host's budget, counted in turns of the machine: the cut run printed a beginning of the full run's output | proved, for one run and for a whole file, on [`napes/664/budget`][budget]. The lemma for one run also checks over `main` and #3026 | that the cut falls on exactly turn `N`; anything about time or memory |
| Whatever rule a host stops a run by, it stops in a state that the run goes through anyway | proved, #2247. It needs one new field to check over today's `main` | |

The first row is new. Until now `main` had it [only without method bodies][mono]. Its proof becomes a pull request of
its own when #2946 is in, with one line for the ledger, `eval.limits`.

**Read it closely.** Both runs start from the same intermediate code, the same state and the same model of the foreign
calls. "Output" is every event before the final error report. That report itself may be gone in the longer run, which
perhaps succeeds.

### Two things that don't follow

- **Nothing yet covers the way from source text to output.** The parser has its law and the run has its law. Lowering
  lies between them with a limit of its own, [how deep a type may nest][curly], and has no such law.
- **The ending doesn't say why.** A foreign call's reply may be [any exception][reply], so also the one that marks the
  depth limit. Then the run ends with that mark at every depth (proved, `reply-overflow`). No binding in Verne sends it
  today (read), but nothing forbids it.

## Where Julia stands

Julia has no limit on calls, only its stack, and it leaves a stack that really runs out outside what it promises about
exceptions. The documentation of `:nothrow` says that "environment-dependent errors like `StackOverflowError`" are
["not modeled by this effect"][nothrow]. So the compiler may remove a `try` around such a call, and does (ran; #1655).
Whether a program catches its own overflow then depends on what was compiled.

Verne was run at #3026 (c6669f4d8), which runs `try`, on both evaluators, with a depth of 200,000 calls:

| Program | Julia | Verne |
|---|---|---|
| prints, then `throw(1)` in `try … catch … finally` | caught, `finally` runs, the program goes on | the same |
| prints, then calls itself without end in the same `try` | warns that the "program state may be corrupted", then goes on as above | prints what came before, then ends with `StackOverflowError`. Neither `catch` nor `finally` runs |
| 150,000 calls deep, in a `try` | the answer | the answer |
| 250,000 calls deep, in a `try` | the answer | ends with `StackOverflowError`, uncaught |
| `throw(StackOverflowError())` in a `try` | caught | not supported yet |

The last program isn't about a limit. It throws an ordinary object, whose type happens to be `StackOverflowError`.

## Decisions

1. **A limit ends the run, and no handler sees it.** Otherwise a finished answer could depend on the limit. If many
   real programs turn out to recover from an overflow (nobody has counted packages), a host could be allowed to throw
   one *into* the program, as an input on record. The default stays.
2. **A limit of Verne's is no Julia exception,** although the depth limit ends with Julia's text (#1255). Julia
   promises nothing about its own overflow, so there is no behaviour to copy. A `StackOverflowError()` that a program
   throws itself is an ordinary exception, so `catch` must see it once Verne has that type. We'd change this if Julia
   specified when an overflow is caught.
3. **Only Verne may say that a limit was reached.** A foreign reply may refuse, but not claim the end of the fuel or the
   call depth. That becomes a law of the binding, beside [those of ADR 0010][laws]. Then the ending alone says why a run
   stopped. If a binding ever has to report its own overflow, it gets its own exception.
4. **A new limit comes with its law.** Whoever adds one shows points 1 to 3 for it. The next candidate is the memory of
   waiting calls (#2214). A limit that can't have the law, such as wall-clock time, belongs to the host and not to the
   meaning of a program.
5. **One budget for a whole run is the host's, counted in the machine's turns** (#664). `verne --budget N FILE` counts
   through all calls, statements and included files, and leaves fuel and `s_step` as they are. A spent budget exits with
   status 3, so that a script can tell "cut off" from "Julia raised an error". The tree evaluators keep their fuel. We'd
   put the count into the machine's state only if a program had to share it out, say between tasks (#3022).
6. **Only the host stops a run, and only between two turns.** A program can neither read nor set a limit, as
   [`semantics`][sem] already has it. A stop within a turn would leave a state that no run goes through.

## The way into `main`

| Step | What it is | When |
|---|---|---|
| **1. The law for whole runs** | 474 lines of AnTT and a ledger line; nothing runs | after #2946 |
| **2. The law for replies** (decision 3) | one condition on a binding, shown for each that exists; then "ended at the depth limit" means that the depth test failed | after step 1 |
| **3. The budget** | the branch, moved to today's `main` | on its own. `include` and a program's foreign calls now share one binding, so the theorem about a file has to be stated for two: 200 to 250 lines, a guess |
| **4. `docs/SPEC.md`** | [line 268][spec] still counts the depth limit among Julia's errors | with step 1 |
| **5. From source to output** | a law for lowering's type depth, then all of them in one statement | after 1; how much work it is, isn't known |

Still open from RFC 12, each in its own issue: `main` takes the call depth and the type depth from the binary's profile,
whatever the host chose (#1727), and memory has no limit (#2214).

## What became of the first version

- **A separate outcome, `aborted`:** not needed. The kinds stay in `Exception`, and one test keeps them from every
  handler. That is smaller, and the law is proved for it.
- **Subtyping may give up:** built. Dispatch [says so][gave], and the run ends as "not supported".
- **Exceptions are values:** built. A program's own object travels as [`thrown_value`][value].

[v1]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/frontier/rfcs/01-honest-outcomes.md
[catch]: https://github.com/crutcher/verne/blob/930f6e047/crates/verne/eval/specs/EvalIr.antt#L162-L186
[parse]: https://github.com/crutcher/verne/blob/930f6e047/crates/verne/syntax/lemmas/Depth.antt#L91
[budget]: https://github.com/crutcher/verne/blob/50b393bdf/crates/verne/eval/lemmas/Budget.antt#L19
[mono]: https://github.com/crutcher/verne/blob/930f6e047/crates/verne/eval/lemmas/Walk.antt#L93
[curly]: https://github.com/crutcher/verne/blob/930f6e047/crates/verne/lower/specs/Desugar.antt#L497
[reply]: https://github.com/crutcher/verne/blob/930f6e047/crates/verne/eval/specs/Foreign.antt#L34
[laws]: https://github.com/crutcher/verne/blob/930f6e047/crates/verne/eval/specs/Foreign.antt#L54
[nothrow]: https://github.com/JuliaLang/julia/blob/v1.14.0-rc2/base/expr.jl#L717-L719
[sem]: https://github.com/crutcher/verne/blob/930f6e047/crates/verne/semantics/README.md?plain=1#L16
[spec]: https://github.com/crutcher/verne/blob/930f6e047/docs/SPEC.md?plain=1#L268
[gave]: https://github.com/crutcher/verne/blob/930f6e047/crates/verne/dispatch/PROOFS.md?plain=1#L11
[value]: https://github.com/crutcher/verne/blob/930f6e047/crates/verne/base/specs/Lib.antt#L342
