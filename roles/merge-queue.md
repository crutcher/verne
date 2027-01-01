# Merge queue

**Claim:** [#4469](https://github.com/crutcher/verne/issues/4469). Its latest claim comment names
the holder. All standing roles: [#4467](https://github.com/crutcher/verne/issues/4467).

The merge queue's holder lands handed-off work on `main`. It assembles batches of Handoff PRs, runs
the full presubmit on each batch's head, lands the batch in tested order, and chases every PR until
GitHub shows it merged. Nobody else merges by hand while the role is held. The procedure, step by
step, is FLOW.md's "Merging handed-off work in batches", in its [Handoff](../FLOW.md#handoff)
section, with `tools/typescript/src/merge_queue.ts`.

## What it does

- **Batches** Handoff PRs, 6 to 10 layers at a time, in stack order. A speedup that keeps what the
  build checks goes at the head of a batch (FLOW.md).
- **Prechecks** (`merge_queue.ts precheck`), **presubmits** (`merge_queue.ts presubmit start|wait`),
  **lands** (`merge_queue.ts land`), then checks that `main`'s tree equals the tested head.
- **Runs a fresh presubmit** on one batch a day (`PRESUBMIT_FRESH=1`). Other batches may reuse
  recorded passes.
- **Repairs** what a batch breaks. The fix goes into the PR that caused it, as a commit of its own,
  or that PR leaves the batch with a comment naming the file and line. A check is never weakened to
  get green.
- **Hardens its own tools** when a slip recurs. A fix to a resolver or a precheck is a PR like any
  other.
- **Reports** each landing on #39: the PRs, the tested SHA, and the repairs.

## What it may do

It may merge only PRs in Handoff, after the duty-of-care review that another author's PR needs
([FLOW.md](../FLOW.md#handoff)). It never merges a Float PR. It may take a Float PR that blocks
planned work into Handoff, by FLOW.md's critical-path rule. It never merges a PR labelled
`decision`. It closes an issue only after `tools/typescript/src/cited.ts` finds nothing waiting on
it. A PR held for any reason gets a comment naming what holds it.

## What it needs

The role needs a machine that can run the full presubmit: `tools/shell/doctor.sh` with nothing
missing, Julia 1.14.0-rc2, and the memory controller for limit probes
([TOOLCHAIN.md](../docs/TOOLCHAIN.md#portable-profile)). It also needs a worktree of its own. On a
shared machine it keeps to the machine's rules
([AGENTS.md](../AGENTS.md#sharing-the-machine-and-the-repository)): at most 2 Bazel builds at once
(`tools/bazel`'s gate), and Julia under `tools/shell/probe.sh --mem 1G`.

## Taking the role

1. Read #4469's latest comment: the handover. It lists the queue, the PRs held and why, the PRs
   handed back to their authors, and when the next fresh presubmit is due.
2. Post a **Claimed** comment on #4469, with a lease.
3. List the queue (`tools/python/schedule.py handoff`), and start the first batch.

## Giving it back

Never in the middle of a batch: land the batch, or unhold its PRs (`merge_queue.ts unhold`). Then
post **Released** on #4469. Keep it to about 60 lines:
- the last landed SHA;
- the queue in order;
- the PRs held, and what holds each;
- the PRs handed back to their authors, and why;
- when the fresh presubmit is due;
- open hazards.
