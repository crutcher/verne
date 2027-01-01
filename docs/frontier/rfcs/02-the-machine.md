# RFC 02: What a running program must remember

> **Second version, revised after the maintainer's answer of 2026-12-30:** no run moves from one evaluator
> to another, the machine becomes the default, and the recursion stays as a reference. Replaces the [first
> version][old] (#921). [Verne][drivers] at `e287c9f27`; what it says of replies, of globals, of renaming
> and of how the evaluators agree is as of `4d69d33fc`, and of the default as of `d80328e311`.
> [Research][research] at `c7c9077ca`. *Proved* means accepted by the proof checker AnTT or by Rattle,
> the language that Verne is written in. *Ran* reports examples. *Planned* marks work ahead.

## What this decides

A **host** is a program that runs Julia code, such as the `verne` binary. An **engine** is what it
runs the code with: an interpreter or compiled code. A **binding** is the host's code that takes
what the program writes and answers its foreign calls. This RFC decides what the state of a run must
hold: enough for the run itself to go on, and enough for each exchange with the binding. An
*exchange* is a request, or an event such as a write, together with its reply.

*Proved.* After the host accepts `ready>`, a [program][line] waits for one byte. From there, `abc` followed by a newline
gives 3. A newline alone gives 0. So the state of a waiting run must hold **both futures**.

**A run stays on the engine that it started on.** No other engine has to be able to take over in the
middle, so an engine may keep its state in its own form. What two engines owe each other is about whole
runs: if they start alike, with the same binding in the same state, they make the same exchanges in the
same order and end in the same way. RFC 10 asks the same of fast code. Where a run pauses is the
host's matter and no part of this.

[Verne][interaction] compares two runs by their exchanges and then by the full result, a refusal
included. *Proved.* The recursion and the machine [agree on whole runs](#keep-both-call-drivers) under
every binding. The evaluators that run syntax trees [agree with the machine](#keep-each-print-and-its-reply)
for the statements that lowering's theorem covers (#3844).

## What counts as an answer

Beside Verne we have a *research definition* of Julia in AnTT, which doesn't ship. [It
takes][architecture] the program and Julia's library `Base` as instructions, and has fixed rules for
types and methods. One [move][move] takes a [state][state], a thread and an [input][input] to a new
state. A log keeps the thread and the input of each move, also when nothing arrives.

- **Finished.** The [host sees][sight] a return without its value,
  an exit status or the type name of an uncaught exception.
- **Stopped.** The [definition][stop] lacks a rule, cannot settle a
  type question, encounters undefined behaviour or detects an impossible state.
- **Refused.** The [engine][words] cannot proceed. It cannot declare
  that the definition stopped. Neither case gives a Julia answer.

**Limits.** The [host][architecture] may pause or abandon a run, and the definition has no limit on
steps. A host of the definition could [throw a limit into the program][input] as an exception. Verne
doesn't do that. There a limit ends the run and no program sees it (RFC 01): [no handler
catches][limits] exhausted fuel, the limit on the depth of calls, or a refusal. *Fuel* is the number
of instructions that may run. A refusal isn't a limit, since there is no number to raise.

*Proved.* [Splitting the log][split] preserves state. An [engine][engine] maps its state to one of
the definition's and shows the same requests or ending. Each of its moves is one move of the
definition with the same input, and perhaps some more without input. With one thread and a [host
that only answers][host], its request–reply pairs [form a prefix][agreehost] of the definition's. If
the definition ends, enough steps give the same visible ending.

*Ran.* On an earlier definition an unproved evaluator [matched the checker][compare]
on 1,163 programs. Of [400 sampled Julia tests][sample], 224 matched Julia
1.14.0-rc1 on output and ending. One differed by design, 58 stopped,
three exhausted the test budget and 114 lacked a complete translation.
[Translation is trusted][research]. Agreement with Julia remains unproved.

## Decisions

### Keep both call drivers

Verne can run calls in [two ways][drivers]. The **machine** keeps waiting callers as data in an explicit
stack. The **recursion** has them on the native stack. *Proved.* The two agree on [the result, the shared
program state and the state of the binding][agree] for every depth, every fuel and every model of a
binding. This is about Verne, not about the research definition.

- **The machine is the default** (#2847, #2882), because its waiting callers don't need the native stack and a
  host can pause it. [`verne FILE` runs on it][default], and `--recursion` chooses the recursion. The profiles for
  tests still use the recursion.
- **The recursion and its proofs stay, as a reference.** A later JIT or transpiler may build a
  traditional native stack. The recursion already has that shape, so such an engine can be proved against
  it. Its removal isn't planned.
- **A host may choose one of the two before a run** (RFC 12's `root`), and not during it.

The machine [saves][saved] each caller's next instruction, result destination, fuel and [frame][frame]
(local values and the version of definitions it sees). A [call][call] starts with the fuel that its
caller has left. The [caller resumes][resume] with its own frame, and with the fuel it had when it
called, whatever the call spent. The shared state is the one that the call left.

[Recursion][rec] answers outside requests immediately. A [turn][turn] of the machine runs one
instruction for one unit of fuel, or serves a saved request for free. Bounding a statement together
with all its calls means passing fuel through calls in every evaluator's specification (#664, not built); a host's count
of turns is a tool beside that (RFC 01). A binding's [refusal][halt] ends the run permanently.

### Keep each print and its reply

The reply to a write is part of the run, because a write can fail. In Verne each builtin that prints
something records one write in the [trace][print], a list of events. The [evaluators of the
intermediate code][tell], which the binary uses, tell the binding all events of a step in order. The
syntax-tree evaluators take their replies [from a list][listed] given beforehand, so a failed write
throws from them too. *Proved.* If the machine's run ends under a lawful binding, there are two lists of
replies, one for the writes and one for the requests, with which [they end as it did][trees], for the
statements that lowering's theorem covers and up to the trees' own limit on nesting (#3844). Separate
lists don't say which came first, a write or a request, and a binding may remember that. *Proved.*
The trees also run under any binding, in the machine's order: if the machine's run of such a
statement under a binding ends, the trees under that binding, from the same state of it, [end as it
did and leave it in the same state][any], with the same limit on nesting (#3852).

The [`verne` binary][binary] acts on the replies: a write that fails raises `IOError` where it was made.
The [listener][listen], which runs the machine up to the next event or for a number of turns, assumes
that writes succeed.

*Proved.* For [recursion and machine][relay] the result is stated in terms of the replies that
events got. A binding's [`keep`][keep] says which replies it may give and how its own state changes
with each. [`Relayed`][relayed] says that the run is explained by some list of replies, whatever
would have come after them. What a run asks of the foreign binding, such as a call, a new cell or a
version's number, has a list of its own, and [the tree evaluators take the replies][feed] from it. For
a run through a binding, [`main` records][interaction] each ask with its reply (#3540).

### Keep handlers in frames and caught exceptions in the task

*Ran.* On Julia 1.14.0-rc1 and rc2,
`julia -O1 --startup-file=no --threads=1 case.jl` prints 1 then 2.

```julia
unchanged() = nothing
function change()
    try
        rethrow(2)
    catch
        return nothing
    end
end

function cleanup(f)
    try
        try
            throw(1)
        finally
            f()
        end
    catch x
        return x
    end
end

println(cleanup(unchanged))
println(cleanup(change))
```

Both helpers return `nothing`. Only the second changes what escapes `finally`.
`rethrow(2)` [replaces][again] the top exception, keeping its trace.
Leaving the helper's catch restores the [stack height][height].
The replacement survives.

*Proved.* In a [small model][replacement] the value that a call returns isn't enough to tell this
change. [Verne][frame] keeps handlers and caught exceptions in each frame, and so far [accepts only
`rethrow()`][zero], without an argument.

*Planned.* Keep [ordinary instructions][finally] for `finally`. Share [caught exceptions][caught]
across calls in a task (a computation that can wait and resume). This avoids passing replacements
through each return.

### Keep everything the next move can reach

*Proved.* In the research definition, removing [objects that nothing leads to][gc] changes nothing
that can be seen from outside, if they were never assigned an address. The [proof][roots]
assumes ordered storage. The retained set must cover future inputs and everything reachable from
retained objects.

*Planned.* Between turns, follow references from code, globals, live tasks, pending requests and
outside values. Give [arrays and memory][array] separate identities. Growth can replace memory. What
`docs/SPEC.md` promises about the heap and a collection is rewritten with the plan for effects (#3687), and
this section follows it. Two things on `main` bind a collector already. A new mutable object [asks the
binding][ask] for its cell (#2881), so a collection must not change which requests a run makes. And the
binding's handle has to be [the end of the heap][grant], so a collection can't shorten the storage until
handles are mapped to places in it (#3669).

### Account for skipped moves

Compiled code skips moves of the interpreter. **The run must still make the same exchanges with the
binding, in the same order, and end in the same way.** That is RFC 10's contract, and where the run
could have paused in between doesn't count. If the machine itself goes on after a skipped stretch, it
needs the state that the skipped moves would have left. That is one engine with a shortcut, and no
change of engine.

*Proved.* For earlier versions of Verne, [compiled loops][loop] leave that state wherever the budget of turns ends, if
the conditions at their entry hold. Locals and fuel aren't enough: in [`toggle`][lap], replaying only the last lap loses
a saved result although both agree. A [compiled sum][reuse] stays valid when an unrelated method is defined. It must not
be used once the program makes `>` on integers always false, which changes the sum at 1 to 0.

*Ran.* With and without shortcuts the research interpreter matched on
state, count, requests and bytes at [25,382 pauses][pauses] across three programs. That is more than
the contract asks.

*Planned.* Check [method choices and effects][choices] at the caller's version. Follow the host's
choice of threads. Stop before a move that takes input or asks the binding, as a new mutable object does.

## Milestones

M8, M10 and M11 are milestones of `docs/SPEC.md`: heap and arrays, exceptions and text, modules and the command line.

| Step | Done when |
|---|---|
| *Proved* #3694 | [Each nonempty print][print] gets [one reply][listed]. |
| *Proved* #3517 | [Reads][codec] respect padding. [Decoding][padding] reverses successful encoding for fields that fit. |
| *Proved* #3538, layers 1–2, and #3728 | There is [one kind of global][global]: a type, `Any` unless one is declared, and a value, which may be missing. |
| *Proved* #3538, layers 3–5 | At top level, `x = (g(); f())` [declares the global][layers] after `g()` and before `f()`, also inside a `let` or a nested block. *Ran:* rc2 has [the same order][place]. |
| *Proved* #3540, [versions][rename] | A program's run and its copy, with versions renamed by a strictly increasing map, have [the same interaction][alike] up to that map, if the binding sees only their order. |
| *Planned* #3669, [allocation handles][handles] | The same for the numbers of cells: `1,1,2` may become `4,4,9`. |
| *Planned* replies | Pause after a partial write. Resume with the error and no repeated bytes. |
| *Planned* M8, collection | Grow a vector holding 42 beyond capacity. Collect. Write 7 through the old reference. Read 7 there, 42 in the vector. |
| *Planned* M10, exceptions | Replace 2 above with a box holding 42. Collect after the helper returns. Read 42 and retain the [throw location][trace]. |
| *Planned* M11, input | Run the [two replies][line] through `readline`. In the research definition [`readline` still stops][readline] after the prompt. |
| *Planned* host calls | Repeat the [proved file load][load] in Verne. The caller catches 13 and sees new names only after [`latestworld`][latest]. |
| *Planned* tasks #3022–#3024 | A waiting task keeps its request and [caught box][tasks]. Reproduce the [single owner][owners] in the [two-thread test][tasks]. |
| *Planned* compiled code, RFC 10 | Run the sum with and without it, before and after changing `>`. Same exchanges, same ending. |

[old]: https://github.com/crutcher/verne/blob/e287c9f27/docs/frontier/rfcs/02-the-machine.md#L1-L40
[drivers]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/cli/src/session.rt#L981-L991
[research]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/README.md#L6-L17
[interaction]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/Interaction.antt#L44-L99
[architecture]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/ARCHITECTURE.md#L20-L29
[move]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/Step.antt#L340-L349
[state]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/State.antt#L336-L346
[input]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/State.antt#L277-L282
[sight]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/Meaning.antt#L44-L74
[stop]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/State.antt#L305-L316
[words]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/README.md#L28-L31
[limits]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L189-L206
[split]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/Meaning.antt#L17-L33
[engine]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/Meaning.antt#L120-L148
[host]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/Driven.antt#L25-L32
[agreehost]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/Driven.antt#L267-L294
[compare]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/register/claims.md#L27
[sample]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/README.md#L17-L26
[agree]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/lemmas/Agree.antt#L454-L471
[default]: https://github.com/crutcher/verne/blob/d80328e311/crates/verne/semantics/src/profile.rt#L49-L60
[ask]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/EvalIr.antt#L1882-L1885
[frame]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L95-L111
[call]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L2253-L2278
[resume]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L2216-L2252
[turn]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L2297-L2334
[print]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/process.rt#L1175-L1190
[listed]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/Listed.antt#L19-L31
[trees]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/lower/PROOFS.md?plain=1#L99-L101
[feed]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/Foreign.antt#L415-L428
[alike]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/PROOFS.md?plain=1#L254
[any]: https://github.com/crutcher/verne/blob/a874d97d63/crates/verne/lower/PROOFS.md?plain=1#L125
[tell]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/eval_ir.rt#L2527-L2555
[binary]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/cli/src/session.rt#L842-L847
[listen]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/eval_ir.rt#L4291-L4317
[relay]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/eval_ir.rt#L4689-L4716
[keep]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/binding.rt#L40-L52
[relayed]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Binding.antt#L232-L236
[replacement]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/returning-call/README.md#L26-L41
[again]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/Step.antt#L288-L314
[zero]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/eval_ir.rt#L3596-L3615
[finally]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/src/linearize.rt#L1791-L1811
[caught]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/State.antt#L293-L301
[gc]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/register/claims.md#L39
[roots]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/same-state/README.md#L20-L36
[grant]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/EvalIr.antt#L1372-L1385
[array]: https://github.com/crutcher/verne/blob/e287c9f27/docs/design/arrays.md#L24-L40
[loop]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/loop-compiler/README.md#L151-L159
[lap]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/loop-compiler/README.md#L10-L15
[reuse]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/world-reuse/ROUND2.md#L65-L82
[pauses]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/melt-run/README.md#L24
[padding]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/lemmas/Codec.antt#L324-L333
[codec]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Foreign.antt#L379-L386
[global]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/eval/specs/Process.antt#L57-L68
[rename]: https://github.com/crutcher/verne/blob/4d69d33fc/adr/0010-foreign-call-environment/0008-world-age-renaming.md#L13-L21
[load]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/names/src/Caught.antt#L88-L124
[latest]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L1948
[tasks]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/tasks/README.md#L9-L19
[owners]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/Ownership.antt#L75-L86
[layers]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/lower/specs/Lower.antt#L1279-L1291
[place]: https://github.com/crutcher/verne/blob/4d69d33fc/tests/conformance/run/declare_block_let.jl
[saved]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L2185-L2210
[rec]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L2028-L2032
[halt]: https://github.com/crutcher/verne/blob/e287c9f27/adr/0010-foreign-call-environment/0006-halt-or-run.md#L9-L21
[line]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/needs/proofs/Line.antt#L17-L59
[readline]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/needs/README.md?plain=1#L30
[height]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/Step.antt#L161-L165
[choices]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/world-reuse/README.md#L6-L9
[handles]: https://github.com/crutcher/verne/blob/e287c9f27/adr/0010-foreign-call-environment/0004-allocation.md#L10-L21
[trace]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/needs/proofs/Runs.antt#L30-L42
