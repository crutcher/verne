# RFC 10: When fast code may replace a stretch of a run

> **Adopted by the maintainer on 2026-12-27.** From now on fast code may replace a stretch of a run only by its proved
> result, and host code comes back only as a proved row behind `Base`'s source. Third version, against `main` at
> `e287c9f27`, revised after the maintainer's answer of 2026-12-30: the contract, where fast code enters, what a row
> can't skip and the second route are as of `4d69d33fc`, the lemma, the binary's evaluator and the state of the passes
> as of `4e9264474`. It replaces [the second][v2] and [the first][v1]. Tracking issue: #2907.

*Julia in the trials means 1.14.0-rc1. The reference today is rc2. **Proved**: accepted by AnTT (the proof checker) or
Rattle (the language that Verne is written in), without holes. **Ran**: compared or measured. The **machine** is the
evaluator that keeps waiting calls as data. A **turn** of it runs one statement of the intermediate code or serves one
request to the host. The **trace** lists the events since the last pause, such as a write. A **binding** is the host's
code that hears them and answers what the run asks. An **exchange** is a question with its reply, or an event with the
answer to it.*

## What this decides

Where fast code may enter, what it must prove, and when it comes: [four decisions](#decisions).

Speed work waits until the language features are complete, a working rule that [ADR 0011][adr] records. So this RFC
doesn't argue from speed. It says what a fast version owes the machine, so that one can be added or removed later
without changing any answer.

## The contract

**A run with fast code makes the same exchanges with the binding, in the same order, and ends the same way.** That is
what [an `Interaction`][relation] on `main` holds, and it is all that the outside sees (ADR 0010, case 0005). Where a
run pauses belongs to the host, and isn't part of the contract. Fast code enters **after** ordinary dispatch has chosen
a method and pushed its frame.

A fast version is a *row* in a table. Asked in a state, it does one of two things:

- **Decline.** Nothing has changed. The interpreter takes one ordinary turn.
- **Hit.** It gives a count `k` and a new state. Take it only if `k` fits the turns left. `k` is positive.
  The state is the whole `State` after `k` ordinary turns, fuel, handlers and world included. Every turn
  goes on, has no pending request before or after and leaves the trace empty.

[The lemma for #2917][lemma] is about [`s_listen_with`][listen], the *listener*. It takes up to `n` turns, and stops
early when the run ends or after the first turn that leaves an event in the trace. With such rows it gives the same
pause or result, the same state of the binding and the same backtrace as without. That is proved for every starting
state, every number of turns and every binding, also when a write fails (row `eval.shortcut-listener`).

**This gives the contract for each stretch that the listener runs.** The binding may be any, so take one that
[writes down every exchange][recorded]. The lemma says that its state is the same at the end, and so are the exchanges
and their order. It says more than the contract asks, namely that the pauses are the same too.

**For a whole run, which is what the binary makes, the contract itself is proved:** [`same-interaction`][whole] (row
`eval.shortcut-run`), under any binding. What is still open is the code that asks for a row, step 2.
One trap there: the [listener in Rattle][pause] also counts events that were already waiting when it was entered. A single one
makes it pause after the first turn.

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
interpreter's, with the same numbers for worlds and objects. That is stricter than [what `main` asks of two different
runs][alike], whose worlds may have other numbers if their order is the same (#3540).

**A guard compares the numbers of worlds by their order only:** which is older, or that two are the same. [The numbers
themselves mean nothing][rename] (ADR 0010, case 0008). So no row holds a number or uses the distance between two.

**Names are a trap.** The [hand rows][guard] check that `Main` has no binding of its own for `+`, and for `<` and `-`
in the loop. The [table][nine] checks all nine operators, even unused ones. Since #2846 `Main` also [sees names
through `using`][seen]. Such a guard would hit even where reading `+` throws. Step 3 needs the guard on the value, as
in the table above.

What a row leaves to the interpreter:

- **Output, requests, the end of the program.** The row stops before them.
- **Allocations and a pointer's integer.** Both [ask the binding][asks]: every new mutable object (#2881, [case
  0004][alloc]), and every cast between a pointer and an integer that isn't zero (#3380, [case 0007][pointer]). So no
  row can skip a stretch that allocates such an object or makes such a cast. A loop that does so on every trip is cut
  into pieces between its requests. That rules out most of `Base`'s real loops in the maintainer's judgement. We haven't
  counted them.
- **New definitions.** At first, any new method or type switches off a row that skips an inner call. Keeping it needs a
  proof that old answers still hold (#1553). For one call we have [such a proof][redefine], in our research definition.
- **`try`** (#2091). The first rows leave it to the interpreter. The [lemma][caught] already allows a throw that is
  caught inside a stretch without an event. The state then has the handler's world, the handler closed and the
  exception kept. A throw that nobody catches, or a refusal, ends the run, so a row can't skip it.

## What is proved, tried and planned

| Piece | Status | Limits |
|---|---|---|
| The lemma for #2917, including a catch | proved on `main`, for [the listener][lemma] and for [a whole run][whole] | it doesn't say that a row ever hits, and no code asks for one yet |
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
| **1. The lemma,** #2917, on `main` | [`Shortcut.antt`][lemma], and [`ShortcutRun.antt`][whole] for a whole run; no executable change | same exchanges, ending and backtrace, also for a run that catches |
| **2. The hook, with an empty table** | in the trial [some 20 lines][hookrt] in `eval_ir.rt`, and their proof, for the listener; now also for `s_run_to` | the contracts of `s_run_to` and `s_listen_with` stay word for word, and the cost of asking is shown |
| **3. Two rows by hand,** with the guard on the value | in the trial [211 lines of Rattle][rows], 97 of specs, 296 of proof | they decline after a `using` that changes `+`, and each has a test that fails when the table is empty |
| **4. The table filled at run time** | in [the trial][table] 1,199 lines across `decode`, `registers`, `rows` and their specs and proofs including `Paths` | a second person has read it, and it passes step 3's tests |
| **5. Rows from the definition** | size unknown | a new row needs no proof by hand, and fits a state of a real run |

- **Reach.** The machine has two loops that take turns. The binary goes [through][root] [`s_run_to`][run-to], which acts
  on the reply to each write, runs a top-level statement to its end and counts no turns. A host that wants to stop in
  between uses the [listener][pause]. Both take each turn by [the same function][turn]. So a row is asked in both loops,
  before an ordinary turn. The binary runs [the machine by default][session], and
  the recursion with `--recursion`. The recursion takes no turns, so it has no rows.
- **The lemma for `s_run_to`.** Its contract speaks of `s_run_with`, the run to the end. [`run_by-agrees`][runby] says
  that this run ends with the same result, machine and state of the binding if it takes rows (row
  `eval.shortcut-run-state`), and `run_trace_by-agrees` that the backtrace is the same. For step 2 it is left to show
  that the loop in Rattle takes rows as these lemmas say.
- **Upkeep.** Recheck rows when `State` or `move` changes. [`Code` already uses `XCode`][xcode] (#2413). Since #3538
  `main` declares a global [ahead of its store][place] (RFC 07), and a guard on a global moves with it.

## The other route: rewriting the code

Verne's code itself can be rewritten, in `XCode`, the form that the evaluators run (#1695, #1711). [#3687][eplan] plans
this in steps: facts about the code are proved, such as "never throws", they travel through calls, and a pass that needs
a fact may use it. The first passes drop a `try` around code that can't throw (#3916), drop dead statements (#3917) and
work out constant calls (#3919). `main` has the first facts, such as "never throws" and "writes to nothing old", proved also
through calls (#3911), and a place in `XCode` that keeps them (#4274). No pass that changes code is built yet.

| | Rows | Rewrites in `XCode` |
|---|---|---|
| **What must be proved** | that the state after a hit is exactly the interpreter's. One lemma for each loop serves every row | the facts that a pass uses, and that the pass keeps what the outside sees. The [relation for passes][passrel] is on `main` (#3908) |
| **An allocation** | stops every row | a dead one can go: that relation allows it, and one such program is proved. `Equivalent` still counts every allocation |
| **What it saves** | the interpreter's work in a silent stretch | statements, calls and `try`s. The interpreter still runs what is left |
| **Where it helps** | on the machine | on both evaluators of the IR |
| **Definitions that change** | the guard looks at run time | a fact names what its proof read, and is dropped when that changes |

They don't exclude each other, since a row can also stand for code that a pass has rewritten. Both take for granted
which method a call gets. **Which of the two becomes the main route isn't decided.** What will tell is how much of real
loops is silent, and how many calls get a proved fact.

## Alternatives

- **A faster interpreter,** which [resolves names before a loop runs][speed]. It helps every program, and may leave
  little for rows to do.

## Decisions

1. **#2917's lemma belongs in `eval`, as step 1.** It is the contract that every fast version must meet. It is
   on `main`, so the hook is next.
2. **Steps 2 and 3 wait in float until the language features are complete.** That is ADR 0011's working rule, and
   nothing else waits for them.
3. **Fast code enters after dispatch, in place of turns of the machine: in `s_run_to`, which the binary runs, and in the
   listener.** So it never chooses a method itself. If Verne refuses the call, it doesn't run at all. And one lemma for
   each of the two loops serves every row.
4. **Where a stand-in gives way to `Base`'s source (#2065, #2944), host code comes back only as a proved row behind
   it.** Its guard covers what the source calls, such as `==` for `!=` on two `Int64`.

[v1]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/frontier/rfcs/10-performance-runway.md
[v2]: https://github.com/crutcher/verne/blob/e54186491/docs/frontier/rfcs/10-performance-runway.md
[adr]: https://github.com/crutcher/verne/blob/e287c9f27/adr/0011-plain-tree-evaluators/README.md?plain=1#L46
[listen]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/EvalIr.antt#L2449-L2457
[pause]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/src/eval_ir.rt#L4392-L4419
[read]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L233-L234
[store]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L495-L516
[seen]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Modules.antt#L289-L315
[caught]: https://github.com/crutcher/verne/blob/4e9264474/crates/verne/eval/lemmas/Shortcut.antt#L226-L246
[session]: https://github.com/crutcher/verne/blob/4e9264474/crates/verne/cli/src/session.rt#L1108-L1120
[root]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/lower/src/run.rt#L1892-L1912
[run-to]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/src/eval_ir.rt#L4354-L4376
[turn]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/src/eval_ir.rt#L4332-L4350
[recorded]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/Interaction.antt#L84-L99
[alike]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/Interaction.antt#L16-L20
[rename]: https://github.com/crutcher/verne/blob/4d69d33fc/adr/0010-foreign-call-environment/0008-world-age-renaming.md
[asks]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/EvalIr.antt#L1387-L1412
[alloc]: https://github.com/crutcher/verne/blob/4d69d33fc/adr/0010-foreign-call-environment/0004-allocation.md
[place]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/lower/specs/Lower.antt#L1279-L1291
[eplan]: https://github.com/crutcher/verne/issues/3687
[passrel]: https://github.com/crutcher/verne/issues/3908
[xcode]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Code.antt#L9
[speed]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/design/speed.md?plain=1#L70
[lemma]: https://github.com/crutcher/verne/blob/4e9264474/crates/verne/eval/lemmas/Shortcut.antt#L80-L203
[whole]: https://github.com/crutcher/verne/blob/4e9264474/crates/verne/eval/lemmas/ShortcutRun.antt#L112-L120
[runby]: https://github.com/crutcher/verne/blob/4e9264474/crates/verne/eval/lemmas/ShortcutRun.antt#L100-L110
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
[pointer]: https://github.com/crutcher/verne/blob/4d69d33fc/adr/0010-foreign-call-environment/0007-pointer-model.md
[relation]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/Interaction.antt#L48-L60
