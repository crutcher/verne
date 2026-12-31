# RFC 12: What a host chooses before a run

> **Second version. The maintainer said yes on 2026-12-30:** "some limits are not semantic limits, but valid contract
> response through the binding layer". Item 4 and decision 5 now say which are which, as of `4d69d33fc`. The rest is
> written against `main` at `e287c9f27`. It replaces the [draft of 24 December][draft], "Limits and profiles". The
> structure it describes is on `main`. Tracking issues: #1248, #1688.

*A **host** is a program that runs Julia code through Verne: the `verne` binary, a driver, a test runner. **Proved**:
accepted by AnTT (the proof checker) or Rattle (the language that Verne is written in), without holes. A **binding**
is the host's side of a run: the code that takes what the program writes, or answers its foreign calls.*

## What this decides

What a host may choose, where the choice lives, and what a new choice must come with: [five decisions](#decisions).

RFC 01 ([second version][rfc01], #3118) decides what reaching a limit means. No handler sees it. With the same inputs
and replies, raising it must preserve a finished answer. Each limit needs a proof of this. A limit is a number, so a
missing feature isn't one. Nor is a reply of the binding: when memory runs out, the program asked and was told no.

## One structure

A host chooses a [`Semantics`][sem]. A **profile** is a named one.

| Field | What it chooses | What it can change |
|---|---|---|
| `limits` | five [bounds][lim]: parser depth, nesting of types, depth of calls, fuel, and the stack that the host gives | the first four, only whether the run reaches a limit (required by RFC 01); the stack, whether the host has room for them |
| `root` | [the recursion or the machine][root]: waiting calls on the stack, or on the heap | nothing: [proved][agree] at fixed call depth, fuel, initial states and answers, for every such choice |
| `tail` | [tail calls][tail] on or off, and how many dropped calls a frame records (RFC 13) | the depth that a program reaches, and its backtraces; nothing reads it yet (#1697, #1698) |
| `platform` | [the system a host models][plat] (ADR 0010) | foreign answers can depend on it. There is one platform so far |

| Profile | For | Parser and types | Calls | Fuel |
|---|---|---|---|---|
| [`cli`][cli] | the `verne` binary | 400,000 | 200,000 | 2^62 a statement |
| [`difftest`][prof] | bounds used by `reference` | 2,000 | 100,000 | 100,000 |
| [`testing`][prof] | tests, including parser conformance | 2,000 | 100,000 | 1,000,000 |
| [`reference`][ref] | conformance target (ADR 0008) | as `difftest` | as `difftest` | as `difftest` |

All specify a stack of 1 GiB. Fuel is counted as in RFC 01: a call's steps aren't taken from its caller. `cli` was
sized from trials with Julia 1.14.0-rc1 (#1254), and it doesn't cover all that Julia runs. Release candidate 2
finishes 250,000 nested calls, where Verne stops at 200,000 (RFC 01). Each set of [bounds][fits] proves two
inequalities. The parser and calls fit the stack together at 512 bytes a level and 4,096 a call. Those sizes are
measured and rounded up. Parser depth is at most type depth.

**What happens to effects isn't a field.** `Semantics` had a switch for it. [`Env`][env] groups the `Semantics`, a
binding that hears events and one that answers foreign calls (#2415). [Entries taking it][under] still take fuel
separately. The [binary][session] passes the bindings separately too. A binding that only collects the output accepts
every write. The binary's writes at once and reports a failure, which the program can catch. So another binding can
give another answer, and that is no matter of limits. **Nor is the evaluator an option of the model** (#1688). `root` is
still a field, but it changes no answer. [`cli` runs the machine][climachine] since #2882, the other three profiles the
recursion, and nothing takes over during a run.

## What became of the draft

| The draft proposed | Now |
|---|---|
| one record of limits, with proved relations between them | built (#1250), and part of `Semantics` since #1688 |
| values that cover what Julia can run | sized from measurements (#1254); they don't cover all of it |
| a profile for a small stack of 8 MiB, and one for wasm | dropped until there is a host that needs one; deep tests get 1 GiB |
| choosing a profile with `--profile` or when building | dropped: each binary has one profile, and `--machine` and `--recursion` choose the root |
| one message for every limit | dropped: call depth gives Julia's `StackOverflowError` text, fuel gives Verne's own (#2240, RFC 01) |

## What still goes around it

1. **`cli`'s values, whatever the host chose** (#1727). [Lowering's nesting of types][typedepth] and
   [the usual entries of the evaluator][calldepth] read them. The [drivers][drivers] can select
   `reference` while a callee still reads `cli`. Conformance's `run_check` goes through [the CLI][deep]
   for parsing and fuel in `interpret_deep_with`. Decision 3 is still a target for these runs.
2. **The size of the stack** is written out as `1 << 30` in four places outside tests ([the binary's][stack] is one),
   and in four tests. Changing `stack_bytes` alone changes nothing, and the inequality would then be about a stack
   that nobody has.
3. **A budget for a whole run** (#664). Fuel starts afresh with each statement, and a caller goes on with the fuel it
   had left when it called, whatever the call spent. So no fuel bounds a whole run. RFC 01 decides that fuel goes
   through calls, in every evaluator's specification. A host may also count the machine's turns, which is no field.
4. **Four bounds that no profile knows.** All four are constants in Verne's own code, and reaching one asks the binding
   nothing. Two of them stand where an answer of the binding belongs. The other two are limits.

| Bound | Who decides it today | How the run ends | What it is |
|---|---|---|---|
| a repeated string, and the fill of `lpad` and `rpad`, up to 16 MiB | the builtins [`str_repeat`][rep] and [`pad`][pad] | plain `Unsupported`, no code | an answer to an allocation |
| a left shift of a `BigInt` by less than 2^24 bits | the builtin [`big_shift`][shift], if the count fits an `Int64` or a `UInt64` | the refusal R1453 | an answer to an allocation |
| included files [entered and left][files], 1,048,576 times in all | the binary's session: [each file entered][child] costs one and [each return][back] one, and the first file is free | "verne included too many files", [status 1][exit] | a limit |
| dots at the start of an import: a group of dots is read only if it and the dots before it are both under 1,000 | lowering's [reader of paths][dots] | the refusal R4121 | a limit |

**The first two are about memory.** On rc2 a string one byte longer and a shift by 2^24 bits work. With 2^50 bytes and
2^45 bits, rc2 throws an `OutOfMemoryError`, which the program can catch (ran). So Julia has no number there: the system
answers. (Only a size that doesn't fit its integers [makes `repeat` throw the same error][size] without asking.)
Verne refuses before anyone is asked, because on `main` only a new mutable object [asks the binding][ask] for its
memory (#2881). [ADR 0010, case 0004][alloc] has the place for it. The request carries a size, and
"out of memory" is a reply, which will throw `OutOfMemoryError` (#3601, RFC 01). Once strings and big integers ask for
their memory too, both constants and both refusals go. What the binding hands back for a value that has no cell in
Verne's heap is settled with the layer that builds this. One thing is fixed: it must not use up a cell's number. The
binding counts its grants, and until handles are mapped to places (#3669) the evaluator [takes a grant for a new cell
only at the end of the heap][grant]. A number spent on a string would stop the next new object with R4831.

**The last two are limits.** To include a file is a request to the host, but this bound isn't the host's answer: the
session counts, so that it ends even when a file includes itself. The dots are counted as the program is read, before
it asks for anything. rc2 has neither bound: it ran 1,048,575 included files, and an import with 1,001 dots (ran). RFC
01's law applies to both, and isn't proved for them yet.

5. **The memory of waiting calls** (#2214) becomes a limit in `Semantics`, beside their depth and with RFC 01's law: it
   is no question to the binding, and no program sees it. Today no limit counts it, and 200,000 calls can take gigabytes.
   Open is the line that it needs, proved for every evaluator, between the cells of a frame, which count, and those of
   the heap, which ask the binding.

A bound that no program can reach stays where it is, with the theorem that it suffices. So do the sizes that test
generators use.

## Decisions

1. **One structure,** and hosts read it from a profile. A bound that a program can reach belongs in it,
   subject to decision 5. It also hosts the options of lowering and compiling, even if they are records of their own
   (#1688, not built): `@eval` lowers and compiles in the middle of a run, under the same environment.
2. **A new switch comes with its law:** what stays the same when only this switch changes, proved as for `root`; or
   what may differ, and why, as for `tail`. It also says its default, and what `reference` pins.
3. **Conformance is judged under `reference`.** Tail calls are off in it, because Julia keeps every frame. Its root is
   free, because the two agree.
4. **No Julia program can ask for the profile.** It would make the host's resources a part of the language.
5. **A bound that is really a reply goes through the binding. A real limit keeps an ending of its own.** So the two
   bounds on memory in item 4 become neither fields of `limits` nor new refusals: they wait for their request. The two
   limits become fields only if a host needs another value. Until then each names itself, so that a reader of the
   report can tell which one it was. The one on files does. The one on dots needs a code of its own, because R4121
   means a `using` or `import` inside another statement. The size of the stack comes first, because a proof speaks
   about it.

[draft]: https://github.com/crutcher/verne/blob/ea12f9859/docs/frontier/rfcs/12-limits-and-profiles.md
[rfc01]: 01-honest-outcomes.md
[sem]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/semantics/src/profile.rt#L40-L45
[lim]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/semantics/src/lib.rt#L28-L39
[root]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/semantics/src/profile.rt#L13-L18
[tail]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/semantics/src/profile.rt#L24-L27
[plat]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/semantics/src/profile.rt#L34-L36
[agree]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/lemmas/Agree.antt#L466-L472
[cli]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/semantics/src/profile.rt#L53-L60
[prof]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/semantics/src/profile.rt#L64-L82
[ref]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/semantics/src/profile.rt#L88-L94
[env]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/binding.rt#L82-L86
[typedepth]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/src/lib.rt#L2424
[calldepth]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/eval_ir.rt#L4498
[stack]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/cli/verne/src/main.rt#L503
[rep]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/src/builtins.rt#L2116-L2118
[pad]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/src/builtins.rt#L2198-L2200
[shift]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/src/builtins.rt#L978-L993
[files]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/cli/src/session.rt#L146-L147
[dots]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/lower/src/run.rt#L506
[ask]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/EvalIr.antt#L1882-L1885
[size]: https://github.com/JuliaLang/julia/blob/v1.14.0-rc2/base/strings/substring.jl#L289-L297
[grant]: https://github.com/crutcher/verne/blob/d80328e311/crates/verne/eval/specs/EvalIr.antt#L1376-L1385
[climachine]: https://github.com/crutcher/verne/blob/d80328e311/crates/verne/semantics/src/profile.rt#L49-L60
[alloc]: https://github.com/crutcher/verne/blob/4d69d33fc/adr/0010-foreign-call-environment/0004-allocation.md
[fits]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/semantics/src/lib.rt#L42-L78
[under]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/eval_ir.rt#L4464-L4476
[session]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/cli/src/session.rt#L710-L781
[drivers]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/driver/src/main.rt#L108-L126
[deep]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/cli/src/lib.rt#L611-L635
[child]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/cli/src/session.rt#L594-L600
[back]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/cli/src/session.rt#L390-L394
[exit]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/cli/src/session.rt#L217-L226
