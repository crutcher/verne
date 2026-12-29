# RFC 12: What a host chooses before a run

> **Second version,** 2026-12-29, against `main` at `42b094a7e`. It replaces the [draft of 24 December][draft],
> "Limits and profiles". The structure it describes is on `main`. Tracking issues: #1248, #1688.

*A **host** is a program that runs Julia code through Verne: the `verne` binary, a driver, a test runner. **Proved**:
accepted by AnTT or Rattle, without holes.*

## What this decides

What a host may choose, where the choice lives, and what a new choice must come with: [five decisions](#decisions).

What it *means* to reach a limit is RFC 01's subject ([second version][rfc01], #3118): the run ends there, no program
sees it, and a larger limit never changes a finished answer.

## One structure

A host passes one value, [`Semantics`][sem]. A **profile** is a named one.

| Field | What it chooses | What it can change |
|---|---|---|
| `limits` | five [bounds][lim]: parser depth, nesting of types, depth of calls, fuel, and the stack that the host gives | only whether a run ends at a limit (RFC 01) |
| `root` | [the recursion or the machine][root]: waiting calls on the stack, or on the heap | nothing: [proved][agree] for every call depth, fuel and binding |
| `tail` | [tail calls][tail] on or off, and how many dropped calls a frame records (RFC 13) | the depth that a program reaches, and its backtraces; nothing reads it yet (#1697, #1698) |
| `platform` | [which system answers a program's foreign calls][plat] (ADR 0010) | those answers; there is one platform so far |

| Profile | For | Parser and types | Calls | Fuel |
|---|---|---|---|---|
| [`cli`][cli] | the `verne` binary | 400,000 | 200,000 | 2^62 a statement |
| [`difftest`][prof] | the drivers that compare with Julia | 2,000 | 100,000 | 100,000 |
| [`testing`][prof] | the test runners | 2,000 | 100,000 | 1,000,000 |
| [`reference`][ref] | conformance target (ADR 0008) | as `difftest` | as `difftest` | as `difftest` |

All have a stack of 1 GiB. `cli` covers what Julia itself can run (#1254), and nobody spends its fuel: a program that
never ends runs until it is stopped, as in Julia. Each profile proves two inequalities. The first says that its parser
and its calls fit the stack together, by 512 bytes for a level and 4,096 for a call. These two sizes are measured and
rounded up, not proved.

**What happens to effects isn't a field.** `Semantics` had a switch for it. Now the host gives the run
[an `Env`][env] with three parts: the `Semantics`, a binding that hears events, and one that answers foreign calls
(#2415). Collecting the output or writing it at once is the choice of a binding.

## What became of the draft

| The draft proposed | Now |
|---|---|
| one record of limits, with proved relations between them | built (#1250), and part of `Semantics` since #1688 |
| values that cover what Julia can run | built (#1254) |
| a profile for a small stack of 8 MiB, and one for wasm | dropped until there is a host that needs one; deep tests get 1 GiB |
| choosing a profile with `--profile` or when building | dropped: each binary has one profile, and `--machine` and `--recursion` choose the root |
| one message for every limit | dropped: a depth of calls is Julia's `StackOverflowError`, the end of the fuel is Verne's own (#2240, RFC 01) |

## What still goes around it

1. **`cli`'s values, whatever the host chose** (#1727). [Lowering's nesting of types][typedepth] and
   [the usual entry of the evaluator][calldepth] read them. The conformance runner `run_check` also goes through
   `cli` for parsing and fuel in `interpret_deep_with`. Decision 3 is still a target for these runs.
2. **The size of the stack** is written out as `1 << 30` in four places outside tests ([the binary's][stack] is one), and in four
   tests. Changing
   `stack_bytes` alone changes nothing, and the inequality would then be about a stack that nobody has.
3. **A budget for a whole run** (#664). Fuel starts afresh with each statement, and a caller goes on with what it had
   before its call. RFC 01 decides that the host counts the machine's turns.
4. **Bounds that no profile knows:** [16 MiB][rep] for a repeated string, 2^24 bits for a [`BigInt` shift][shift],
   [1,048,576][files] files entered and left in a session, [1,000 dots][dots] at the start of an import. A program can
   reach each of them, and is refused.

A bound that no program can reach stays where it is, with the theorem that it suffices. So do the sizes that test
generators use.

## Decisions

1. **One structure,** and hosts read it from a profile. A bound that a program can reach belongs in it. We'd split it
   if two hosts needed parts of it in different places.
2. **A new switch comes with its law:** what stays the same when only this switch changes, proved as for `root`; or
   what may differ, and why, as for `tail`. It also says its default, and what `reference` pins.
3. **Conformance is judged under `reference`.** Tail calls are off in it, because Julia keeps every frame. Its root is
   free, because the two agree.
4. **No Julia program can ask for the profile.** It would make the host's resources a part of the language.
5. **The four bounds of item 4 become fields only if a host needs another value.** Until then they are refusals with a
   code, which is honest. The size of the stack comes first, because a proof speaks about it.

[draft]: https://github.com/crutcher/verne/blob/ea12f9859/docs/frontier/rfcs/12-limits-and-profiles.md
[rfc01]: https://github.com/crutcher/verne/blob/napes/920/rfc-01/docs/frontier/rfcs/01-honest-outcomes.md
[sem]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/semantics/src/profile.rt#L40-L45
[lim]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/semantics/src/lib.rt#L28-L39
[root]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/semantics/src/profile.rt#L13-L18
[tail]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/semantics/src/profile.rt#L24-L27
[plat]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/semantics/src/profile.rt#L34-L36
[agree]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/eval/lemmas/Agree.antt#L475-L476
[cli]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/semantics/src/profile.rt#L53-L60
[prof]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/semantics/src/profile.rt#L64-L82
[ref]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/semantics/src/profile.rt#L88-L94
[env]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/eval/src/binding.rt#L81-L85
[typedepth]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/lower/src/lib.rt#L2391
[calldepth]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/eval/src/eval_ir.rt#L468
[stack]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/cli/verne/src/main.rt#L479
[rep]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/eval/src/builtins.rt#L2116
[shift]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/eval/src/builtins.rt#L983
[files]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/cli/src/session.rt#L147
[dots]: https://github.com/crutcher/verne/blob/42b094a7e/crates/verne/lower/src/run.rt#L510
