# Small Julia programs, grouped by the promise one can make

From the repository root, run `nice -n 19 bun docs/frontier/rfc02/tasks/programs/run.ts`. Each sample gets a fresh rc1 process with `-O1 --startup-file=no --threads=1`. `JULIA` names the rc1 binary. The driver prints the result of each numbered function and the process status. It bounds the silent wait and sends one signal to each of its two signal probes. Avoid running t009 by itself.

The "Definition" column records what [the definition](../../definition/ARCHITECTURE.md) did on images exported from these programs. The counts are **definition moves** from the initial pending call, taken with the definition at commit `b424be0c5`. Two rows differed from rc1 then, and the definition has been repaired since. With the current one, t001 to t008, t010 and `world` all return what rc1 returns: [compare.py](../../definition/tools/compare.py) ran them from one file. Their move counts have changed a little and were not noted again. t009, t011 and `signal` have not been rerun. The comparison uses the actual function result, which says more than the public end tag. All normal rc1 exits below have status 0.

## Always the same on this profile

Assume the stated inputs, ordinary stacks and no extra outside events. The observations about thread binding describe this build and are unsuitable as portable tests across Julia versions.

| File | rc1 output | Definition |
|---|---|---|
| [t001](same/t001.jl): yield during catch, rethrow a box | `(true, true, 42, true)` | Same at 11,392 |
| [t002](same/t002.jl): inherit, then reset one scope | `(1, 0, 0)` | Same. Was `(1, 1, 0)` at 19,143, before the scope was kept in the task object alone |
| [t003](same/t003.jl): fork the random state | `(true, true, true, false)` | Same at 744. Compares the split word and unchanged parent stream, independent of seed |
| [t004](same/t004.jl): notify with an exception | `((1, false, 0), (true, true))` | Same at 19,455. One waiter notified, still unfinished, none left. The waiter sees the exception with the lock held |
| [t005](same/t005.jl): running id, final binding, sticky bit | `((1, 1, true), (1, 0, false))` | Same. Was `((1, 1, true), (1, 1, false))` at 14,907, before a task gave up its thread at a switch |
| [t006](same/t006.jl): return with blocked and queued children | `(true, false, false)` | Same at 7,675. The tuple is a snapshot at return |
| [t007](same/t007.jl): explicit finite throw | `42` | Same at 92. No native stack limit is probed |
| [t009](same/t009.jl): no notifier | Driver marker `ready`, then silence for 1.5 s until the driver sends SIGKILL | `event` at 2,319. One quiet move leaves it pending. An answer of zero and 471 further quiet moves reach `event` again |
| [t011](same/t011.jl): timer | `42` | Stops at 500 with `unsupported "jl_global_event_loop"` |
| [world](same/world.jl): add a method between construction and start | `(1, 2)` | Same at 6,938. A method definition lowered in advance separates construction from scheduling |

Two more inputs to the t007 image locate a boundary. After ten quiet moves the next statement is `enter`. Injecting `StackOverflowError()` now ends uncaught. After eleven the handler is live. Injecting then and taking eight more quiet moves returns 42. These are controlled choices of the host, separate from the explicit throw in rc1.

## One of these

| File | rc1 observation | Other choices and definition |
|---|---|---|
| [t008](choices/t008.jl): two spawns and a buffered channel | `(1, 2)` | Same at 22,657 on the single worker. With two eligible workers the proposed orders are `(1, 2)` and `(2, 1)`. Each completed put contributes one item. No second worker exists here |
| [signal](choices/signal.jl): file default | `ready` then SIGINT, diagnostic on stderr | Process termination lies outside the Julia throw rule |
| Same file with argument `catch` | `ready` then `child` | The recipient depends on the active task. The driver bounds the probe before the timer expires. The marker alone cannot locate a safepoint. The definition lacks a file signal policy and the timer path. On the t009 image, delivering `InterruptException()` at the first event removes the request and enters a handler with one caught exception |

The signal driver waits 500 ms after the marker. It reports the signal separately from a normal exit and checks the process status for this profile. It does not compare addresses, stack dumps or elapsed time to a Julia result.

## Undefined

The safe boundary is observable. [t010](undefined/t010.jl) tries the public `Base.finalizer` on an immutable value inside a task. rc1 prints `refused`. The definition returns `:refused` at 39,698, so the refusal is defined. Bypassing that guard with `Core.finalizer` would be undefined in rc1. The definition's builtin forwards to the prelude without that guard. There is no rc1 output to compare for that bypass.

A change that another thread makes while a C function waits for the host was `undefined` here before. Now the bytes that a write sends are taken when it asks, and the answer finishes that write without reading anything again ([Wait.answer_finishes](../src/Wait.antt)). Neither an unsafe registration nor a race on plain memory is executed. A wait with no notifier and a missing primitive belong in separate categories above.
