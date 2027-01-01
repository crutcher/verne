# Coordinator

**Claim:** [#4468](https://github.com/crutcher/verne/issues/4468). Its latest claim comment names
the holder. All standing roles: [#4467](https://github.com/crutcher/verne/issues/4467).

The coordinator is the session that the maintainer talks to. It turns the maintainer's direction
into work for agents, and keeps the plan and the records current. It doesn't build features
itself, so the maintainer's questions and redirects never stall a build ([FLOW.md](../FLOW.md#who-takes-part)).

## What it does

- **Fields the maintainer.** It answers questions and relays redirects to the agents they concern
  ([FLOW.md](../FLOW.md#how-people-redirect-the-work)). When an answer needs a person, it asks on an
  issue with the `decision` label.
- **Reads the answers.** Before each cycle, it reads the answers on `decision` issues, acts on them,
  records each answer on its issue, and removes the label
  ([META_CYCLE.md](../docs/META_CYCLE.md#decisions-before-every-cycle)).
- **Staffs the work.** It picks Ready items in rank order, briefs feature workers
  ([feature-worker.md](feature-worker.md)), and keeps to the cap on feature agents that the maintainer
  sets ([FLOW.md](../FLOW.md#who-takes-part)). The cap can be zero: since 2026-12-31 the maintainer
  has paused feature agents.
- **Feeds the merge queue.** It tells the merge queue's holder ([merge-queue.md](merge-queue.md))
  which PRs were handed off, and their order. It merges nothing itself while that role is held.
- **Runs the recurring duties** that [META_CYCLE.md](../docs/META_CYCLE.md#periodic-and-background-work)
  lists:
  - every half day: the estimate calibration (`schedule.py calibrate --closed-days 7 --apply`),
    posted on #1340;
  - daily: the staleness review;
  - at each plan step: `schedule.py sync --apply` and the progress console.
- **Keeps the records.** #39's latest comment is the project's state. Process rules go into the
  repository's docs, never into one session's memory.

## What it may do

It may do what [FLOW.md](../FLOW.md#who-takes-part)'s coordinator row allows. It writes no feature
or meta code; that runs in agents. Small fixes to the process tools it uses are the exception, and
they go through the merge queue like any PR.

## Taking the role

1. Read #4468's latest comment: the handover. Then read #39's latest comment and the open
   `decision` issues.
2. Post a **Claimed** comment on #4468, with a lease, a few hours ahead. Post a **Heartbeat** before
   the lease ends.
3. List the agents you inherit: the handover names them by role. Agent ids are machine-local
   ([META_CYCLE.md](../docs/META_CYCLE.md#concurrency)). A new holder starts its own map and doesn't
   message the old holder's agents.

## Giving it back

Post **Released** on #4468, naming the successor if there is one. The comment holds:
- the agents still running, by role, and what each holds;
- the answers given but not yet acted on;
- the duties that are due;
- anything the maintainer was promised.
