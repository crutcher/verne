# Checking a boot in pieces

This is an AnTT project, a checkpoint exporter and two Julia experiments. Start with
[the report](REPORT.md). The examples use the existing loader. Nothing
here captures or boots a distribution.

## Reproduce

Run these from `docs/frontier/rfc02/round-1227/boot-in-pieces`. Keep the symlinks in `cold/src`. They give the
unmodified files under `docs/frontier/rfc02/boot-load` their usual module
names. Both project files use the local Rattle checkout. On another machine,
adjust the absolute mounts in both files and in the definition project.

```sh
A=antt
nice -n 19 timeout 114s "$A" check -j 2 --process-memory 4GiB --no-cache src
```

For a quick check of just the second half of the include, use
`nice -n 19 timeout 114s "$A" check -j 2 --process-memory 4GiB src/Snapshot.antt`.
This command allows the checker's ordinary cache. The whole-project command
above checks the imports again.

The disk experiment uses Bun and a writable scratch directory. Set
`EVAL_WORK` to that directory if the environment has not set it.

```sh
nice -n 19 timeout -k 2s 270s bun roundtrip.ts
```

[roundtrip.ts](roundtrip.ts) writes a fresh project and prints its location.
Inspect the statements in `src/Start.antt`, `src/Resume.antt` and `src/Link.antt`
there. `Start` names the two prefixes. The script asks `antt nf` to print their
full cursors. It shortens module names and writes data terms in `Saved`.
`Resume` imports those terms without the prefixes. A new process checks
each suffix against its expected final cursor. The last process checks
everything from source, including the equations between the prefix outputs
and decoded data. The two verdicts use `--no-cache`. Printing can use the
ordinary cache because the final equations check its output again.

The exporter handles only this example. It assumes the current spelling
of qualified names and uses the default output limit of the printer.
An exit on a truncated term stops the experiment. It leaves its small
project in scratch. No general serialization theorem follows.

Use fresh, single-threaded processes with the release's default front end.
The scripts use the installed Julia source and temporary process state only.
Each exits with an assertion failure if an expected observation is absent.

```sh
set -eu
for v in rc1 rc2; do
    j=/opt/julia-1.14.0-$v/bin/julia
    nice -n 19 timeout 45s "$j" -O1 --startup-file=no --threads=1 again.jl
    nice -n 19 timeout 45s "$j" -O1 --startup-file=no --threads=1 again.jl --switch
    nice -n 19 timeout 45s "$j" -O1 --startup-file=no --threads=1 top.jl
done
```

[again.jl](again.jl) takes the same documented method in both processes.
It dispatches `Core.@doc` to the early handler for one call to the flisp lowerer.
It restores the handler in a `finally` block. The returned thunk installs a
method in a private module and adds a single node to the empty pending list.
The late handler processes that very list. The log should show two calls to
the nested macro, one during lowering and one during registration. It should
show no call while executing the thunk. The switch changes only the second
macro result from false to a metadata expression.

[top.jl](top.jl) gives a private module the compiler's convention for property
access. It binds `getproperty` to `Core.getfield`. A buffer has a physical
size of 11 and reports a logical size of 7 via a method of `Base.getproperty`.
The two thunks refer to different functions. No global default top module
is changed by either experiment. Both tests mark only their private module.

## Which proof to use

* [Cut](src/Cut.antt) is for fixed replay. `tick` calls `cold.Loader.one`.
  Its wrapper retains the waiting task maps that `walk` threads privately.
  `one_form` relates one iteration to the original recursion. `agrees` lifts
  that to the whole list, including the first failed form. `cut` composes
  runs. `resume` combines the two results. A cut is between two `Form` values.
  A single form may already contain a whole included file or several actions.
* [Snapshot](src/Snapshot.antt) writes down the two endpoints of a suffix.
  It uses the definition's small `LengthImage` and reuses its existing string as
  a virtual file name. Only the tasks, exit value, waiting stack and counters
  need new terms. `middle` contains the parent's actual waiting frame and
  request. At `final`, slot 1 of the parent's statement results holds the child's
  7. The parent has returned its own integer. `suffix` does not need the prefix.
* [Caller](src/Caller.antt) supplies the two prefix forms and checks `save`.
  `linked` composes that equation with `Snapshot.suffix`. In
  `impossible_restart`, the suffix is fixed. Any restart function given just
  the original result would have to send equal arguments to different answers.
  Access to the original prefix to rerun it would be extra information.
* [Shared](src/Shared.antt) uses the definition's global variable rows.
  `quiet_ok` and `write_ok` construct certificates. `cannot_reuse` rules out the
  ordinary certificate for the writing supplier. A later Julia global lookup
  distinguishes them even though the immediate answers coincide.
* [Top](src/Top.antt) compares two different requests and two equal replay
  cursors. [Late](src/Late.antt) isolates two foreign calls at their evaluated
  arguments. The claims end at those interfaces.

## Extending replay to a source claim

[Supply](src/Supply.antt) gives a specification for the handoff. Supply an
independent function `ask h c` and pin its initial inputs. The source implementation
of that function is the open part. The following are design requirements for it.

1. Put the file trees and positions, pending returns, applicable hooks, host
   flags, and relevant input and output history in `h`. The loader cursor `c`
   carries the shared Julia state. Use the real scope and world for each
   expansion. Treat compiler and host actions as transitions. Reject an
   unsupported operation with `missing`. Reserve `eof` for a completed root.
2. For each form the independent supplier issues the next private state, the
   post-expansion Julia state and the form. A `plain` entry needs identity on
   the shared state. A `changed` entry names the new state. In either case
   `Links` requires equality of the entire response at the actual input. An
   outside program may guess that equality. AnTT must check its proof.
3. The supplier has to justify even the code, inputs and host replies embedded
   inside a form. For a callback reached partway through execution it could
   simulate up to the request, check its operands and the reply there, and
   track host effects. A more efficient design could expose that point as a
   new transition. The present theorem cannot insert a new effect in the
   middle of a form. Such a split needs a new agreement proof.
4. `segment` replaces a certified prefix for any remaining form budget.
   `Receipt` names both endpoints. `glue` composes receipts using the exact
   intermediate cursor and supplier state. `finish` requires EOF and a
   successful result with an empty waiting stack. `promote` specializes to
   a tape of plain forms and relates it to `cold.Loader.load`.

The theorem counts only the loader's moves. Put costs of producing forms
in the private state if they matter. Its conclusion includes only effects
represented in the two states. It does not include the diagnostic trace.
A supplier that unconditionally echoes a capture, drops host effects or
declares EOF too early is a specification of a different computation.
No theorem here validates the supplier against Julia.

## A larger experiment to run separately

Use the same source revision, seed, profile, tape and per-form fuel on both
sides. Extend the exporter to a small captured include such as `coreio.jl`.
Generate terms for changed objects and refer to unchanged tables by name,
as in `Snapshot.middle`. A printer that changes an object identity must
still establish the endpoint equation or supply a separate preservation
theorem. Test the two tiny callers again. The expected counts are two
forms and two moves at the cut, three forms and four moves at the end.

Next cut before the `closing` of `essentials.jl` and after it. Measure peak
memory separately for evaluation, printing, checking each piece and linking.
Check the saved tree and text at line 408 through all cuts. Compare requests
and outputs separately. They do not follow from equality of the final
`Result`. If exact equality fails, locate the first differing field before
increasing the file count. If a fresh kernel has to keep the entire proof
history live to link, this experiment has identified a separate space
problem. A mathematical cut alone makes no memory guarantee.
