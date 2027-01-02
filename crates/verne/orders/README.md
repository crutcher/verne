# orders: every order in which tasks can take turns, tried

When tasks take turns on one process, their result may depend on who goes when. This crate tries the orders. Most of them
it leaves out, and **if it finishes, no end of any order is missed**. An end is where no task can go on: each has a value, an
error or no fuel left, or those that are left may not go. [`orders_command_unproved`](command) runs it on a Julia file and
shows the order that brings out a mistake (#4600).

**These aren't Julia's `Task`s.** Verne has none yet. A task here is a run of the evaluator's machine, several of them share
one process (its heap, definitions and output), and one turn is one turn of that machine. When a task may go is a gate in the
theorem; here every gate is open. A call to the outside is refused, so a task that makes one ends with an error.

**Use it when** you have small tasks over Verne's machine, or another system with a `search::Place`, and want each way that
they can end.
**Not for** tasks that wait in a loop: a state has its fuel in it, so such a walk ends only when the fuel does, and `search`
gives up long before. Nor for two processors' memory: a turn is done whole.

## What it offers

| Item | What it gives |
|---|---|
| `search::search(x, limit)` | The orders that were tried from `x`, each to its end. Its contract is `EveryEnd` ([`lemmas/Tries.antt`](lemmas/Tries.antt)): each end that any order reaches is where one of these ends, and each of these does end. `None` if `limit` turns are too few; then nothing is claimed. It always returns. |
| `search::Place` | What it walks over: a state that can be copied, which tasks may go, which turn is free, one turn, and whether two turns change places. Its ghost members are the system (`AllOrders.antt`'s `Turns`) and its laws. |
| `tasks::Tasks` | The `Place` of tasks on Verne's machine. Its system is `TaskOrders.antt`'s `many`, with every gate open ([`lemmas/Tasks.antt`](lemmas/Tasks.antt)). |
| `turns::turn` | One turn of a task, as `TaskOrders.antt`'s `one` has it. |
| `turns::own_turn`, `onward_turn`, `free_turn`, `field_turn` | What a task's next turn is, each true only if the theorem's condition holds: it touches only the task's own frame; it only looks up definitions; one of these, or the task's last turn; it reads or writes one field. |

**How it walks.** Where some task has a free turn, it takes that and nothing else. Elsewhere it tries each task in turn, and one
that was tried sleeps for as long as its turn changes places with those taken since. Lookups and last turns are free only while
nobody defines anything, so the first walk stops at the first turn that isn't known to leave definitions as they are, and a
second one starts over in which they aren't free. `Search::calm` says which of the two it was.

## How it is checked

- **Proofs** ([`PROOFS.md`](PROOFS.md)): the contract of `search` for every `Place`; that `Tasks` is one, with Verne's own
  machine as its turns; each test of a turn; that every function ends and none panics.
- **Tests:** those of [`command`](command), which run `search` on nine Julia files and compare the whole output.
- **Counts:** `c.x = c.x + 1` in two tasks takes 4 orders, on two objects 1, three times each 328. A model of the lowered code
  gave the same numbers before this crate was written.
- **Not checked:** how close to the fewest orders it comes. Nothing is proved about that.

## Pitfalls

- **A print makes the walk start over.** So do a constructor and the first call with new argument types. The ends are still all
  there, but more orders are tried: two tasks that print three numbers between them take 210 orders instead of 3. Only a field's read or
  write is known to leave definitions as they are. So run each task once before the search: its types and methods are there then.
- **A state isn't compared with those seen before,** so two orders that meet are both followed to their end.
