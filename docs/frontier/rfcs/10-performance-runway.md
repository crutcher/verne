# RFC 10: When fast code may replace a stretch of a run

> **Adopted by the maintainer on 2026-12-27.** From now on fast code may replace a stretch of a run only by its proved
> result, and host code comes back only as a proved row behind `Base`'s source. Third version, against `main` at
> `e287c9f27`. It replaces [the second][v2] and [the first][v1]. Tracking issue: #2907.

*Julia in the trials means 1.14.0-rc1. The reference today is rc2. **Proved**: accepted by AnTT (the proof checker) or
Rattle (the language that Verne is written in), without holes. **Ran**: compared or measured. The **machine** is the
evaluator that keeps waiting calls as data. A **turn** of it runs one statement of the intermediate code or serves one
request to the host. The **trace** lists the events since the last pause, such as a write. A **binding** is the host's
code that hears them and answers foreign calls.*

## What this decides

Where fast code may enter, what it must prove, and when it comes: [four decisions](#decisions).

Speed work waits until the language features are complete, a working rule that [ADR 0011][adr] records. So this RFC
doesn't argue from speed. It says what a fast version owes the machine, so that one can be added or removed later
without changing any answer.

## The contract

[`s_listen_with`][listen], the *listener*, takes up to `n` turns. It stops when the run ends, and it pauses after the
first turn that leaves an event in the trace. Fast code must pause at the same places. It enters **after** ordinary
dispatch has chosen a method and pushed its frame.

A fast version is a *row* in a table. Asked in a state, it does one of two things:

- **Decline.** Nothing has changed. The interpreter takes one ordinary turn.
- **Hit.** It gives a count `k` and a new state. Take it only if `k` fits the turns left. `k` is positive.
  The state is the whole `State` after `k` ordinary turns, fuel, handlers and world included. Every turn
  goes on, has no pending request before or after and leaves the trace empty.

[The lemma for #2917][lemma] says that a listener with such rows gives the same pause or result, the same state of the
binding and the same backtrace as one without. It is proved for every starting state, every number of turns and all
replies, also when a write fails, as long as both get the same replies. It is on a [separate branch][port] and waits
for #3379, the rework of the evaluator. One trap: the [listener in Rattle][pause] also counts events that were already
waiting when it was entered. A single one makes it pause after the first turn.

### What a fast version owes to the call that it replaces

A row is made for one method and some kinds of argument (*specialization*). It takes for granted what the interpreter
would look up. So it has a *guard*, a test at run time:

| Taken for granted | The guard compares |
|---|---|
| the code | the running body and its statement |
| the kinds of the arguments | the values in the frame |
| what a name in `Main` means | the outcome of [`read_global`][read] in the right world, including a throw |
| the method that an inner call gets | what dispatch chooses now, in the frame's world, and that the call isn't refused because `Base` may have a better method that Verne lacks (R1584, RFC 04) |
| that nothing interrupts | turns and fuel left, no request, an empty trace including saved events |

The row also owes what the skipped turns leave behind. [Dispatch installs the store it gets from forming the call
type][store], so a row that skips an inner call must leave that store too. The state after a hit is exactly the
interpreter's, with the same numbers for worlds and objects. That is stricter than what [#3696][queue] asks of two
different runs, whose numbers may differ if their order is the same (#3540; [the relation on `main`][relation] doesn't
allow it yet).

**Names are a trap.** The [hand rows][guard] check that `Main` has no binding of its own for `+`, and for `<` and `-`
in the loop. The [table][nine] checks all nine operators, even unused ones. Since #2846 `Main` also [sees names
through `using`][seen]. Such a guard would hit even where reading `+` throws. Step 3 needs the guard on the value, as
in the table above.

What a row leaves to the interpreter:

- **Output, requests, the end of the program.** The row stops before them. This includes resolving an integer to a
  pointer once [that request][pointer] lands (#3380). The binding answers with an object or with an address that
  belongs to none, and a later access to such an address is refused.
- **New definitions.** At first, any new method or type switches off a row that skips an inner call. Keeping it needs a
  proof that old answers still hold (#1553). For one call we have [such a proof][redefine], in our research definition.
- **`try`** (#2091). The first rows leave it to the interpreter. The [lemma][caught] already allows a throw that is
  caught inside a stretch without an event. The state then has the handler's world, the handler closed and the
  exception kept. A throw that nobody catches, or a refusal, ends the run, so a row can't skip it.

## What is proved, tried and planned

| Piece | Status | Limits |
|---|---|---|
| The lemma for #2917, including a catch | [proved][lemma] on `1c173d8de`, to be checked again after #3379 | doesn't say that a row ever hits |
| A hook in the listener and two rows by hand, `x + 1` and a sum loop | [proved][hook], on a branch | guards on `Main` only; one way to write the loop |
| A table filled at run time. On first use, a method's statements become simple instructions, which one *follower* runs | [proved][table], on a branch | [the decoder][decoder] accepts operator reads, binary calls, slot operations, branches and jumps up to the first `return`. The follower handles `Int64` arithmetic |
| Rows from the definition itself (*melting*): a script runs `move` on a method ahead of time and leaves a graph of blocks; a proved checker accepts or refuses it | [proved][main] for `EvalIr` at `df4811234`: with an accepted graph, the listener's answer is the same | three small graphs fit states of real runs (ran). The guard is a definition in AnTT, not a program. That the checker saw the theorem's graph is trusted |
| The same for our research definition, which doesn't ship (#2239) | the proved checker accepts [25 of 30][proved] methods drawn by lot; [eight others][rattlefn] are proved Rattle functions. Ran: [programs with the eight][run], the same at 25,382 stops | how far a graph gets is counted, not proved. The eight know only numbers |
| In Verne: the guard on the value in Rattle, rows from the definition, rows that call methods or write to memory | planned | |

**Speed.** All of this ran on a busy machine with the research definition, and none of it is about `verne`:

| Melted code | Time | Julia |
|---|---|---|
| [A sum over a million trips][sink], not proved | 262 µs | `-O1` 340 µs, `-O2` some 2 ns |
| [One short call][base], 13 functions, not proved | 94 to 501 ns | `-O2` 1.8 to 3.2 ns |
| [A program that calls a sum 24 times][run], proved functions | 2.45 s, without them 3.29 s | `-O2` 0.12 µs |

Declining costs time too. Step 2 must show how much.

## The way into `main`

Each step is its own pull request. Steps 4 and 5 are two ways to fill one table.

| Step | What you'd read | Check |
|---|---|---|
| **1. The lemma,** #2917 | [`Shortcut.antt`][lemma], no executable change | same pauses and backtraces, also for a run that catches |
| **2. The hook, with an empty table** | [some 20 lines][hookrt] in `eval_ir.rt`, and their proof | `s_listen_with`'s contract stays word for word, and the cost of asking is shown |
| **3. Two rows by hand,** with the guard on the value | in the trial [211 lines of Rattle][rows], 97 of specs, 296 of proof | they decline after a `using` that changes `+`, and each has a test that fails when the table is empty |
| **4. The table filled at run time** | in [the trial][table] 1,199 lines across `decode`, `registers`, `rows` and their specs and proofs including `Paths` | a second person has read it, and it passes step 3's tests |
| **5. Rows from the definition** | size unknown | a new row needs no proof by hand, and fits a state of a real run |

- **Reach.** Rows act only where `s_listen_with` runs. The binary doesn't use it. With [`--machine`][session] it goes
  [another way][root], to [`s_run_to`][run-to], which acts on the reply to each write and runs to the end. Making the
  machine the default (#2882) doesn't change that. For rows to help `verne`, the lemma is needed for that path too:
  the same writes and foreign calls, the same states of both bindings and the same backtrace, if the replies are the
  same.
- **Upkeep.** Recheck rows when `State` or `move` changes. [`Code` already uses `XCode`][xcode] (#2413). #3538 moves
  the declaration of a global ahead of its store (RFC 07), and a guard on a global has to move with it.

## Alternatives

- **A faster interpreter,** which [resolves names before a loop runs][speed]. It helps every program, and may leave
  little for rows to do.
- **Rewrites inside `XCode`** (#1695, #1711). The interpreter still runs the result. Inlining takes the same things for
  granted as a row.

## Decisions

1. **#2917's lemma belongs in `eval`, as step 1.** It is the contract that every fast version must meet.
2. **Steps 2 and 3 wait in float until the language features are complete.** That is ADR 0011's working rule, and
   nothing else waits for them.
3. **Fast code enters after dispatch, in the machine's listener, and nowhere else.** So it never chooses a method
   itself. If Verne refuses the call, it doesn't run at all. And one lemma serves every row.
4. **Where a stand-in gives way to `Base`'s source (#2065, #2944), host code comes back only as a proved row behind
   it.** Its guard covers what the source calls, such as `==` for `!=` on two `Int64`.

[v1]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/frontier/rfcs/10-performance-runway.md
[v2]: https://github.com/crutcher/verne/blob/e54186491/docs/frontier/rfcs/10-performance-runway.md
[adr]: https://github.com/crutcher/verne/blob/e287c9f27/adr/0011-plain-tree-evaluators/README.md?plain=1#L46
[listen]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L2385-L2393
[pause]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/eval_ir.rt#L4291-L4318
[read]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L233-L234
[store]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L495-L516
[seen]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Modules.antt#L289-L315
[port]: https://github.com/crutcher/verne/pull/2917#issuecomment-8199926468
[caught]: https://github.com/crutcher/verne/blob/1c173d8de/crates/verne/eval/lemmas/Shortcut.antt#L225-L241
[session]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/cli/src/session.rt#L772-L781
[root]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/eval_ir.rt#L4492-L4499
[run-to]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/eval_ir.rt#L4258-L4276
[xcode]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Code.antt#L9
[speed]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/design/speed.md?plain=1#L70
[lemma]: https://github.com/crutcher/verne/blob/1c173d8de/crates/verne/eval/lemmas/Shortcut.antt#L84-L195
[guard]: https://github.com/crutcher/verne/blob/79e3ccb6c/crates/verne/eval/specs/Rows.antt#L63-L76
[hook]: https://github.com/crutcher/verne/blob/79e3ccb6c/crates/verne/eval/proofs/Paths.antt#L231
[hookrt]: https://github.com/crutcher/verne/blob/79e3ccb6c/crates/verne/eval/src/eval_ir.rt#L2594
[rows]: https://github.com/crutcher/verne/blob/79e3ccb6c/crates/verne/eval/src/rows.rt
[table]: https://github.com/crutcher/verne/blob/092aa2f50/crates/verne/eval/README.md?plain=1#L176
[main]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/melt-main/README.md
[proved]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/melt-proved/README.md
[rattlefn]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/melt-rattle/README.md
[run]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/melt-run/README.md
[redefine]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/redefine/README.md
[sink]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/melt-sink/README.md
[base]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/melt-base/README.md
[nine]: https://github.com/crutcher/verne/blob/092aa2f50/crates/verne/eval/src/rows.rt#L193-L201
[decoder]: https://github.com/crutcher/verne/blob/092aa2f50/crates/verne/eval/src/decode.rt#L85-L118
[pointer]: https://github.com/crutcher/verne/issues/3380#issuecomment-8168027457
[relation]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Interaction.antt#L37-L53
[queue]: https://github.com/crutcher/verne/issues/3696
