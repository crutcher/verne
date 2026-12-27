# Issues worth filing

These are proposed tests and changes. [Round two](ROUND2.md) gives the
evidence and commands. None changes this count.

## 1. Stop the exporter from renaming Julia closures

Two lines, `println(x->x)` then `println(y->y)`, print `#1` and `#3`.
Replaying the saved statements in Julia gives `#3` and `#7`. The exporter
itself creates a closure in Main. It also lowers each source statement
twice. The wrapper check sees neither change.

Start with [the six replays](./replay.ts). Name the helper, save
each lowered statement as bytes **before** executing it, and execute the
lowered statement once. F012 already passes through the real image builder. Try the other five.
Keep a test for a method redefinition warning. Close when all six agree
through the evaluator and no prior match regresses. Reject the encoding
if two statements that shared an object now see different objects.

## 2. Keep Julia's writes during expansion in their original position

`x=0` followed by `while false; x=1; end` warns even though the loop never
runs. In two prompts, `macro m() print(1) end;` then `@m` prints one 1.
The exporter sees two and replay sees none. Runtime writes already replay.

First bracket the macro call between prints of A and B. Log writes with
their statement and phase in a single expansion. Replay only effects
absent from the lowered code. Require A1B, one warning on stderr for
the loop and no duplicate writes after an exception. If expansion mutates
state needed at runtime, stop explicitly until the image carries that state.

## 3. Distinguish an unknown binding field from an absent field

`isdefined(convert(Core.Binding,GlobalRef(Core,:Int)),:partitions)`
returns true in Julia. The model returns false. This makes an old
value look current after a type is replaced. A gap in a binding is
being used as evidence that a field is unset.

Start with this Boolean and the old value in [the reduced session](./world/witness.ts).
Make missing partition history an explicit stop, then expose the chain
from binding events. Close when a current type has no annotation,
an old one has the correct world interval, and both field queries and
display use the same history.

## 4. Make the output destination part of a reproducible Julia test

A single thread still changes tasks during a pipe write. Run
`t=@async print(1)`, `yield()`, `print(istaskdone(t))` on separate lines.
The reference prints `1false` on a pipe and `1true` to a file.
The comparison currently mixes the two.

Record the kind of stream for each observation. Try file capture on both
sides of D0193 and D0203 and retain the pipe runs as controls. Close
when changing the destination alone predicts both task observations in
repeated trials. If equal destinations still disagree, record scheduler
events before attributing the difference. Keep address bytes separate.

## 5. Use the program's Julia edition when parsing a session

In rc2, `typegroup` followed by `end` is a valid empty declaration.
The exporter parses it as a variable and records an undefined name.
Start with `Meta.parseall(s; mod=Main)` in the lowering path and test
both the empty form and DM021's mutually recursive types. Close the
parser bug when both forms lower as declarations under the session's
edition and a module on an older edition still follows its own rules.
Track any later obstacle to exporting the types separately.
