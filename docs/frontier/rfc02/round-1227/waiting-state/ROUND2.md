# Two different imports become the same waiting task

**Proved.** When the definition asks to print a warning, the **entire
machine state** can lose the distinction between `using` and `import`.
**Ran.** That one bit decides whether Julia accepts a method.
**Guess.** My first report was too timid. Keeping only a reply cursor alongside
the current state still loses which call to finish.

## A bit we cannot recover

**Ran.** Julia's rc1 test at `test/worlds.jl:653–664` passed unchanged.
It imports a name with `false` and upgrades it with `true`. In
[import.jl](./second/import.jl) I called
`Core._import(dst, src, :late, :late, flag)` **before** declaring
`function late end` in the source. Each row started a fresh process.
Julia 1.14.0-rc1 and rc2 agreed.

| Flag | Warning on stderr | Then define `late() = 42` in the destination |
|---|---|---|
| `false` (`using`) | Same 97 bytes | `ErrorException`. Explicit import required. |
| `true` (`import`) | Same 97 bytes | Accepted. Calling it in the source returns 42. |

**Proved** in [Witness.antt](./second/Witness.antt), `erased`,
`cannot_decode`, `lost`. Start with the builtin itself, the same exported
image and just that flag changed. After one move the states are equal.
No function of that state can return the right flag for both. Every reply
stops with “a task without a frame”. **Read.** A first call starts with
an empty stack (`Run.antt:21–34`).

## With a caller the warning can repeat forever

**Ran.** Give both modules their own `x`. Direct import, the test's
`Base.invoke_in_world` path, `Core.invokelatest` and plain
`Core._import(args...)` each warn once and return 2 on both releases.

**Proved.** In the definition the direct call returns 2. On the other
three, one quiet move asks to write the warning. Every answer restores
exactly the state **before** that move. For any finite list of replies,
alternating these moves records one warning per reply and ends back there
(`direct`, `in_world`, `latest`, `splat`, `forever`). The stack stays put.

**Ran.** I wrote [the kill conditions](./KILL.md) first. A helper
given the claim without my reasoning spotted the forwarded call.
No numeric reply here pushed a frame. That question remains open.
The assumption that a reply consumes a write fails even on one thread.

**Read.** The firm rule in `definition/SHAPES.md:24` says to remember only
the request. When a pending call asks, `waiting q` replaces the call.
A reply retries the outer statement, which queues the call again
(`Step.antt:195–213,301–308`, `Calls.antt:348–354,446–449,488`). The
pause law still holds. Resuming faithfully repeats the mistake
(`Meaning.antt:25–31`).

## What to change

**Proved.** My adapter saves the asking action. It retries a pending call
with its arguments and world in the **current** state. All four programs
finish for every answer (`four`). Both first calls install the right
binding. Probing their final definitions with `generic_row` twice gives
an error or the same function, respectively (`two`). Only Julia runs the
added method. For the prompt write in unchanged `needs/programs/line.jl`,
every numeric reply gives the same whole state with and without the
adapter (`stream`). This covers adjacent moves on thread zero. Export and
device I/O are outside the proof.

**Ran.** The exporter's `--alone` reports empty stderr for all four calls.
All four warnings appear on the exporter's own stderr. The runner checks
the streams separately.

**Guess.** Eliminate replay for writes. Save the pending binding edits
or how to return the byte count as plain data. Prove that one answer
finishes the write once without pushing a frame. Then reserve one move
before sending bytes. Try changing a binding while the write waits.

Source paths start at `docs/frontier/rfc02/`. Bare AnTT filenames refer to
`definition/src/`. **Ran.** All 29 witness declarations checked from source
without holes. Repeat from the worktree root.

```sh
nice -n 19 taskset -c 17 timeout -k 2s 275s bun docs/frontier/rfc02/round-1227/waiting-state/second/run.ts
```
