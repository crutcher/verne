# orders_command_unproved: the mistakes that only some orders bring out

Give it a Julia file with a few small tasks. It tries the orders in which they can take turns, lists how they can end, and for
each wrong end shows the order of source lines that leads there. The search is the proved crate [`orders`](..) (#4600).

**These aren't Julia's `Task`s,** which Verne doesn't have yet: the file only names functions, and this program makes each a run
of the evaluator's machine. So Julia can't confirm an order, only the values that one order gives.

## Running it

`bazel run //crates/verne/orders/command:orders_command_unproved -- FILE [TURNS]`, with an absolute path. TURNS is the most turns the
proved search may take, 50,000 if left out.

```julia
mutable struct C
    x::Int64
end
const c = C(0)
add() = (c.x = c.x + 1; 1)
const tasks = (add, add)
check() = c.x == 2
```

- **The top level** runs first and sets things up.
- **`tasks`** is a tuple of functions without arguments. One may stand there twice.
- **`check()`**, if there is one, runs at each end, on a copy; what it prints is dropped. If it gives `false` or throws, or if a task
  throws, that end is wrong.

**An end** is what each task gives or throws, what was printed on which stream, and what `check()` gives. Values are compared with
`===`, and objects by what they hold, whatever their number; an exception's objects by their number too. Two ends may read alike all the
same: then the output says so. What the globals hold is no part of an end, but if one end comes with several such states, the output
says how many. To tell them apart, let `check()` return what matters.

```
Search (proved from the start state on: if it finishes, it misses no end)
  4 orders, 186 turns, 2 ends
  1. add#1 gives 1, add#2 gives 1; check() gives true
     by 2 of them, such as add#1 7, add#2 39, add#1 32
  2. WRONG: add#1 gives 1, add#2 gives 1; check() gives false
     by 2 of them, such as add#1 7, add#2 7, add#1 28, add#2 32, add#1 4
...
  2 switches, the fewest that any order needs:
    add#1
      line 6   add() = (c.x = c.x + 1; 1)         # reads 0
    add#2
      line 6   add() = (c.x = c.x + 1; 1)         # reads 0, writes 1
    add#1
      line 6   add() = (c.x = c.x + 1; 1)         # goes on: writes 1
```

`add#1 7` is seven turns of the first task. The exit code:

- **0:** no end is wrong. That also comes if the proved search gave up and only the second part, which isn't proved, came to its end.
- **1:** a wrong end, or tasks that wait for ever.
- **2:** the file can't be run, or neither part came to its end and no wrong end was found on the way.

**Two parts.** The second runs only if the first found a wrong end or gave up.

1. **Search,** proved from the start state on: if it finishes, no end is missed. What it starts from, and how the command tells two ends
   apart, isn't proved.
2. **All positions,** tried and not proved: every position that any order reaches, up to a million, where a position is where each task
   stands and what the table below calls kept. A turn that changes anything else stops this part, and the output says what it was.
   It sets a task's fuel back after each turn, so that a task that waits in a loop comes back to a position that it was in. That is how
   it can finish for locks, where the search gives up, and how it finds tasks that wait for ever. It also gives the order with the
   fewest switches, which the search may have left out. Only if it came to an end does it say "the fewest"; else "a short order".

**The start state** is what the file's top level leaves, and the types that each task makes when it runs once alone, on a copy. So the
first use of such a type isn't a turn that could matter. Nothing else is taken from those runs, and of a run that defined something
nothing at all.

## What a task can write

Each field of the evaluator's `Process`, and what becomes of it. **Kept** means that the second part has it in each position. **Stops**
means that a turn which changes it ends the second part, which then doesn't count as finished. The proved search runs on the whole
process, so it needs no such list.

| What | From the runs alone | In the second part |
|---|---|---|
| `heap`: the objects, and the next one's number | not taken | kept |
| `globals`: what Main's globals hold | not taken | kept |
| `modules`: what their globals hold | not taken | kept |
| `modules`: a new one, its names, `using`, `export` | not taken | stops |
| `base_globals`: Base's own | not taken | stops |
| `trace`: what was printed | not taken, nor what the top level printed | kept |
| `version`: the world, which a new method, constant or kind of global advances | not taken | stops |
| `defs`: the type store, declarations, open types, type variables | taken, unless the run defined something | stops |
| `defs`: methods, type names, wrappers, `const` fields | not taken | stops |
| `defs.cache`: dispatch's cache | taken with the types | not compared: a call through it gets what the search for a method gets (`CacheOk`, proved in `eval`) |
| `seals`, `naming`, `space`, `bodies`, `current`: what only the top level changes | not taken | stops |
| a task's fuel | | set back after each turn |
| what comes from outside | refused | refused |

Lists that only grow are compared by their length, and a change inside a definition by the version.

## The examples

[`examples`](examples) has each with its whole output.

| File | Search | All positions | |
|---|---|---|---|
| `one_cell.jl` | 4 orders, 2 ends | 1,852 | an update is lost, in 2 switches |
| `own_cells.jl` | 1 order, 1 end | | |
| `three_times.jl` | 328 orders, 5 ends | | three each, and the sum may be 2 |
| `three_tasks.jl` | 36 orders, 3 ends | | |
| `prints.jl` | 210 orders, 3 ends | | what is printed is part of an end |
| `peterson.jl` | gives up | 62,712 | Peterson's lock: never two inside |
| `peterson_exchanged.jl` | gives up | 579,987 | its first two lines exchanged: both inside, in 3 switches |
| `two_flags.jl` | gives up | 8,480 | two flags and no turn: from 361 positions nobody gets on |
| `look_then_take.jl` | gives up | 269,724 | looks if the lock is free, and then takes it: both inside, in 3 switches |
| `module_once.jl` | 3,003 orders, 2 ends | | a module's global |
| `module_bump.jl` | gives up | 14,256 | a module's global in the second part: 7 ends |
| `module_task.jl` | 924 orders, 2 ends | 90 | the tasks are a module's function: an update is lost |
| `print_check.jl` | 70 orders, 2 ends | | the tasks and `check()` print |
| `same_text.jl` | 2 orders, 2 ends | | two ends that read alike |
| `same_end.jl` | 2 orders, 1 end | | one end, with two states of the globals |
| `type_later.jl` | gives up | stops at 770 | a type made on the way: exit code 2 |

## How it is checked

- **The search** is proved, in [`orders`](..).
- **Not proved:** reading the file, the second part, and the text. Only the code of the machine's turn is the proved one. It's a binary
  for people to read, and a theorem for a search with a table of positions isn't written yet (#4600).
- **Each order is run again** from the start before it is shown. Where it then ends in another way, the program says so.
- **The two parts are compared** where both finish: if their ends differ, the output says so.
- **The test** compares the whole output and the exit code of each example.
- **Against ends worked out by hand:** 45 small programs from a separate reading. 40 give those ends, and three use something that Verne
  doesn't have yet. One gives a third end, rightly: a value of another type that prints the same. One has a single end here with two
  states, where the reading counted two ends.
- **Against an older experiment,** which counted positions with other code: 1,852, 62,712, 579,987, 8,480 and 361 are its numbers too.
