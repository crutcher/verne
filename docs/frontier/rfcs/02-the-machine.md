# RFC 02: What a running program must remember

> **Proposed, second version.** Replaces the [first version][old] (#921).
> [Verne][drivers] at `e287c9f27`. [Research][research] at `c7c9077ca`.
> *Proved* means machine checked. *Ran* reports examples. *Planned* marks work ahead.

## What this decides

*Proved.* After the host accepts `ready>`, a [program][line] waits for
one byte. From there, `abc` followed by a newline gives 3.
A newline alone gives 0. A pause must preserve **both futures**.

An engine runs Julia for a host. At every pause it offers,
the ordinary interpreter must be able to
take over. For every sequence of thread choices, replies and interrupts
the host allows, require the same outstanding requests, ordered exchanges
and ending as uninterrupted execution from the same start.

Require this for every binding, the interface to the outside.
[Verne][interaction] compares exchanges (request or event plus reply),
then the full result, including any refusal.

## What counts as an answer

The [research definition][architecture] takes the program and
Julia's library `Base` as instructions. Fix the rules for types and methods.
One [move][move] takes a [state][state], thread and [input][input] to a
new state. Log thread and input even when nothing arrives.

- **Finished.** The [host sees][sight] a return without its value,
  an exit status or the type name of an uncaught exception.
- **Stopped.** The [definition][stop] lacks a rule, cannot settle a
  type question, encounters undefined behaviour or detects an impossible state.
- **Refused.** The [engine][words] cannot proceed. It cannot declare
  that the definition stopped. Neither case gives a Julia answer.

The [host][architecture] may pause or abandon a run. The definition
imposes no step limit. Julia sees a limit only through an explicit
[input][input]. In [Verne][limits], unsupported work, exhausted fuel
(a statement allowance) and the call depth limit bypass handlers.

*Proved.* [Splitting the log][split] preserves state. An [engine][engine]
maps its state to the definition's, shows the same requests or ending,
and matches each input move plus any extra moves without input.
With one thread and a [host that only answers][host], its request–reply
pairs [form a prefix][agreehost] of the definition's. If the definition
ends, enough steps give the same visible ending.

*Ran.* On an earlier definition an unproved evaluator [matched the checker][compare]
on 1,163 programs. Of [400 sampled Julia tests][sample], 224 matched Julia
1.14.0-rc1 on output and ending. One differed by design, 58 stopped,
three exhausted the test budget and 114 lacked a complete translation.
[Translation is trusted][research]. Agreement with Julia remains unproved.

## Decisions

### Keep both call drivers

*Proved.* [Default recursion and `--machine`][drivers] agree on
[result, shared program state and binding state][agree] for every depth,
fuel and binding model. This covers Verne alone.

Use the explicit stack for pauses. It [saves][saved] each caller's
next instruction, result destination, fuel and [frame][frame]
(local values and the version of definitions it sees). A [call][call]
inherits remaining fuel. The [caller resumes][resume] with its own fuel
and frame and the shared state left by the call.

[Recursion][rec] answers outside requests immediately. A machine [turn][turn]
runs one instruction for one fuel unit or serves a saved request for free.
A binding's [refusal][halt] ends the run permanently.

### Keep each print and its reply

Different writes can both succeed. Each nonempty builtin print sends one
write to the [trace][print]. It always replies `Wrote`, including
when [evaluating syntax trees][tree]. The [driver][tell] forwards all events of a
step in order. The [command-line program][binary] heeds replies, so the
first failure raises `IOError`. The [listener][listen] assumes success
and can pause on an event or turn budget.

*Proved.* [Both drivers][relay] state runs over event replies.
[`keep`][keep] constrains replies and updates private state from event
and reply. [`Relayed`][relayed] says some prefix of replies suffices,
leaving any suffix untouched. Foreign calls still use a model.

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

*Proved.* In a [small model][replacement] a return alone cannot
convey this change. [Verne][frame] stores handlers and exceptions per frame.
Its [special case][zero] accepts only `rethrow()`.

*Planned.* Keep [ordinary instructions][finally] for cleanup. Share
[caught exceptions][caught] across calls in a task (a computation that
can wait and resume). This avoids passing replacements through each return.

### Keep everything the next move can reach

*Proved.* Removing [unreachable objects][gc] without published addresses
preserves the research run's visible behaviour. The [proof][roots]
assumes ordered storage. The retained set must cover future inputs
and everything reachable from retained objects.

*Planned.* Between turns, follow references from code, globals, live tasks,
pending requests and outside values. Preserve storage length while [allocation][grant]
checks it. Give [arrays and memory][array] separate identities. Growth can replace memory.

### Account for skipped moves

*Proved.* On earlier Verne versions [compiled loops][loop] restore
ordinary state at every budget under their entry conditions. In
[`toggle`][lap], replaying only the last lap loses a saved result despite
equal locals and fuel. A [compiled sum][reuse] survives an unrelated method.
Making integer `>` always false changes the sum at 1 to 0.

*Ran.* With and without shortcuts the research interpreter matched on
state, count, requests and bytes at [25,382 pauses][pauses] across three programs.

*Planned.* Check [method choices and effects][choices] at the caller's version.
Log each skipped move. Follow the host's thread choices and split before input.

## Milestones

| Step | Done when |
|---|---|
| *Proved* #3694 | [Each nonempty print][print] gets [one reply][tree]. |
| *Proved* #3517 | [Reads][codec] respect padding. [Decoding][padding] reverses successful encoding for fields that fit. |
| *Proved* #3538, layers 1–2 | A [global][global] can lack a value. Storing into [`Any`][stored] leaves one assignment form. |
| *Planned* before #3379 closes | At top level, [layer 3][layers] declares the global before the right side. Layer 4 [matches rc2][place] in `x = (g(); f())`. Declare after `g()`, before `f()`. |
| *Planned* [versions][rename] and [allocation handles][handles] | Preserve order and equality by strictly increasing renamings. Map `1,1,2` to `4,4,9`. [Verne][interaction] defines only identity. |
| *Planned* replies | Pause after a partial write. Resume with the error and no repeated bytes. |
| *Planned* M8, collection | Grow a vector holding 42 beyond capacity. Collect. Write 7 through the old reference. Read 7 there, 42 in the vector. |
| *Planned* M10, exceptions | Replace 2 above with a box holding 42. Collect after the helper returns. Read 42 and retain the [throw location][trace]. |
| *Planned* M11, input | Run the [two replies][line] through `readline`. Its [example][line] stops after the prompt. |
| *Planned* host calls | Repeat the [proved file load][load] in Verne. The caller catches 13 and sees new names only after [`latestworld`][latest]. |
| *Planned* tasks #3022–#3024 | A waiting task keeps its request and [caught box][tasks]. Reproduce the [single owner][owners] in the [two-thread test][tasks]. |
| *Planned* second engine | Switch back at every turn of the sum. Match ordinary state before and after changing `>`. |

[old]: https://github.com/crutcher/verne/blob/e287c9f27/docs/frontier/rfcs/02-the-machine.md#L1-L40
[drivers]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/cli/src/session.rt#L981-L991
[research]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/README.md#L6-L17
[interaction]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Interaction.antt#L12-L53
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
[agree]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/lemmas/Agree.antt#L458-L472
[frame]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L95-L111
[call]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L2253-L2278
[resume]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L2216-L2252
[turn]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L2297-L2334
[print]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/process.rt#L1175-L1190
[tree]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/src/eval.rt#L67-L83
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
[grant]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L1304-L1325
[array]: https://github.com/crutcher/verne/blob/e287c9f27/docs/design/arrays.md#L24-L40
[loop]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/loop-compiler/README.md#L151-L159
[lap]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/loop-compiler/README.md#L10-L15
[reuse]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/world-reuse/ROUND2.md#L65-L82
[pauses]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/melt-run/README.md#L24
[padding]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/lemmas/Codec.antt#L324-L333
[codec]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Foreign.antt#L379-L386
[global]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Eval.antt#L63-L67
[stored]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Reflect.antt#L564-L574
[rename]: https://github.com/crutcher/verne/blob/e287c9f27/adr/0010-foreign-call-environment/0008-world-age-renaming.md#L3-L21
[load]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/names/src/Caught.antt#L88-L124
[latest]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L1948
[tasks]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/tasks/README.md#L9-L19
[owners]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/Ownership.antt#L75-L86
[layers]: https://github.com/crutcher/verne/issues/3696#issuecomment-8203126727
[place]: https://github.com/crutcher/verne/issues/3538#issuecomment-8201915033
[saved]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L2185-L2210
[rec]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L2028-L2032
[halt]: https://github.com/crutcher/verne/blob/e287c9f27/adr/0010-foreign-call-environment/0006-halt-or-run.md#L9-L21
[line]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/needs/proofs/Line.antt#L17-L59
[height]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/definition/src/Step.antt#L161-L165
[choices]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/world-reuse/README.md#L6-L9
[handles]: https://github.com/crutcher/verne/blob/e287c9f27/adr/0010-foreign-call-environment/0004-allocation.md#L10-L21
[trace]: https://github.com/crutcher/verne/blob/c7c9077ca/docs/frontier/rfc02/needs/proofs/Runs.antt#L30-L42
