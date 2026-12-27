# How the parts fit together

```
      your program                    Base, Julia's parser, its lowerer, its inference
           │                                  (Julia code: one file, the image)
           └──────────────┬───────────────────────────┘
                          ▼   all of it is input: declarations, definitions, objects
  ┌────────────────── THE DEFINITION ──────────────────┐   a request, plain data   ┌───────────────────┐
  │                                                    │ ────────────────────────▶ │ THE HOST          │
  │   State ── move (which thread, what input) ─▶ State │                           │ files, clock, C   │
  │                                                    │ ◀──────────────────────── │ the log of inputs │
  │   ends: returned · exits · uncaught · stops        │   an input, in the log    │ limits            │
  └────────────────────────────────────────────────────┘                           └───────────────────┘
        ▲ decode              ▲ decode              ▲ decode                                 │
  ┌─────┴──────┐       ┌──────┴───────┐      ┌──────┴───────┐        "stop, no room" ◀───────┘
  │ the kernel │       │ block engine │      │ lanes, a GPU │
  └────────────┘       └──────────────┘      └──────────────┘
```

1. **A running program is a value:** objects, tasks and definitions as plain data. One *move* does a thread's next statement whole. Only a call takes more: a move to go in, and then the callee's own ([an example](src/Step.antt), first page).
2. **`Base` is input.** So are Julia's parser, lowerer and inference: they are Julia code in the image, and run like yours.
3. **What is left of Julia's C code is a table of primitives,** each a small program over nine verbs (read a cell, write one, make an object, ask for a definition, …). So what a primitive touches can be read off, and a theorem is proved once and not for each.
4. **Where C calls back into Julia** (splatting an iterator, a generator, a task's first call, finalizers) we use [our own Julia prelude](prelude/Prelude.jl) with ordinary frames.
5. **Questions about types and methods go to a judge** that answers yes, no, or "can't tell". "Can't tell" ends the run, and is never read as "no".
6. **The outside is one door:** a task waits with a request, and the answer is an input. A run is its start and its log, the same on every engine.
7. **An engine is anything with a `decode` into this state and two proofs:** its steps are moves, and what it shows the host is what the host would see of that state. Then what it said is a beginning of what the program says; if it ends, it ends as the program does (a value that came back, or was thrown, isn't compared, only the exception's type); and with room enough it ends. Proved once for all engines, so far for programs with one thread, with a host that only answers. This says nothing about who does the work: an engine that only notes its inputs, and lets `decode` run them, passes too.
8. **Limits belong to the host.** The definition counts nothing. A host that runs out of room stops the run, and no program can catch that. If the program is to see it, as Julia's `StackOverflowError`, the host throws it in as an input, and the log says so.
9. **"Not supported", "can't tell", "undefined" and "this can't happen" are ways to end,** apart from Julia's exceptions: they are no values, so no handler gets one, and no plausible value stands in for them.
10. **Two threads' moves can change places** if they touch nothing in common, neither ends the run, and not both ask the host. And a loop's iterations can run as lanes that take turns, and end in the same state, names and addresses included. Both are proved for whole moves. **But no program has two threads yet:** a run begins with one, and nothing starts another, where rc1 has two. The first of the two theorems has met one state with two threads, put together by hand ([src/TwoThreads.antt](src/TwoThreads.antt)).

## The two decisions that I'm least sure of

**Values are trees, and only raw pointers see bytes.** So a proof about a struct's field, or an array's element, never meets a layout. The price: `unsafe_load`, `reinterpret`, `BigFloat` and buffers go through a layer of 550 lines from cells to bytes and back, and that is where both red teams found most of their holes. *The other way:* memory is bytes, as in C. That layer goes, and every field read in every proof goes through a layout. Going back later means a new state and new proofs, so this is the one to talk about.

**Which method runs is rc1's own rule, followed case by case.** Of the last 63,000 questions it answers one otherwise than rc1, and can't tell in 124. But that's so only since the last morning: until then all questions came from `Base`'s own signatures, and new shapes of question, such as tuples made from two variables, showed 3 wrong answers in 100. They also showed that rc1 contradicts itself in places, where we don't follow it. And nobody can say what the rule *means*: a reader who went through all of the definition could follow each of its lines and still not say which of two signatures wins. *The other way:* an order that one can state in a sentence, and a stop where rc1 disagrees with it. Then the definition is shorter and explains something, and some programs stop.

## How to read it

Somebody who had never seen it read all of it and estimated the hours. **Two days are enough for the core:** this page, SHAPES, then `State`, `Lists`, `Maps` (its first page), `Verbs`, `Rows`, `Types`, `Step`, `Run`, `Calls`, in this order: about 14 hours. The rows of the table are another two or three days, to be looked up rather than read. `Choice` and `Specific`, which method wins, took eleven hours by themselves when they were a third shorter: read them only if you doubt an answer. Everything written by hand is about seven days.

Two things belong to the definition and stand elsewhere: Rattle's library for floats, and [tools/export.jl](tools/export.jl), which turns rc1's `Base` into the declarations and events of an image.

Where to read on: [SHAPES.md](SHAPES.md) for the state and what lost, [DECISIONS.md](DECISIONS.md) for what is expensive to reverse, [LANES.md](LANES.md) for loops on a GPU, [src/State.antt](src/State.antt) and [src/Step.antt](src/Step.antt) for the thing itself.
