# Stopping between Julia moves

These small checks go with [the report](REPORT.md). They use the
machine in [the definition](../../definition). They leave
the machine and the boot loader unchanged.

## Reproduce

Use the supplied worktree. Run the following commands from `docs/frontier/rfc02/round-1227/waiting-state`.
The two project files use the Rattle checkout at the path given in the desk
instructions. The `julia` mount needs the definition's supplied
`antt-project.json`. The `cold` mount exposes the original boot loader
through three relative symbolic links. No copy of its logic is maintained
here.

```sh
ANTT=antt
nice -n 19 timeout 110s "$ANTT" check --no-cache -j 2 --process-memory 4GiB src

export OPENBLAS_NUM_THREADS=1
for v in rc1 rc2; do
    JULIA=/opt/julia-1.14.0-$v/bin/julia
    for file in window.jl task.jl; do
        nice -n 19 timeout 30s "$JULIA" -O1 --startup-file=no --threads=1 "$file"
    done
done
```

AnTT checks each declaration. In particular, a `refl` at an equation of
closed terms asks the checker to reduce both sides to the same value.
The general results use induction. There are no assumed theorems about
Julia matching the definition.

[window.jl](window.jl) prints the three observations, then header identity
and the identities of both backing stores relative to the original. The last
line gives the two offsets and the assigned bit of slot 8. To omit the
diagnostics, pass `-e "$(sed -n '2,6p' window.jl)"` in place of the filename.

[task.jl](task.jl) loads [cleanup.jl](cleanup.jl) through the runtime entry
used in the model. Two unbuffered channels order the observations on a
single thread. The caller and the observer are different Julia tasks.
A wait here is a Julia operation. A driver cut would simply stop taking
steps, including steps of the observer.

## Where to look

* [Loader](src/Loader.antt) builds one form for `cold.Loader.load`. The
  eight moves are request A, answer A, request B, answer B, request f,
  return from f, answer f, return from the caller. The two write replies
  are ignored by `jl_uv_putb`. The five-move prefix ends with a request for
  f, whose name is byte 102. At six the loader has already replaced the
  task map. Its `Result` has no script cursor or pending file result.
  The input forms still distinguish the files. Starting over could repeat
  previously answered requests.
* The same module's `split_short` and `split_long` use the separate opening
  and closing forms. The script follows the four questions in
  [generate.ts](../../boot-load/generate.ts#L194-L209).
  The generator uses an empty script for its unsplit forms. Both examples
  here are hand-built, outside the captured boot run. Fuel resets at each
  form. Nine per form suffices for twelve moves over three forms.
* [Files](src/Files.antt) compares two ways of sending a file. The payload is
  the code object at 20, whose one statement returns 37. The file body
  at 10 returns object 20. The boot path sends 20 as the final value.
  The frame path sends 10 as the code to enter. `exchanges` checks every
  request and reply on that path. The small scripted host assumes those
  requests. A general host must validate them. The code arm in
  [Calls](../../definition/src/Calls.antt#L227-L238) goes
  straight to `thunk_in`. It bypasses the ordinary request check in
  [Outside](../../definition/src/Outside.antt#L150-L159).
  Bind the reply to the pending module and path before entering the frame.
* [History](src/History.antt) injects an exception at a specific statement.
  The file catches a replacement, pops to the saved depth and returns the
  code object. The test inspects the waiting caller's statement values and
  the live exception record, then rethrows. It covers a hand-written
  control path. The two-task Julia example adds real lowering, growth and
  cleanup, outside this theorem.
* [Order](src/Order.antt) starts two worker threads by hand. One task
  evaluates a thunk. The other has already asked to write a byte.
  `actual` checks the task records used for the conflict test. The stored
  states and conversations after both moves agree. A depth check can
  separate those moves. The example makes no claim that the regular boot
  sequence creates two threads.

## What to carry across a cut

[Budget](src/Budget.antt) takes a pure rule from cursor and public
`Sight` to thread, input and next cursor. The rule may depend on earlier
answers and switches through the cursor. It never receives the allowance.
A fixed input log with a position works. A live implementation can consume
a replay record, or arrange for the next answer without exposing its
effects before admission. For a blocking read that consumes data, this
requires reserving a move that can accept the answer or retaining it in the
host. The proof makes no promise of atomicity across a process crash.

A segment in the proof carries its accepted log and final cursor. Its state
is `Meaning.run` on that log. An implementation already has this state.
It can track a count and stream answers without retaining the past log,
provided the cursor holds all history the host needs. The terminal state
takes priority. Otherwise spending all fuel means a fuel cut. Stopping
with fuel left means the proposed successor exceeded the other bound.
The resumption law compares runs. It does not require a command line to
offer resumption.

[Cost](src/Cost.antt) measures the largest demand at any successor. The
empty segment costs zero. For the depth policy the starting state must
fit separately. `replay` shows the segment fits its original bounds, and
that its exact length and any sufficient peak reproduce the segment.
`exact` uses `extend` for sufficiency and the cost of a prefix for
necessity. It applies only to a segment produced from the given start and
policy. A shortcut also owes the expanded ordered moves, the resulting
state and the cursor advance. If its cost does not fit, interpret to the
first refused move.

The count is of semantic moves. It includes scheduled moves that leave
the state unchanged. It bounds neither native work inside a move nor
physical stack or heap use. The transcript is `Meaning.talk`. The theorem
`bytes_prefix` projects it through a fixed output rule with its own state.
A diagnostic or extra flush on a cut is outside that theorem. Actual bytes
require a consistent interpretation of partial writes and replies. A
collector would also need roots for suspended work and future referenced
inputs. The proofs here do not validate a collector, scheduler fairness,
the translation of a source file, or a replacement for all boot actions.
