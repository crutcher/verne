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
- **`check()`**, if there is one, runs at each end. If it gives `false` or throws, or if a task throws, that end is wrong.

```
Search (proved: if it finishes, it misses no end)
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

`add#1 7` is seven turns of the first task. The exit code is 0 if no wrong end was found, 1 if one was, and 2 if the file can't be
run or both parts gave up without one.

**Two parts.** The second runs only if the first found a wrong end or gave up.

1. **Search,** proved: if it finishes, no end is missed.
2. **All positions,** tried and not proved: every position that any order reaches, up to a million, with nothing left out.
   It sets a task's fuel back after each turn, so that a task that waits in a loop comes back to a position that it was in. That is how
   it can finish for locks, where the search gives up, and how it finds tasks that wait for ever. It also gives the order with the
   fewest switches, which the search may have left out. Only if it came to an end does it say "the fewest"; else "a short order".

Before either, each task runs once alone, and what it wrote is undone. So the types that it makes and the methods that it finds are there
already, and the first use of each isn't a turn that could matter.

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

## How it is checked

- **The search** is proved, in [`orders`](..).
- **Not proved:** reading the file, the second part, and the text. Only the code of the machine's turn is the proved one. It's a binary
  for people to read, and a theorem for a search with a table of positions isn't written yet (#4600).
- **Each order is run again** from the start before it is shown. Where it then ends in another way, the program says so.
- **The two parts are compared** where both finish: if their ends differ, the output says so.
- **The test** compares the whole output and the exit code of each example.
- **Against an older experiment,** which counted positions with other code: 1,852, 62,712, 579,987, 8,480 and 361 are its numbers too.
