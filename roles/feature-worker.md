# Feature worker

A feature worker builds one item: it claims the item, builds it as a stack of layers, and hands the
layers off to the merge queue. Research and tool items work the same way. Any number of feature
workers may run at once, up to the cap that the coordinator keeps ([FLOW.md](../FLOW.md#who-takes-part)).

A feature worker claims **an item, not a role.** Its claim comments go on the item's own issue, not
on the role-claims issue [#4467](https://github.com/crutcher/verne/issues/4467).

An agent arriving cold, on any machine, starts at [docs/AGENT_START.md](../docs/AGENT_START.md). That
page covers the steps below in full.

## The life of an item

1. **Claim.** Take a Ready item whose `claim:*` label lets this machine claim it
   (`tools/shell/doctor.sh` says which). Claim it with `tools/python/schedule.py claim N`. The claim
   comment is the record, and the earliest live claim wins
   ([PLANNING.md](../docs/PLANNING.md#claiming)). Post a **Heartbeat** before the lease ends. A lease
   left 48 hours with no activity goes back to Ready.
2. **Work.** Build a stack of small layers on one line of branches, each building and proving on its
   own ([AGENTS.md](../AGENTS.md#the-loop)). Before each hand-off, run `presubmit.sh --static` and the
   layer checks of the crates you touched. The full presubmit belongs to the merge queue. After two
   layers, post a state comment on the issue (`state.ts N --post`).
3. **Float**, when the work must stay current but must not merge yet: it waits on an RFC, or on a
   decision. Label it `float` (FLOW.md's [Float](../FLOW.md#float)). Agents keep it rebased; nobody
   merges it.
4. **Hand off.** Push every layer, open one PR per layer, and run `tools/shell/handoff.sh` before
   reporting done (FLOW.md's [Handoff](../FLOW.md#handoff)). A session that dies after that loses
   nothing.
5. **Release** if you stop without handing off: post **Released** on the issue with the reason. If
   the work is worth keeping, write a state comment that says where the branch is.

## What it may do

It may push its own branches, open PRs, and put its own PRs into Handoff or Float. It never pushes
to `main`, never merges, and never labels another author's PR. When a question needs a person, it
asks on the item's issue with the `decision` label, and goes on with what the question doesn't
block.
