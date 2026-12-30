# Resume from saved loop visits

`playback::replay` takes an evaluator state and a vector of commands.
The newest command comes first in storage. The driver pops from the end,
so the oldest runs first. Each command supplies fuel, a limit on listener
turns and a list of slot writes. Slot numbers start at zero. Writes beyond
the frame have no effect. The last write to a slot wins.

The driver installs the writes and fuel, then calls Verne's `s_listen`
with the refusing foreign binding. A pause for an event counts as a
continuation. The event stays in the trace. A stop ends playback and
returns `false`. After all commands, even for an empty plan, the driver
installs the final writes and fuel and returns `true`.

[The contract](src/lib.rt) connects both outcomes to
[`play` and `patch`](specs/Lib.antt). On success it specifies the entire
final state. On a stop it specifies the Boolean result only. The caller
must establish which commands recover the desired state of a particular
loop.

[The check in the folder above](../README.md#check-it) builds this library and its proofs, in a copy
of the Verne tree that they are pinned to.
