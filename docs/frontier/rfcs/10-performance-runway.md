# RFC 10: When fast code may replace a stretch of a run

> **Adopted by the maintainer on 2026-12-27.** From now on fast code may replace a stretch of a run only by its proved
> result, and host code comes back only as a proved row behind `Base`'s source. Third version, against `main` at
> `b08fa24ea`. It replaces [the second][v2] and [the first][v1]. Tracking issue: #2907.

*Julia means 1.14.0-rc1. **Proved**: accepted by AnTT or Rattle, without holes. **Ran**: compared or measured, not
proved.*

## What this decides

Where fast code may enter, what it must prove, and when it comes: [four decisions](#decisions).

Speed work waits until the language features are complete, a working rule that [ADR 0011][adr] records. So this RFC
doesn't argue from speed. It says what a fast version owes the machine, so that one can be added or removed later
without changing any answer.

## The contract

[`s_listen_with`][listen] says in which state the machine pauses after `n` turns. Fast code must not change that. It
enters **after** ordinary dispatch has chosen a method and pushed its frame.

A fast version is a *row* in a table. Asked in a state, it does one of two things:

- **Decline.** Nothing has changed. The interpreter takes one ordinary turn.
- **Hit.** It gives a count `k` and a new state. `k` is at least 1 and at most the turns left. The state is the whole
  `State` after `k` ordinary turns, fuel and world included. None of these turns ends the run, leaves a request waiting
  or leaves an event in the trace.

[The lemma][lemma] (#2917) proves that a listener with such rows gives what `s_listen_with` gives, for every state,
budget and foreign binding. `main` [promises the exact count already][pause].

### What a fast version owes to the call that it replaces

A row is made for one method and some kinds of argument (*specialization*). It takes for granted what the interpreter
would look up. So it has a *guard*, a test at run time:

| Taken for granted | The guard compares |
|---|---|
| the code | the running body and its statement |
| the kinds of the arguments | the values in the frame |
| what a name means | the value that [`read_global`][read] gives in this state |
| the method that an inner call gets | what dispatch chooses now, in the frame's world |
| that nothing interrupts | turns and fuel left, no request, an empty trace |

The row also owes what the skipped turns leave behind. [Dispatch adds the call's type to the store][store], so a row that
skips an inner call must add it too.

**Names are a trap.** The guard of both trials below asks only [whether `Main` binds `+` itself][guard]. That was right
for the `main` they were built on. Since #2846 `Main` also [sees names through `using`][seen]. There the same guard
would hit where reading `+` can throw, so it can't be proved. Step 3 needs the guard on the value, as in the table.

What a row leaves to the interpreter:

- **Output, foreign calls, errors, the end of the program.** The row stops before them.
- **New definitions.** At first, any new method or type switches off a row that skips an inner call. Keeping it needs a
  proof that old answers still hold (#1553). For one call we have [such a proof][redefine], in our research definition.
- **`try`** (#2091). It was [refused][try] when this was written and has landed since (#2946 to #3026). Now an exception
  can be caught and the run goes on, so the lemma is looked at again before it merges (#2917). If `try`, or one fuel
  budget for all calls (#664), changes `State` or `move`, the rows are proved again.

## What is proved, tried and planned

| Piece | Status | Limits |
|---|---|---|
| The lemma, over `main`'s machine | [proved][lemma] | doesn't say that a row ever hits |
| A hook in the listener and two rows by hand, `x + 1` and a sum loop | [proved][hook], on a branch | guards on `Main` only; one way to write the loop |
| A table filled at run time. On first use, a method's statements become simple instructions, which one *follower* runs | [proved][table], on a branch. **Only its author has read it** | the same guards; `Int64` arithmetic, branches and loops. Any other statement before the first `return` rules a method out |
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

Each step is its own pull request. Steps 4 and 5 are two ways to fill one table. To take a step back,
delete the lemma's file or the hook, or empty the table.

| Step | What you'd read | Merge it if |
|---|---|---|
| **1. The lemma,** #2917 | 139 lines of AnTT; nothing runs | it states the contract above, also for a run that catches |
| **2. The hook, with an empty table** | [some 20 lines][hookrt] in `eval_ir.rt`, and their proof | `s_listen_with`'s contract stays word for word, and the cost of asking is shown |
| **3. Two rows by hand,** with the guard on the value | in the trial [211 lines of Rattle][rows], 97 of specs, 296 of proof | they decline after a `using` that changes `+`, and each has a test that fails when the table is empty |
| **4. The table filled at run time** | in [the trial][table] some 1,450 lines | a second person has read it, and it passes step 3's tests |
| **5. Rows from the definition** | size unknown | a new row needs no proof by hand, and fits a state of a real run |

- **Reach.** Rows act only where `s_listen_with` runs: with `--machine` [today][profile], by default after #2882.
- **Upkeep.** A row whose proof breaks leaves the table, and programs only get slower. We repair rows, not you, and port
  what is merged to `XCode` (#2413).
- **No number ends the idea.** A poor result says what to improve next, and merges nothing.

## Alternatives

- **A faster interpreter,** which [resolves names before a loop runs][speed]. It helps every program, and may leave
  little for rows to do.
- **Rewrites inside `XCode`** (#1695, #1711). The interpreter still runs the result. Inlining takes the same things for
  granted as a row.

## Decisions

1. **#2917's lemma belongs in `eval`, as step 1.** It is the contract that every fast version must meet. We'd change it
   if `State` or `move` changed.
2. **Steps 2 and 3 wait in float until the language features are complete.** That is ADR 0011's working rule, and
   nothing else waits for them. If it changes, they come sooner.
3. **Fast code enters after dispatch, in the machine's listener, and nowhere else.** So a program's own method always
   wins, and one lemma serves every row. A listener that no longer decides where a run pauses would change this.
4. **Where a stand-in gives way to `Base`'s source (#2065, #2944), host code comes back only as a proved row behind
   it.** Its guard covers what the source calls, such as `==`. For `!=` on two `Int64`, over #2944, it can be done: a
   hit gives the machine's own state, proved in a local AnTT trial, to come with the implementation. We'd drop it if
   guards cost more than they save.

[v1]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/frontier/rfcs/10-performance-runway.md
[v2]: https://github.com/crutcher/verne/blob/e54186491/docs/frontier/rfcs/10-performance-runway.md
[adr]: https://github.com/crutcher/verne/blob/b08fa24ea/adr/0011-plain-tree-evaluators/README.md?plain=1#L46
[listen]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/eval/specs/EvalIr.antt#L1529
[pause]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/eval/PROOFS.md?plain=1#L105
[read]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/eval/specs/EvalIr.antt#L192
[store]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/eval/specs/EvalIr.antt#L570
[seen]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/eval/specs/Modules.antt#L245
[try]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/eval/specs/EvalIr.antt#L1155
[profile]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/semantics/src/profile.rt#L61
[speed]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/design/speed.md?plain=1#L70
[lemma]: https://github.com/crutcher/verne/blob/54e086bac/crates/verne/eval/lemmas/Shortcut.antt#L108
[guard]: https://github.com/crutcher/verne/blob/79e3ccb6c/crates/verne/eval/specs/Rows.antt#L63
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
