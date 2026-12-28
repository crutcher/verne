# The shapes: what a running Julia program is

The state is in [src/State.antt](src/State.antt), 300 lines; the moves are in [src/Step.antt](src/Step.antt), and `./check.sh` checks it all in seconds. This page says why it looks like that, and what lost. **Firm** means that I'd defend it.

**One move** advances one thread by one statement. All shared effects go through nine verbs. The new verb, `publish`, records a serial or base address in the state. It needs no host request.

| | The shape | Why, and what lost | |
|---|---|---|---|
| **Value** | `bits`, `struct`, `ref`, `item`, `ptr`, `placed`, `sym`, `typ`, `def` | A placed integer has a type, place and byte offset. It can equal a plain integer. Immutable values compare field by field and strings by their bytes. | trial |
| **Object** | `{ type, at, bytes, cells }` | A new object has no address. Publishing one changes only `at` and the shared address supply. A cell can hold an entire value. | trial |
| **The type stands in the reference** | `ref T name` | So dispatch reads no memory | firm |
| **A `Memory` over somebody else's bytes** | A small object of the prelude's type `Window`: a pointer and a count. The program sees it as a `Memory{T}` | `unsafe_wrap`, a buffer over a `String`. Each access to an element has two cases, a cell or a window. If the bytes below are cells of the same type, the window hands out those cells. *Lost:* the `String`'s own object seen at another type, which was simpler, and wrong for two windows on one buffer | firm |
| **An object's name** | `made task n`: the `n`th object that this task made. A task is an object, so a child is named by its parent and a count | Two tasks can't pick the same name, so two allocations commute with no invariant. *Lost:* the heap's length (any two allocations clash); an address as the name (needs "the stretches are apart" everywhere, and a task that runs out of addresses couldn't allocate) | firm |
| **Pointer** | `ptr T place offset` | The place survives conversion to a machine integer and back, even outside the object. A place may also name symbol letters, a layout or a C entry. | trial |
| **Public numbers** | `State.serial` counts first identity questions. `State.room` supplies aligned bases in question order. | `numbers` remembers serials. Heap addresses live on objects. `sites` remembers other addresses. Revealing an address pins the object for future numerical lookups. | trial |
| **Types** | Terms: a declaration's number and parameters. `super`, field types and layouts are *computed* from the declaration | Asking about a type makes nothing and writes nothing. rc1 itself now makes struct types whole, in one call (`jl_resolve_typegroup`). *Lost:* types as objects: every question would read the heap | firm |
| **Definitions, worlds** | One list of events that only grows: a method added, a name given a meaning, a `using`. **World `w` is the first `w` events** | "A definition can't change an older world" then holds by itself, with no ranges to keep right. For the few programs that ask, the range of a binding is said as the one world that they asked about, which is right and narrower than rc1's. *Lost:* ranges on each entry, as in C: an engine's index | firm |
| **What a question may write** | Nothing: no interned type, dispatch cache, method instance, or looked-up binding is in the state | Two calls commute. *They clash with a definition* made meanwhile by another task: any definition, for simplicity. One exception: the prelude keeps the code that a generated function made, so two first calls of one clash | firm |
| **Global** | A name means a constant, or an object with one cell | A global is read and written with the same verbs as any object | firm |
| **Frame** | body, place, slots, statement values, static parameters, handlers, world; the method and the types that it was called with, for stack traces; and what comes `afterwards`, if it came in between two statements. The body stands in it whole | No store of code, no identity for code; a thunk from `eval` needs no home. An engine shares it. *Lost:* a number into a code store | firm |
| **Return** | A caller stands at its statement; the callee's value goes where that statement puts it. No "what to do next" is stored, but for a call that came in between, such as a finalizer's | Some of rc1's C functions call back into Julia: splatting an iterator, `modifyfield!`, a generator, a task's first call, the wait for events, exit hooks and finalizers. Each is a dozen lines of *Julia* here, in [a prelude of ours](prelude/Prelude.jl): ordinary code with ordinary frames. *Lost:* a stack of continuations: a second kind of frame in every theorem | firm |
| **Finalizer, weak reference** | Not in the state. The prelude keeps one list of them, as ordinary objects. The definition never collects, so they run when `finalize` or the program's end asks. That the collector ran one earlier, or emptied a `WeakRef`, is something that *happens*, so it's an input from outside: the task runs the prelude's `on_event` between two statements, and goes on | An engine that collects reports such an event only when nothing can reach the object. *Lost:* collection as a move of the definition: then every program's meaning would depend on when it runs | firm |
| **Task** | frames, what it does next (its statement, a pending call, or waiting for an answer), exceptions being handled. The task object holds the live scope. Handlers save the scope to restore. Separate hidden cells track stack state and thread binding. Its private name counter stands apart, as a *maker*, since a lane of a loop could be one too. What `Base` sees of it (`result`, `_state`, random numbers) are cells of its object | `Base`'s own scheduler is Julia code over a switch, so no scheduler is defined here | firm |
| **Request** | Plain data out, plain data in. A waiting task keeps a `Pending`: the question, and what is left to do with the answer, such as where the bytes that come in go. One operation asks once. Its answer can give a value or enter a lowered statement. The original frame waits for that statement to return or throw | The host sees the question only. *Lost:* the rule that the statement runs again. Then nothing had to be remembered but the request, but an import that warns forgot that it had been told (crutcher/verne#3153). *Also lost:* a stored continuation, which is a function | firm |
| **Ending** | `returned v` (the first call came back), `exits n`, `uncaught e`, or `stops why`: *unsupported* (we haven't defined it), *gave up* (a question about types), *undefined* (the program did what Julia leaves open), *impossible* (an image, the host or this definition is wrong) | `Stop` isn't a value and no function makes one of it, so no handler can receive it. **Limits aren't here:** whoever drives the step counts, and may stop. The definition has a few bounds of its own, all far out, such as types nested 1,000 deep; there it stops as unsupported or gave up | firm |

## Two questions that this settles

**A limit that a program can catch?** Take `f(n) = f(n+1) + 1` and `try f(0) catch e; "deep" end`. *Limits outside:* the run is cut, says "too deep", and prints nothing. *A limit as an input:* the host throws `StackOverflowError` into the task at move `k`; the log holds `k`; the program prints "deep"; any engine with that log prints it too. The second needs one input, "throw this into that task", and Ctrl-C needs the same one. **So both exist, and which one a host uses is the host's policy.** The default is to stop.

**Do two steps commute?** See `Verbs.clash` for the conservative test and `Moves.moves` for the other premises. Publication conflicts with every touch. A maker count still matters for the exact state of a loop ([LANES.md](LANES.md)).

## What an engine can rely on

- **Observable:** the requests in order, and how the run ended, without the value: `End` in `src/Meaning.antt`. An engine may represent all the rest as it likes.
- A `Memory` of plain data starts as zero bytes, not as garbage; of a union of plain types that is its first member. A field that `new` left out is a `gap` if it could be undefined in Julia, and zero bytes if it's plain data.
- `intrinsics` ([src/Names.antt](src/Names.antt)) is in rc1's order: an intrinsic's bits are its place there.
- In doubt, stop with a `Stop`. Never return a plausible value.

## Changed since the first version (11:46 UTC on 2026-12-25)

- `State.makers` holds the private counters. `State.room` starts the next free range. `Task.doing` says what a task does next.
- `Place.native` is now `entry`. `Ending.returned`. `Input` is what one move may get from outside: nothing, an answer, an exception to throw, or an event that the prelude handles between two statements (`happens`).
- `Kind.boxed`: an immutable struct that contains itself. rc1 always keeps it behind a pointer, and the layout of everything around it depends on that.
- Finalizers left the task: they are the prelude's own data. A task's first call is the prelude's `start_task(t)`, which never comes back, so only the main task's stack can empty.
- Code that a program makes (`eval`, a method definition, a generator's `CodeInfo`) is an object like any other, and is read once, when it's used ([src/Code.antt](src/Code.antt)). Changing the object later changes nothing.
- `Obj { type, at, bytes, cells }`: how many bytes of addresses it takes. `Method.table`: `@overlay` methods, which only a compiler that asks for its own table sees.
- `Frame.method`, `Frame.called`, `Frame.afterwards`; `Caught.trace` is a list of `Spot`s, a place with its method and types; `Thread.number`.
- `Stop.impossible`, apart from `undefined`: the program isn't blamed for a mistake of ours.
- `ELSEWHERE`: an image that is only a part of `Base` says so. A name that it lacks, or a method that stands there without its code, ends the run as unsupported; before, it counted as something that doesn't exist.
- `NOWHERE`: an image says of a name that code mentions and that means nothing in `Main` that it's imported from there. Any other name that isn't found in a module that uses `Base` ends the run as unsupported.
- `Engine` has a view of its own, `shows`, and a proof `seen` that this is what the host would see of the state that it stands for. A task's object has a fourth cell that no program sees: whether it runs a generator.
