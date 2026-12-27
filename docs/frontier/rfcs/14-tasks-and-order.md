# RFC 14: Tasks, and the order in which they run

> **Verdict: provisional, for comment.** Nothing here is built, and nothing is asked to be built now.
> [`docs/SPEC.md`][spec] says that tasks and threads aren't a goal for now, and that stays so.
> This page says what a later step would look like, and which small rules keep it cheap.

*27 December 2026, against `main` at `a449d1648`. **Proved** means checked by AnTT, **ran** means that a program ran and we
looked at the result, **idea** means neither. "Our definition" is the [research definition][def] of one step of Julia on the
branch `rfc02/trunk`; `main` doesn't ship it. "rc1" is Julia 1.14.0-rc1 on 64-bit Linux.*

## The question

Can Verne run a program with several tasks, in an order that is part of the answer and not an accident? A small one with two:

```julia
seen = "nothing yet"
child = @async global seen = "the child ran"
println("hello")
println(seen)
wait(child)
```

- **Julia** prints `hello`, then `the child ran` if stdout is a pipe or a terminal, but `nothing yet` if it's a file (ran).
  Writing to a pipe makes the parent wait, so the child gets its turn.
- **Verne** refuses line 2, `not supported by verne yet` (ran, both evaluators, `main` at `a95409741`).

So even `println` can switch tasks, and one can see it.

## What holds already

| Where | What | |
|---|---|---|
| `main` | The machine's [`State`][state] is data: callers wait in a list, a C call that needs an answer waits in `pending` | read |
| `main` | It can stop after any number of turns, and [`s_listen_with`][listen] says in which state | proved |
| `main` | The machine pushes a request for a C call, "so a later scheduler can serve the records of many green threads" ([ADR 0010][adr6]) | decided |
| our definition | A parent and a child [hand over to each other][runs] four times, and the parent gets the right number | proved |
| our definition | [Ten small programs][progs] end as in rc1, on `Base`'s own task code: a `Channel`, a switch inside `catch`, an error sent to a waiting task, a main task that ends first | ran |
| our definition | A run is fixed by its start and [a log][log]: which thread moved, and what came from outside. A plain interpreter that follows the log [meets our contract for engines][replay] | proved |
| our definition | Two threads' moves [can change places][moves] if neither touches what the other changes. But two writers in [six orders][orders] reach one state with two different outputs, so equal states aren't enough | proved |
| our definition | [No move gives one task to two threads][own]. For real programs that says nothing yet, since nothing can start a second thread | proved |

The ten programs ran on one thread; the examples with two threads start from states built by hand. Nothing here is about `main`
running a second task.

## The stages

Each is worth having without the next.

**0. Rules that cost nothing now.**

1. Nothing that belongs to one task becomes a field of `Process`, or of the store that replaces it (#2868).
2. Switching and waiting are requests, answered by whoever drives the machine, never work inside a step. Until then
   `jl_switch` is refused by name (#2483).
3. There's one budget for a run (#664), and it counts the turns of all tasks together.
4. Fast code never runs more turns than are left, and ends before an output, a request, a switch or a wait (RFC 10).

*Starts when:* now. *One sees:* a sentence in each place, and a refusal that names what's missing.

**1. The one task there is.** `main` already carries library code that asks for it: `Random` [calls `current_task()`][random],
`Dates` and `Test` [make][dates] [a `ReentrantLock`][test]. A lock that nobody else holds needs no switch, only a few C entries:
the current task, and finalizers off and on.
*Starts when:* one of these libraries, or `Base`'s `lock.jl`, is next to load. *One sees:* a free lock taken and given back.
*Open:* on which thread the task says it is (question 4).

**2. Several tasks on one thread,** on the machine only. The recursion answers a request in place and can't set a task aside.

```
Tasks  = { running : (number, State),  parked : List (number, Parked) }
Parked = a State without its Process
```

There's one `Process` for all. At `jl_switch` the driver parks the running task and hands the process to the chosen one.
`State` and the step don't change. The scheduler is **`Base`'s own Julia code**, with its queue, `yield`, `wait` and `Channel`, as in our
definition. Below it, `Base`'s files on tasks, locks and threads name 30 C entries; we have rows for 20. A file runs as one
machine run for each top-level statement, so parked tasks are kept between statements.
*Starts when:* `try` runs on the machine (#2946 and what follows), since `yield` is written with it. *One sees:* the program above
prints what Julia prints on a pipe, and our ten programs are tests. *To prove:* with one task the driver gives exactly what
today's gives; a parked task comes back as it was. *Open:* timers, signals, waiting for two inputs at once.

**3. A run that can be repeated exactly.** On one thread `Base`'s queue fixes the order. The rest comes from outside: what was
read, which answer came first, the clock, the random seed. So a run takes a list of what arrived, and at which turn.
*Starts when:* the budget counts turns over a whole run (#664), and Verne reads something from outside. Today it refuses
`readline()`, `time()` and `rand()` (ran), so there's nothing to write down. **It doesn't need stage 2:** it's useful with one task.
*One sees:* a run writes a small file, and a second run with it prints the same bytes, on another machine too. In our research
debugger this [works][reopen] (ran); #2705 collects the uses. *Open:* the file's size, and private input that ends up in it.

**4. Choosing the order, as a test.** The driver picks another ready task than the first in the queue. A deadlock that shows once
in a thousand runs then shows on demand, with a file that repeats it. For Rust, [Loom][loom] goes through the possible orders of small
tests, and needs its own types in the code. [Shuttle][shuttle] picks orders at random and can repeat a failure. In Verne every
switch would be a request already, so the program could stay as it is. And of two orders that are proved to end alike, with the same
output, one is enough.
*Starts when:* stage 3 stands. *One sees:* a command that runs a test in many orders and prints the first that fails.
*Open:* an order that Julia allows may never happen in rc1, and the report must say so. It finds no data races.

**5. Real threads** are only a name for now. We don't know what to compare with: with a data race Julia [isn't memory safe][races],
so there's no right answer. Nor how much of the order of memory operations a proof can carry, nor how a collector and a proved
heap work with two threads in Rattle. The reference has two threads already: with `julia -O1 --startup-file=no`, a task from
`Threads.@spawn` ran beside a busy main task; with `--threads=1` it had to wait (ran). Stages 1 to 4 play `--threads=1`.
**Where it could lead:** a parallel run, with a proof that it gave what some order on one thread gives.

## How it meets the rest

| | |
|---|---|
| The machine (RFC 02) | It asks "Are tasks ever in scope?" Our answer: not now, and here's how. Switches happen where `Base` has them: `yield`, a wait, I/O that has to wait |
| Fast code (RFC 10) | Covers one task. If its count of turns is exact, no scheduler outside the machine can tell it from the interpreter (idea; proved only in a small model that isn't public yet) |
| Limits (RFC 12) | Depth is each task's own, the budget is the run's, memory is shared |
| `try` | Handlers and caught exceptions are in the frames, so they're parked with the task. An error gets out only through `wait` or `fetch`, in `Base`'s code |
| `print` and its lock | Taking a free lock lets nobody else in; a write to a pipe does (ran). Another task that prints waits for the lock |
| The scope of `with` | Belongs to the task. A child gets the scope in which it was made, not the one in which it starts (ran) |
| Random state | Five words in each task. Making a child changes one of the parent's (ran), so the numbers depend on how many tasks were made |
| Finalizers | May not switch: rc1 says `task switch not allowed from inside gc finalizer` (ran) |
| A C call that blocks | Holds up every task on its thread (ran, with `Libc.systemsleep`). `sleep` parks only one |
| Everybody waits | rc1 hangs without a word (ran; stopped after 15 s). Verne can know it: no task is ready, and nothing is asked from outside |

## What we don't propose, and when we'd stop

No scheduler beside `Base`'s, no tasks in the recursion, no promise of fairness or speed. And no work before the language is
there: today Verne refuses `Ref`, `[]` and `try` before a program gets as far as a task (ran).

**We'd stop** if stage 2 needs a new field in `State` or a new premise in the proof that both evaluators agree, if programs
with one task get more than 1% slower, or if hardly any program asks for it. In rc1's `test` folder 49 of 311 files mention
tasks or threads; that counts words, not refused programs.

**What would change the SPEC:** the maintainer's decision, on a count. Once refusals have names, #2551 can say how many programs
stop only at `jl_switch` or `jl_get_current_task`. If one of them is among the ten most frequent, it's time to ask again.

## Questions

| | Question | Who can answer | Our pick |
|---|---|---|---|
| 1 | Is a second task a goal, and when? | the maintainer | not now; ask again on the count above |
| 2 | Whose order is the reference, a pipe's or a file's? | the maintainer | a pipe's, as [`fidelity.md`][fid] says for output today |
| 3 | What does Verne do when everybody waits? | the maintainer | stop and say so, like a limit that no program can catch |
| 4 | rc1's main task is in the pool `:interactive`, one of two threads. What does Verne say? | the maintainer, on #2483 | what `--threads=1` says, as a stated difference |
| 5 | `Base`'s queue as Julia code, or a queue in the spec? | RFC 02's authors | `Base`'s; two queues would have to agree |
| 6 | Which orders may stage 4 try? | Julia's developers; we haven't asked | those that the manual leaves open |

[spec]: ../../SPEC.md#not-goals-for-now
[fid]: ../../design/fidelity.md
[adr6]: ../../../adr/0010-foreign-call-environment/0006-halt-or-run.md
[state]: https://github.com/crutcher/verne/blob/a449d1648/crates/verne/eval/specs/EvalIr.antt#L1369-L1393
[listen]: https://github.com/crutcher/verne/blob/a449d1648/crates/verne/eval/specs/EvalIr.antt#L1529
[random]: https://github.com/crutcher/verne/blob/a449d1648/crates/verne/cli/stdlib/Random/src/Xoshiro.jl#L211
[dates]: https://github.com/crutcher/verne/blob/a449d1648/crates/verne/cli/stdlib/Dates/src/io.jl#L392
[test]: https://github.com/crutcher/verne/blob/a449d1648/crates/verne/cli/stdlib/Test/src/Test.jl#L1557
[def]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/definition/README.md
[runs]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/needs/proofs/Runs.antt#L53-L57
[progs]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/tasks/programs/README.md
[log]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/definition/src/Meaning.antt#L18-L19
[replay]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/tasks/src/Reference.antt#L41
[moves]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/definition/src/Moves.antt#L99-L111
[orders]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/needs/proofs/Orders.antt#L75-L84
[own]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/definition/src/Ownership.antt
[reopen]: https://github.com/crutcher/verne/blob/3933e3bbf/docs/frontier/rfc02/reopen/README.md
[loom]: https://docs.rs/loom/latest/loom/
[shuttle]: https://github.com/awslabs/shuttle
[races]: https://docs.julialang.org/en/v1/manual/multi-threading/
