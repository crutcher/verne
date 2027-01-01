# Roles

The jobs an agent session can be given in this project, one page each. A page says what the role is
for, how a session takes it and gives it back, what it may and may not do, and where its rules live.
It points to [FLOW.md](../FLOW.md), [docs/PLANNING.md](../docs/PLANNING.md) and
[docs/META_CYCLE.md](../docs/META_CYCLE.md) for the rules themselves, so nothing is stated twice.

| Role | Held by | Claimed on | Page |
|---|---|---|---|
| **Coordinator** | one session at a time, for the whole project | [#4468](https://github.com/crutcher/verne/issues/4468) | [coordinator.md](coordinator.md) |
| **Merge queue** | one session at a time, for the whole project | [#4469](https://github.com/crutcher/verne/issues/4469) | [merge-queue.md](merge-queue.md) |
| **Feature worker** | any number of sessions, one item each | the item's own issue | [feature-worker.md](feature-worker.md) |

## Standing roles and their claims

The coordinator and the merge queue are **standing roles**. One session fills each for the whole
project, so the project needs a record of who holds it. That record is
[#4467](https://github.com/crutcher/verne/issues/4467), with one sub-issue per standing role. The
sub-issue's latest claim comment names the holder.

The comments are the item claim comments of [PLANNING.md](../docs/PLANNING.md#claiming):
**Claimed** (with a lease), **Heartbeat** and **Released**. A role has one extra rule: **the release
comment carries the handover.** It holds the queue, what is in flight, open hazards and the last
landed SHA, so the next holder can start from GitHub alone. Notes kept on the old holder's machine
don't reach the next holder, who may be another person.

Only the maintainer, or the holder releasing to a named successor, moves a standing role.

Feature and research workers claim **items**, not roles. They don't post on #4467.

## Adding a role

A new standing role gets a page here and a sub-issue of #4467, both in the same layer. Each links
to the other.
