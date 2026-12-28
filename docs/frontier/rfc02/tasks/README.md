# Tasks, threads and waiting

This folder says what has to be settled about Julia's tasks, threads and waiting before anyone proves an engine correct against [the definition](../definition/ARCHITECTURE.md). Small programs showed two places where the definition differed from Julia 1.14.0-rc1 on one thread: a child task's scope, and the thread id of a finished task. A proof showed a third, on two threads: both could switch to one task. All three have been repaired in the definition. What follows says what is true now, and what was wrong. AnTT also proves that a replay which follows a recorded log move by move can meet the engine contract.

The programs are in [programs](programs/README.md), the proofs in [src](src) and the sources in [EVIDENCE.md](EVIDENCE.md). What rc1 and the definition are said to do comes from reading their source, unless a program or a theorem is named. Recommendations are not proved. To check the proofs, run `./antt.sh check --no-cache -j 2 --process-memory 4GiB src` here, with `EVAL_WORK` set to a scratch directory.

## 1 of 3 · What to settle before proving an engine

We recommend keeping the shape of the contract. Scope and thread binding had to be fixed before the layout of a task could be frozen, and now are.

1. Trace every live task's continuation. Start with program and scheduler roots, every thread's current and chosen tasks, and pending deliveries. Follow a task object to its suspended record, including pending calls, handlers and caught values. Publish the new root before dropping the old one. In t001 the parent resumes while the child is suspended inside a catch. Walking only running stacks misses the caught box needed for 42. An unreachable task need not live forever.

2. Give scope one meaning. The task object's scope and the running scope must agree wherever that can be observed. This covers writes before the start, entry, leave and unwind. The definition keeps the scope in the task object alone, and a handler remembers the one to go back to. In t002 the parent resets a child's scope before starting it, and rc1 and the definition return `(1,0,0)`. While the definition kept a private copy as well, it read a stale one and returned `(1,1,0)`.

3. Separate binding from "started". Give a task an optional thread id and require distinct current owners. A nomination alone gives no ownership. Claim or validate the binding atomically before transfer, and release a migratable task only after handoff. The definition does so now. In t005 a finished nonsticky task reports 0, as in rc1. It used to report 1, since one flag stood for started and bound. A switch claims its target. In the hand-built `Switch.one_winner` two threads name one task, the first to move gets it, and the other stays with its own (`Switch.reverse` has the other order). `Switch.refused` has the error that the loser's handler catches, worded as rc1 words it. Before, both switches took the task. For every log from a boot, `Ownership.from_boot` in [the definition](../definition/src/Ownership.antt) says that no two threads run one task.

4. Count definition moves in the log. A shortcut must match a known part of the log or split before the next input. In t007 one extra move installs a handler. Record thread choices too. In `Switch.same_talk` two workers get the same sequence of clock answers. Changing who receives which changes the main return from 11 to 22. Both public tags say `came_back`.

5. Check admission at each pause. Fix the policy before choosing an engine. A collector needs decisions that stay the same when dead data is removed. The policy must include who owns an outstanding operation. t004 wakes through a queue. t009 can take an interrupt in the scheduler. Defer delivery during a handoff until cleanup is defined. In `Switch.still_chosen` a handler skips the switch but leaves the nomination.

6. Expose shared effects to the proof about order. Use read and write verbs for claims and wakes, or extend the conflict test. A claim is such a write now, so the two switches of `Switch.claims_clash` conflict and their order matters. `Claims.different` in [the definition](../definition/src/Claims.antt) says for all programs that two moves which don't conflict never claim one task. Before, both only read the target, and no conflict showed. Wakes still do nothing in the definition. An object gets its number and its address when a program first asks, and even first asks on *different* objects write one counter. So asking conflicts with every other move that asks ([numbers](../numbers/README.md)). A question asked again needs no such conflict, but the test doesn't tell them apart.

We rejected three ideas. A second scheduler would duplicate the queues of `Base`. A host input for scheduled errors would bypass their ownership rules. A global join would hang t006. Worker creation, migration policy, timers, fairness and weaker memory orders can wait. Premises that assume one thread should stay explicit. New primitives still need local proofs.

---

## 2 of 3 · A pause and what may follow

| Owner | What survives |
|---|---|
| Task | Frames, locals, statement results, pending calls, handlers with saved scope and world, caught exceptions and traces. Dynamic scope, task-local storage, world, five random words and allocation history follow the task. |
| Thread | Number, current task and nominated successor. In rc1 also pool, parking state and a separate random source for queue selection. Signal deferral and finalizer inhibition live in thread storage but travel with the suspended execution. |
| Shared | Heap objects including visible `Task` fields, result and completion flag. Locks, channels, queue links, definitions and the run's ending. |

A child inherits scope and world when it is constructed. Its handlers, caught list and task-local storage start empty. Only the parent's fifth random word advances for the split (t003). In `world.jl` a method added before the child starts enters the shared history. The child sees the old method on an ordinary call and the new one through `invokelatest`. The definition saves worlds on frames and pending calls. Unwinding restores the handler's scope and world. Signal and finalizer masks currently do nothing in the definition.

With one thread, the driver advances the current task one move at a time. A move can run a statement, enter a pending call or handle an outside input. `Base` enqueues, pops local work, names a successor and switches. A direct yield to a task can bypass the queue. Making another task runnable need not switch to it. In t004 the notifier still has the lock. In t008 both spawns use the only worker's queue.

In the definition, every log from boot stays on one thread, as `Switch.from_boot` proves. A raw move at index 1 leaves such a state unchanged, and replay rejects the missing slot. Both examples with two workers therefore start from hand-built states.

For a first parallel profile we propose that the driver choose one enabled worker per whole move. Ordinary work needs a nonwaiting slot. Follow the rules of `Base` for pool, sticky affinity, queue and claim. A parked current task may already be queued, so recheck work when parking, or an enqueue can be lost. A failed claim leaves one owner, and `Base` retries or handles the switch error. Either producer in t008 could put first. This gives a serial order that respects synchronization. It does not claim to cover every hardware order.

To replay, fix image, initial call, dice, profile, judge and policy. Seed scheduler randomness per worker or log its draws. Record ordered `(thread, Input)` pairs, including quiet runs, answers, throws and event numbers. The prefix determines the current task. Preserve the order of outside effects even when moves commute on state.

An engine turn can hide zero or many moves. The theorem for several threads gives a matching execution, and another engine could choose a different one. [Replay.antt](src/Replay.antt) supplies an exact mode. Each live slot asks for one instruction from the driver and shows any real pending request inside it. One `reply` carries one `Input`. Extra quiet work changes nothing. [Reference.antt](src/Reference.antt) proves that an interpreter keeping the whole state, with unlimited storage, meets the contract in [Contract.antt](src/Contract.antt). Fast engines still owe a proof that they follow the selected log.

---

## 3 of 3 · Throwing, waiting and ending

Deliver an exception at a boundary. After the recorded prefix, `interrupts e` takes one move of the named thread and throws into the task then running there. Log delivery, cause and payload. Accept only closed exceptions or references that are already live. The raw step does not enforce these restrictions.

* **Ctrl-C.** On Linux a noninteractive rc1 file normally exits on SIGINT. With catchable delivery enabled, a single signal targets Julia thread 1 (index 0). Deliver it at a permitted safepoint or interruptible wait, subject to deferral. In `signal.jl` the child caught it. An unfinished task can host the idle loop. An internal scheduler task can instead try to forward an interrupt.
* **Limit.** Ordinarily the run stops outside Julia, without unwind or `finally`. A host can opt in to inject an exception at the chosen call boundary, and replaying with more room keeps that input. In t007 a test injection after 10 quiet moves escapes. After 11 the same `StackOverflowError()` reaches a handler, and eight more moves return 42.
* **Scheduled error.** For a known wait, `Base` unlinks the waiter, stores the exception and a flag, and enqueues it. On resumption it clears the payload and throws. Condition cleanup restores the lock (t004). Before the first start, the error skips the body. The two host throws share one input, and this case needs none.

There are two kinds of wait. A task blocked on Julia data can yield its worker. A pending `waiting p` occupies that worker, while others may proceed. Answer it once, only for that outstanding ask, identified by its log position. The answer finishes the operation that asked. The statement isn't run again ([Wait.answer_finishes](src/Wait.antt)). If cancellation wins, retire the ask and discard late answers, even for identical requests. If an effect has committed, finish its reply before throwing.

A normal `happens n` return restores the saved work, including a wait. Before running a finalizer early, check its registration, inhibition and that no strong program root reaches the target. Leave the registry link to the target out of that test. Keep the payload until delivery.

A wait can last forever. t009 has no notifier, and rc1 stayed silent until the test ended. The definition asks for `event`. A quiet input makes no progress, and a zero reply leads back to `event`. An interrupt enters a handler and abandons the request. A tool can report this as a waiting prefix that can be resumed. No fairness or eventual answer follows. A timer (t011) still stops the definition at `jl_global_event_loop`.

The main task can finish first. In t006 one child waits and one is newly queued, and rc1 exits successfully. A return from main, an uncaught exception there, an explicit exit or a stop of the definition freezes the run. Normally a child publishes success or failure and runs the completion hook. A join may expose its failure (t001). Shutdown hooks give no promise to finish every child.
