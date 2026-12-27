# Finish the operation that asked

**Proved.** One move suffices to acknowledge any pending
write, even at the stack limit. The answer records exactly one exchange.
It preserves the thread and stack depth. A continuing task delivers a
value and advances a valid caller by one statement. An immediate second answer
on that thread records nothing. This holds even for a reply that
stops the run ([Writes.antt](../../definition/src/Writes.antt),
`write_once`). This is a law of the machine. A device can still fail.

**Read.** The task saves one plain value, `Pending`. Its public part is
the question. The rest says how to finish. A read remembers its destination.
A write remembers whether to return nothing, return a count or install
an import. **No host operation replays a statement.** A file can supply
code to run. The boot loader sends an already computed value under a
separate tag, even if that value is code. Writes take their bytes when
they ask. A change to the buffer during a wait no longer triggers a reread.

Paths below start at `docs/frontier/rfc02/`. Bare AnTT filenames are in
`definition/src/`. See `State.antt:192–236`, `Outside.antt:49–113`,
`Calls.antt:227–237,346–354`, `Step.antt:207–213`.

**Ran.** At `458d13f7e`, 19 of 438 rows asked directly. Today **20 of
those 438** do. **Read.** `_import` gained a warning (old `Calls.antt:339`).
Six of seven new rows also ask. That makes **26 of 445** now, including
six writers. One shape serves all of them and the private event hook
(`Outside.antt:131–189`). Count at the move that actually asks. A row
that forwards to arbitrary Julia code does not itself ask.

## The loader can stop between any two moves

**Proved.** For any forms and initial state, resume a cut with `b` more
moves per form after starting with `a`. The result equals starting with
`a + b`, including every trace row. **Every non-cut result stays identical**
at every larger limit, including failures. A cut saves the next input,
commands and suspended callers. Only taking a move consumes the input.
See [Loader.antt](../../boot-load/Loader.antt)
`paused` and `stable`. The definition's pause, transcript and ending
laws still check (`Meaning.antt:30–36,172`, `Driven.antt:179–209`).

**Proved.** [Cuts.antt](../../boot-load/Cuts.antt)
checks the old failure. One move leaves the first acknowledgement due.
Six leave the exact file value due. Eight return it, for every value.
A split include cuts at three and completes at nine per form. An early
return cannot silently skip a scripted file. A Julia exception survives.

## What nearly broke it

**Ran.** Both Julia release candidates warn once and return 2 on all
four import paths. Both flags warn identically. One rejects a method
and the other lets it return 42. Writing byte 65 to an IOStream returns
**1**. I fixed `ios_putc` to return the count. **Proved.**
[Imports.antt](./third/Imports.antt) checks the transcripts, bindings,
permission to extend and the `ready>` loop reading `abc` and a newline.
The two waiting states now provably differ (`retained`). Only Julia
runs the extra method.

An independent reviewer spotted a race. **Read.** Julia holds a lock
across the warning and edit (rc1 `src/module.c:1511–1552`). **Proved.** The
repair stops as unsupported if the world advanced before a pending edit.
A warning with no edit still finishes (`changed`, `no_edit`).
**Guess.** Next, model the lock across both moves.
The current guard can stop for an unrelated definition.

**Ran.** Both uncached checks passed without holes. The definition had
6,839 declarations in 60 modules. The loader and regression project had
2,113 in 11. I did not capture a full boot. **No lines changed** in
`Loading.antt` or `Globals.antt`. The [reproduction notes](./third/README.md)
list companion proofs and state mirrors that still need porting.
Run from the worktree root.

```sh
nice -n 19 taskset -c 17 bun docs/frontier/rfc02/round-1227/waiting-state/third/run.ts
```
