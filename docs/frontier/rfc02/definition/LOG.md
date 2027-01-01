# Log of `definition`

## Forecast (written 2026-12-25, 11:45 UTC, after reading and before any file; unchanged since)

- **Size.** State, memory, step, asks, endings: 1,300 lines. Subtyping and method choice apart: 500. Checking all of it from nothing: under 20 s.
- **What computes.** The summing loop for `n = 10` on the new state in under 10 s of checking, though a state is far heavier than the toy's.
  `push!` onto a full `Vector{Int64}`: about 400 steps through 35 methods, in under 30 s. A string's length: easier.
- **Theorems.** Pausing: 40 lines. Commuting: 300, by one induction over a row's requests and not one proof a row. Collection: 200, in the form "whatever a collecting engine answers is right".
- **Primitives over a page:** six (`apply_type`, `jl_type_intersection`, `memmove` and its family, `jl_object_id`, `jl_get_binding_partition`, the printing of floats). The kill is at 15.
- **Likeliest failure.** Typed memory read through raw pointers of another type. Second: a primitive that calls back into Julia, which wants a continuation in the state.
- **What the red team will find:** at least two programs that the state can't express. My guesses: finalizers and weak references, and memory that C gave us.

## Where it stood on 2026-12-25, 20:36 UTC

The numbers here are of that day. Today's are in [the README](../README.md#what-is-sure-and-what-isnt).

The state, the step, subtyping, method choice, and 310 of the 438 primitives are written and check from nothing in about 4 s. All that a program can say with `Base` alone runs, but for what is listed under "Not there" in the report.

**Programs against rc1** (`tools/compare.py`): run by the checker with our own method choice; the ending, the exception's fields and what was written have to be the same, and the checker has to print so.

| | Ran | As in rc1 | Stop with a reason | Otherwise | Too long | Left out |
|---|---|---|---|---|---|---|
| `many_text.jl`: strings, numbers as text, regular `Base` text functions | 99 | 98 | 1 | 0 | 0 | 1 |
| `many_values.jl`: numbers, arrays, dictionaries, sorting | 99 | 99 | 0 | 0 | 0 | 1 |
| `many_control.jl`: loops, exceptions, closures, keywords | 89 | 82 | 7 | 0 | 0 | 1 |
| `many_edges.jl`: odd corners that broke something once | 132 | 128 | 4 | 0 | 0 | 0 |
| `many_rows.jl`: one primitive each | 284 | 284 | 0 | 0 | 0 | 0 |
| `many_define.jl`: methods, types and modules made while running | 131 | 128 | 1 | 2 | 0 | 1 |
| `many_tasks.jl`: tasks, channels, locks | 63 | 63 | 0 | 0 | 0 | 0 |
| `many_output.jl`: printing, to both streams | 30 | 28 | 2 | 0 | 0 | 0 |
| `many_exit.jl`: `exit`, its hooks, finalizers at the end | 14 | 13 | 1 | 0 | 0 | 0 |
| `many_errors.jl`: the whole text of an error | 1 | 1 | 0 | 0 | 0 | 0 |
| **All** | 942 | 924 | 16 | 2 | 0 | 4 |
| The fresh attacker's programs | 147 | 127 | 18 | 2 | 0 | 13 |

Later: `many_names.jl`, 22 programs about the names of functions and methods, all as in rc1 (by the evaluator, 2026-12-26); before the repair 3 of 22.

"Otherwise" are two programs that differ by a warning of rc1's about an access that it calls deprecated (DECISIONS.md, last table). "Left out" are programs that need over a million steps, or something that an image can't hold.

**The other tests:**

| | How many | Otherwise than rc1 |
|---|---|---|
| Primitives called one by one, also with wrong arguments | 5,209 calls: 5,057 as rc1, 37 otherwise, 77 stop, 38 left out | 19 known differences (DECISIONS.md, last table) and 18 of the test's own, such as globals that an earlier call had changed |
| Questions about types, method choice and static parameters, from `Base`'s own methods, three shapes of tuples, and types grown at random: `tools/ask.py` | 315,000, 63,000 of them on the last commit | no wrong subtype; 17 otherwise, nearly all with a bound inside a bound; 601 "can't tell", all about kinds of types |
| Random operations on bits and floats | 15,707 | none |
| The prelude against rc1's C code | 20,044 | none |

Red team 1 found 13 programs that the state couldn't express; what became of each is below. Red team 2, a cold reader, found 32 wrong sentences and 24 places where the definition went on in silence; all but one are repaired. A tester called every written primitive directly and found 41 causes; all are repaired or declared. A fresh agent is attacking the main claim.

Pages for the morning: `ARCHITECTURE.md`, `DECISIONS.md`, `SHAPES.md`, `LANES.md`.

## What is proved or measured, and where

| | | |
|---|---|---|
| Four runs of real `Base` code, by `refl` or by `tools/compare.py` | proved, ran | `src/Examples.antt` |
| The laws of maps, for every list | proved | `src/Maps.antt` |
| `independent`: programs of two tasks that touch nothing in common can change places; `moves`: the same for whole moves of two threads | proved | `src/Commute.antt`, `src/Moves.antt` |
| `nobody_sees`: an engine that threw objects away and still answers, answers right; the same for whole moves | proved | `src/Collect.antt`, `src/Moves.antt` |
| `paused`: a run that was stopped after any move goes on as if it hadn't been | proved | `src/Meaning.antt` |
| For every engine with a `decode`: what it said is a beginning of what the run says; if it ended, the run ends so; if the run ends, so does the engine with room; two engines agree (one thread, a host that only answers) | proved | `src/Driven.antt` |
| `loop_in_lanes`: a loop done in lanes that don't clash ends in the state of its moves in order, names and addresses too | proved | `src/Lanes.antt` |
| All of it from nothing: 52 modules, 6,505 declarations, none with a hole or an axiom, about 4 s | ran, 19:43 | `./check.sh check --no-cache src` |
| `objectid` of symbols and strings, 17 cases: as rc1 | ran | `src/Hash.antt` |
| The table of operators: 195,360 names asked, all as rc1 | ran | `tools/unicode.jl` |

## Decisions, with reasons

1. **Values are trees, not bytes.** `===` is then equality, and a proof about `Base` never meets a layout. *Lost:* bytes everywhere, as in C. The price: raw pointers need a function from cells to bytes and back (`Bytes.antt`, `Memory.antt`), and `Base` uses them more than I had thought: `push!` reads the runtime's layout record of a struct through a pointer.
2. **A `ref` carries its type.** Dispatch reads no memory, and a `Memory` over a `String` is the same object seen at another type.
3. **A pointer is a place and an offset.** Symbols and layout records are places by their content, so asking for one writes no table. *Lost:* pointers as numbers.
4. **Addresses as numbers** come from the maker's stretch, 16 bytes of header and then the object. A child gets one part in k + 2 of what its parent has left. If a stretch is full, the object has no number, and only a program that asks ends. Letters, layouts and C functions have a number hashed from what they are, in the upper half.
5. **Names are (maker, count).** *Lost:* the heap's length; the address as the name; a tree of tasks.
6. **Maps are lists in the order of names,** and their laws hold for every list, ordered or not: no invariant to carry. *Lost:* functions in the state (the kill test); a balanced tree (the invariant).
7. **Types are terms over numbered declarations.** rc1 makes struct types whole since `jl_resolve_typegroup`, so nothing has to be patched later.
8. **World w is the first w events** of one list. *Lost:* ranges on each entry. rc1 has one kindness that breaks "an older world never changes": a constant that nobody had declared can be read by older code, with a warning. It's in, as a rule of its own (`Globals.later`). *Changed on 27 December:* the rule is gone, and an older world never changes. That is what rc2 does with `--depwarn=error`, and number 1 of the [departures](../names/DEPARTURES.md).
9. **Defining clashes with every question about definitions.** Coarse on purpose.
10. **A frame holds its body whole.** No store of code.
11. **No continuation in the state.** A caller stands at its statement. Primitives that call back into Julia become a small prelude in Julia.
12. **A request runs its statement again, with the answer in hand.** It works because only C functions ask, and a C call is always a statement of its own. *Replaced by 64:* an import asks too, when it warns, and it's an ordinary call.
13. **A row is a program over few verbs** (`Do`), done whole. Commuting and collection are proved once, by induction over programs, and not for each of 390 rows. *Lost:* rows as functions on the state.
14. **Limits stay outside the step.** One input, "throw this into that task", serves Ctrl-C and a host that wants to show a limit as an exception.
15. **Collection: an engine that misses an object stops.** So nothing has to be proved about reachability for its answers to be right. That it never stops needlessly is the engine's own theorem.
16. **Bounds are always checked,** as rc1's own runtime does; `boundscheck` is true.
17. **New plain memory is zero bytes,** where rc1 has garbage. An empty Memory is a new object each time, where rc1 has one for each type: `===` can see that. To repair or to report.
18. **Inference is no oracle:** `return_type` is Julia code of the image, and is run.
19. **A makers' map apart from tasks,** so that a lane of a loop can be one.
20. **Finalizers and weak references are the prelude's own data,** the newest first. That a collector ran one early is an input, `happens n`: the task runs the prelude's `on_event n` between two statements and goes on.
21. **A task's first call is the prelude's `start_task(t)`,** which never comes back; so only the main task's stack may empty.
22. **Five C functions of our own,** for the prelude: wait for an event, leave, run this code, note something about a task.
23. **A program's `CodeInfo` is an ordinary object** and is read once, when it's used. rc1's recorded choices of methods are gone.
24. **Floats are Rattle's own IEEE library,** with one NaN. `muladd` rounds twice as on `-C x86-64`, and `fma` once. `@simd` sums run in order.
25. **A `Bool` is a byte to operations on integers,** and an answer keeps its lowest bit.
26. **`objectid` hashes how a value is written,** so what is `===` has the same. For symbols and strings it's rc1's own number. For all else rc1's depends on when Julia was built, so ours differs, and so does the order of a `Dict` with types, functions or plain structs as keys.
27. **Types made in steps** take events of their own (`sets_super`, `sets_types`).
28. **Atomic orders are checked, and all behave as the strongest.**
29. **A Memory over somebody else's bytes is a small object that holds a pointer and a count.** Rows look through it to the cell below where the types agree, and through bytes where they don't. *Lost:* a second kind of object in the state.
30. **A copy of whole cells copies cells, not bytes,** so what has no bytes (references, pointers) goes along.
31. **A number finds its object again** (`whose`), so pointers survive as bytes; it reads what every `make` writes, so it clashes with making.
32. **A maker that runs out takes a new stretch** from a counter in the state (`room`); only two makers that both run out clash.
33. **rc1's rule for overlapping signatures is copied case by case** (`Specific.antt`), with a third answer, "can't tell".

34. **An answer belongs to what was asked.** The host's answer is kept with its request. If the statement, run again, asks something else, another thread has changed what it reads, and the run ends as undefined. *Replaced by 64:* no statement runs again.
35. **Four reasons to stop:** unsupported, gave up, undefined (the program did what Julia leaves open), impossible (an image, the host or this definition is wrong). The last was apart from "undefined" only after the cold reader: the program was blamed for our mistakes.
36. **What rc1 refuses is refused in its order:** counts and types first (`arity`, `wants`), then atomic orders (`Orders.antt`), then the deed. The first version checked none of it, and `add_int(1, Int32(1))` was 2.
37. **A float that doesn't fit an integer gives what rc1's own C code gives,** the lowest bits of the number. Before it was the nearest end. *Why changed:* the C code is rc1's too, and written down; a compiled answer depends on the processor.
38. **Where rc1's compiler and its runtime disagree, the runtime is right.** Three such places so far.
39. **The prelude lowers only the constructors that `Base._defaultctors` writes,** 69 lines, the same statements as rc1's for 1,291 constructors. All other lowering is Julia's own code in an image, or stops.
40. **A program's own `@generated`:** what stands in its code is evaluated when the method is defined, and that is the generator, as in rc1.
41. **Lanes share one maker.** A lane has to know the count and the record that the lane before it ends with; an engine can work out both when a program asks. *Lost:* a maker for each lane, which gives objects other names than the plain loop does.
42. **An image says what it lacks.** It holds the code that a trial run on the toy reached, not all of `Base`. Until the fresh attack, a method that wasn't in it counted as one that doesn't exist, and a program could get a wrong answer from that. Now it names all methods that match a call, also those whose code it leaves out, and lists the calls for which rc1 finds none. A name that a module of `Base` has and the image hasn't, a method without its code, or a call that nobody asked about ends the run as unsupported.
43. **Only a printed "right" counts.** The comparison took "no difference found" for "right", and passed programs that never ended. Now the checker compares the ending, the exception's fields and the bytes written to the streams 1 and 2, and prints a 1; whatever else comes back is listed by its kind.
44. **`Type{X} <: K` for a kind K** holds if K has every kind that a type equal to X can have, which is rc1's rule: `Type{Int} <: DataType` is false, `Type{Int} <: Union{DataType,UnionAll}` is true. For the forms of X where rc1's rule goes on for another page, the answer is "can't tell".
45. **An engine shows its host something by itself** (`shows`), and proves that this is what the host would see of the state that it stands for. Before, the theorems read an engine's words off `decode`, so they said nothing about what it printed.
46. **`finalize(x)` isn't the collector.** The mark "a finalizer runs, so no task switch" is set only around those that a collector would run.
47. **An answer about types is all its ways, in order.** With `Union{A,B}` on the right, the first member that fits may be the wrong one for what comes later, so what comes later has to be able to ask for the next. Before, the first choice stood, which was wrong for some types. *Lost:* an answer that is just yes, no or "can't tell".
48. **A variable on the left gets a name of its own** each time it comes up, since the same variable may stand on both sides, or twice in one tuple.
49. **A tuple of open length can give a variable N its length once,** and not from inside the bound of another variable in an invariant place. That's what rc1 does; I have no reason for it but that.
50. **Tables that search by identity** (`IdDict`, and a `Dict` with types as keys) depend on hashes that rc1 makes from addresses. An image holds an `IdDict` of up to 16 pairs without a gap, so that any hash finds its way through it. A larger one has no place, and the program is left out.
51. **While a generator runs, its task has a mark,** in a fourth hidden cell. It refuses what rc1 refuses there: to switch tasks, to `eval`, and to ask for the newest world.
52. **The types in a C call are worked out when its code is taken in,** in the world of that moment, and refused if C has no such type. The result's type gets the static parameters of the call. Until the last morning neither happened: `Ptr{T}` kept its `T`, and code that a program had just made got `Any`.
53. **A name that nobody seems to have.** If a module that `Main` uses isn't here whole, the name may be there, so the run ends as unsupported, unless the image says that the name means nothing (`NOWHERE`). Before, only names asked of `Base`'s own modules were treated so.
54. **Programs that leave** with `exit(n)` are compared too: rc1 runs each in a process of its own, and the status, the output, exit hooks and finalizers have to be the same.
55. **The rest of rc1's rule for variables in tuples.** On the last morning a new kind of question, two tuples made from the same two variables, showed 6 wrong answers in 100 about subtypes, nearly all of them a no where rc1 says yes. Four things were missing. A tuple with unions on the left is taken apart into tuples without, and each may choose the variables on the right anew. A lower bound counts as something that the variable contains, and if it's abstract, the variable needn't be one concrete type. A variable on the left is one concrete type only if its bound is, or if it stands twice in its tuple. And one that stands in an invariant place anywhere is free of that rule. *Lost:* 217 lines, a third more of `Choice`.
56. **Where a value shows that rc1's yes is wrong, our answer is no.** rc1 calls `Tuple{T,S} where {T<:Union{Nothing,Int}, S<:T}` a subtype of `Tuple{Union{Int,T}, Union{Nothing,T}} where T`, and `(nothing, 1)` is of the first type and not of the second. It splits the bound of T although T bounds S. *Lost:* "the same answers as rc1", for about 1 in 2,300 pairs of that kind to which rc1 says yes. A second case came with counts: `Tuple{Val{N}, Int, Vararg{Int,N}} where N` counts there as a subtype of `Tuple{Val{N}, Vararg{Int,N}} where N`.
57. **A static parameter has a value only if something forced it,** as in rc1: `f(x::Union{T,S}, y::T) where {T,S}` finds no value for S if T would have done for `x` alone.
58. **Nothing from inside a type decides a variable outside it.** `Type{Vector}` isn't below `Type{<:Vector{S}} where S`, since the `Vector` in there has all its parameters at once. Ours said yes until 18:00, so a method `g(::Type{<:Vector{S}}) where S` took `g(Vector)`. *Lost:* 45 lines.
59. **Where only an equal type will do, a union with variables is asked in both directions,** as in rc1: first member by member, then "each below the other", where a variable gets an upper bound (`within`). Before, ours took the known members away and pinned the rest, so `Vector{Any}` wasn't a `Vector{Union{Missing,T}} where T`. *Lost:* one stop for another: whether `Tuple{T}` lies below a union of tuples.
60. **Bounds as rc1 asks them:** a type has to be the lower bound itself, or lie below the upper one. *Lost:* nothing; the rule that I had was longer.
61. **A tail with a count ends at its count when two signatures are compared:** `Tuple{Int, T, Vararg{T,2}}` has four members and no fifth. 11 of 2,000 pairs were in the wrong order.
62. **Which places give a method's static parameter its value.** Not the upper bound of a `where` inside a parameter: `f(::Type{Vector{P} where P<:T}) where T` finds no T, as in rc1; its lower bound does unless that variable stands only in tuples. The members of a `Union` are tried in rc1's order, so `f(::Union{AbstractVector{T}, AbstractVector{Bool}}) where T` finds T for a `BitVector`. *Lost:* six of 4,000 random calls still find a static parameter otherwise, all through a bound inside a bound.
63. **A type that is itself a member of a `Union` asks nothing of the others,** as in rc1: `f(::Union{Vector{T}, Vector{Any}}) where T` finds no T for a `Vector{Any}`. Found by the last quarter of a million random questions.
64. **A waiting task keeps what is left to do.** *Why changed:* a circular import that warns asked, had its answer, ran again and asked again, without end, and called with `invokelatest` it forgot its own arguments (crutcher/verne#3153). Now the state holds the question with the rest of the operation (`Pending`), and the answer finishes it.

## What became of red team 1's findings

| | |
|---|---|
| 1 pointers as numbers, `Cstring`, bytes | repaired: 30, 31, and `Cstring` keeps its place |
| 2 windows, 11 a Memory over a String | repaired: 29. A String that rc1 cuts short in place stays long here |
| 3 a chain of 37 tasks has no addresses | repaired: 32 |
| 4 nothing can happen to a running task but a throw | repaired: `happens`, 20 |
| 5 generators run at every call | repaired: the prelude keeps the code |
| 6 `@overlay` methods seen by all | repaired: `Method.table` |
| 7 another task's exceptions | repaired: two hidden cells of the `Task`; as arrays with traces they aren't written yet |
| 8 traces without types | repaired in the shape: `Spot` |
| 9 no row knows its thread | repaired: `Thread.number`. A run still starts with one thread, rc1 with two |
| 10 the floating-point mode | answered: `set_zero_subnormals` says that the processor can't, which Julia allows |
| 12 the order of some `Dict`s | stays: 26 |
| 13 padding bytes; the address of a boxed immutable | the second stops now; the first is still silent |
| Clauses | repaired: finalizers that put themselves back, worlds of finalizers and generators, varargs of generators, the pair's type, elements of 16 bytes, a `Bool` of 3, `typemax` as a world, constants that are younger |

## What failed, and why

- *An immutable struct is inline if `new` always fills it* was wrong: rc1 keeps one inline with fields left out, if it has no references. Found by printing rc1's flags for 60 types.
- *A struct without references is `isbits`* was wrong too: one with a small union inside isn't.
- *Floats and a `NaN`'s sign*: `0.0/0.0` has the sign bit set on x86. We had one NaN. Since January 2027 a NaN has the bits of x86-64.
- *A task's stretch of addresses halves with every child:* 37 levels, and it's gone.
- A commit went out unchecked (8d0c6218, a reserved word). Since then everything is checked before a commit.
- A comparison with rc1 ran on files that were being edited, and said nothing. It runs on a copy of a commit now.
- **The comparison of programs passed programs that never ended.** It looked for `none` where the checker prints `std.Option.none`, and counted what it couldn't find as right. All counts of programs before 15:10 UTC were withdrawn and done again. The mistake was mine to see: a check that can only say "no difference" says nothing when it's broken. A fresh attacker found it in 40 minutes, after hours of rounds that had all said "none otherwise".
- Two repairs of the same day were wrong, and only programs with tasks showed it: `finalize` counted as the collector, and a task's thread number was set nowhere.
- A slow first run looked like the fault of the checker's threads. Repeated in turn, all settings took the same time.
- **The toy hid two mistakes.** It hands a new method to rc1's own C code, which writes the worked-out types into the program's code before anybody looks. So nobody saw that our definition had none, until a program about something else stopped with a wrong reason. A stop isn't harmless until one knows why.
- **Questions about types that no longer found anything were the wrong questions.** They came from `Base`'s own signatures and from forms that I had thought of. After 91,500 of them, two wrong answers. Then two new shapes, asked of the same definition: of 12,000 about tuples made from two variables 366 were wrong, and of 6,000 about types inside types 65. Asked when those were repaired: a third shape, tuples with counts, found one more in 6,000, and types grown at random from a grammar, the second mostly loosened from the first, 7 in 6,000. After the repairs, 6 in 12,000 of the last kind, all in static parameters. What finds nothing any more needs a new shape, not more seeds.
- Names that clash with library names (`native`, `text`), helper functions that aren't `abbrev` in the library (`xor`), and a `cat` without input that waited for two minutes.

- **A limit of mine passed for a limit of the definition.** 18 of the attacker's programs counted as "too long for the checker", at 300 seconds and 8 GB. Run alone, with more of both, every one had an answer: 15 as in rc1, 3 a stop with a reason. napes asked for the reruns. And one of my own that I had left out as too long showed what no test of mine had: `println(typeof([1.0]))` stops.

## Red team 2, the cold reader

Two days hold for the core: 14 hours, 18 with the statements of the theorems. Everything written by hand takes six to seven days, 11 hours of it `Choice` and `Specific`. Of its ten hardest places seven are changed (a worked example of a call, a table of the verbs, a drawing of a stretch, `contains`, `afterwards`, "host" for the outside, windows explained); three stay: which signature wins, four kinds of nothing, and layouts inside `Memory`. Not repaired: two threads that run one task (no program gets there with one thread).

## The fresh attack (15:00 to 15:25 UTC)

A new agent got the claim and the files, and not my reasons. Fourteen findings, on the commit before the repairs:

| | What it found | Now |
|---|---|---|
| 1 | The comparison passed programs that never ended | repaired: 43; all programs run again |
| 2 | What an image lacks counted as "doesn't exist": `invmod(UInt8(3), UInt8(200))` gave 19, rc1 67 | repaired: 42 |
| 3 | `nameof(x -> x)` was `:t001`, rc1 has `Symbol("#t001##0")` | repaired: rc1's rule, and 14 names proved equal to its answers |
| 4, 5, 6 | A global asked for by a computed name; `gensym("")`; an inferred type that outlives its method | repaired |
| 7 | The theorem about two threads speaks of states that no program reaches, since a run has one thread | said in ARCHITECTURE; one state with two threads, put together by hand, runs in both orders (`src/TwoThreads.antt`) |
| 8 | An engine that runs nothing passes: `decode` may do all the work. And no theorem said what an engine prints | the second repaired: 45. The first is said in ARCHITECTURE and in `Engine` |
| 9 | `paused` holds of any function in the place of `move` | true, and said there: what it says lies in the type of `move` |
| 10, 12, 13 | Exceptions compared by type only; what the definition shares with the toy was "left out", not "otherwise"; a file whose programs all throw counted twice | repaired |
| 11 | Programs can't show a wrong choice of method, since the image held only the chosen one | repaired: all that match are named |
| 14 | World numbers, the alignment of large arrays, a field's type | in DECISIONS as differences |

Also: `push!` onto a `Vector{Union{Int,Missing}}` stopped, and blamed the program. It works now.

## Next step

For whoever goes on: programs with two threads (a run begins with one, and nothing starts another); `jl_type_intersection`, which 8 of the kernel's programs wanted too; `jl_module_names`, without which printing a type such as `Vector{Int64}` stops, since Julia looks through all names of `Base` for a short one; stack traces as arrays; the types that equal a parameter of `Type`, where the last questions still end in "can't tell"; and new shapes of question about types, since each has found something.

**A possible follow-up, if somebody needs it: run the long programs again on the last commit.** All of my own programs but four ran on `8cedad55`. These ran only on the commit before, `743ba50c`, which differs in one rule about unions, so nothing says that they'd end otherwise:

- the attacker's `a1` (34 programs), and `a6` t013, `a7` t012, t013 and t018, `a8` t007, t008 and t010;
- of mine, `many_control` t044 and t045, and `many_output` t017 and t030 (over a million steps each, and each stops with a reason);
- one of the 20 conformance programs that the coordinating session had picked.

Each needs 5 to 20 GB and 3 to 10 minutes on an idle machine. One at a time: `ROOM=20GiB LIMIT=3000 PATIENCE=5000000 MOVES=5000000 tools/compare.py tools/programs/attack/a7.jl WORKDIR t012`; without the last word, all of a file.
