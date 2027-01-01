# Flow: how work moves, and who may move it

The process policy for people and agents, decided by the maintainer on 2026-12-24. It says who
does what, how a piece of work moves from an idea to `main`, and what each label on a pull request
means and allows.

The other process pages:
- [CONTRIBUTING.md](CONTRIBUTING.md): the mechanics of one change, from branch and checks to merge.
- [docs/PLANNING.md](docs/PLANNING.md): where the plan lives, and the work queue's rules.
- [docs/META_CYCLE.md](docs/META_CYCLE.md): when each recurring duty happens.
- [docs/AGENT_START.md](docs/AGENT_START.md): one page for an agent arriving cold, on any machine,
  to claim, build and hand off one item.

## Who takes part

| Who | Does | May claim | May merge |
|---|---|---|---|
| **The maintainer** (crutcher) | Sets direction, answers `decision` issues, hands work off, and redirects agents at any time | Anything | Anything |
| **Contributors** (other people, such as napes) | Open issues, RFCs and pull requests, and hand their own work off | Claimable binds agents, not people | Their own work, as the maintainer allows |
| **The coordinator** (one Claude session, in the main checkout) | Fields the maintainer's questions, ranks and schedules, starts agents, runs the full presubmit, assembles stacks and merges them, and runs `schedule.py sync --apply` at plan steps. It writes no feature or meta code itself: development runs in agents, so the maintainer's review and redirects don't stall it (the maintainer, 2026-12-24) | Items for its pool | Its own and its agents' PRs, and PRs in Handoff |
| **Agent sessions** (one per pool worktree on the maintainer's machine; at most 2 feature agents at once since barrier #3379 closed on 2026-12-30, besides the merge lane, [PLANNING.md](docs/PLANNING.md)) | Build one claimed item each on its own branch, run the checks below the full presubmit, open their PRs in Handoff, then report back | Any Ready item: `claim:local`, `claim:maintainer` or `claim:any` | Nothing: they never push to `main` or merge |
| **Remote agents** (the maintainer's agents on other machines: cloud sessions, another workstation) | The same as agent sessions, started without the coordinator: they pick from the queue, claim, build under [TOOLCHAIN.md's portable profile](docs/TOOLCHAIN.md#portable-profile), hand off, and watch their issue for redirects | Ready items labelled `claim:any` or `claim:maintainer` (the default), never `claim:local`, and only those `tools/shell/doctor.sh` allows | Nothing |
| **Contributors' agents** (a contributor's own agents, such as napes's, under the contributor's account) | The same as remote agents, under the same claim and handoff rules. They edit the project's fields (Status, Agent, Claimable and the rest) as remote agents do: napes is a writer on the project (the maintainer, 2026-12-28: "We need to give napes agents access to editing the project") | Ready items labelled `claim:any`, and only those | Nothing. Their PRs are the contributor's work, which the maintainer's agents review under the duty of care for external PRs, and update or merge only in Handoff |

**Roles.** The coordinator and the merge queue are standing roles: one session holds each at a time,
for the whole project. Each role's page is in [roles/](roles/README.md), and who holds it now is on
the role-claims issue [#4467](https://github.com/crutcher/verne/issues/4467). Feature workers claim
items, not roles ([roles/feature-worker.md](roles/feature-worker.md)).

Who may claim an item is its **Claimable** value, a `claim:*` label mirrored by a project field
([PLANNING.md](docs/PLANNING.md#claiming)). An agent off this machine starts at
[docs/AGENT_START.md](docs/AGENT_START.md).

The coordinator's agents work in a fixed pool of worktrees under `.claude/worktrees/`, which are
reused, not re-created, so their Bazel and kache state stays warm (the maintainer, 2026-12-24:
"recreating a worktree means recreating the bazel and kache links; it's better to reuse worktrees
than make/drop/re-make them").
- **At most 2 feature agents at once** (the maintainer, 2026-12-30, when barrier #3379 closed). The
  merge lane doesn't count. #3687's E-plan, the current directed foundational change, takes them
  first ([PLANNING.md](docs/PLANNING.md#directed-foundational-changes-first)). A slot isn't refilled
  while 2 feature agents run. Before: at most 4 from 2026-12-27 (the maintainer: "incrementally (not
  refilling a lane as they empty) pull the workers down to 4 work trees. We're seeing too much churn
  from the rework impact and the parallelism is costing us too much at this point"); then, from
  2026-12-29 to 2026-12-30, the slots were shut and one agent (role `rework`) built and landed all
  work. Why a cap: with 12 in flight, stacks overlapped on shared files (README rows, generated keys,
  eval_ir), so every batch forced rebases, ports and dropped PRs.
- **Starting an agent:** it gets no isolated worktree of its own. Its brief names a free pool
  worktree, and it checks there that `git status` is clean, then starts its branch with
  `git switch -c crutcher/<ref>/<name> BASE`. The coordinator records which worktree each
  running agent holds ([META_CYCLE.md](docs/META_CYCLE.md#concurrency)).
- **Before resuming a finished agent,** check that its old worktree hasn't been given to another
  agent, and if it has, name a free one in the message. On 2026-12-25, an agent resumed in a
  worktree that another agent then held mixed the two trees, and the builds in that window were
  invalid. A worktree that is
dropped is dropped with `tools/shell/drop_worktree.sh PATH`, which expunges its Bazel output base
(14–40 GB) first; a bare `git worktree remove` leaves the base behind (#3245). The coordinator runs
`tools/typescript/src/bazel_bases.ts` daily: orphan bases removed, bases idle for 3 days cleaned.

**Branches.** `<login>/<session ref>/<name>` is the preferred style: `crutcher/a469d9/agent-start`
for the maintainer's agents, `napes/7f3a21/union-vararg` for a contributor's. A ref that might
collide across machines may carry a short machine tag (`crutcher/cloud-3fa9c1/...`). The style is
**not enforced**: the claim comment names the branch, whatever it is, and that is what the tools
read.

## The flow

```
            issue filed ──► Backlog ──► Ready ──► In Progress ──► In Review ──► Done
                               ▲          ▲            │                │
                               │          │            ▼                │
   someone's finished work ──► Handoff ───┘      decision? ──► maintainer answers
   (PR or RFC)        ▲   triage at a plan step
                      │   (or closed as superseded)
   work to keep ──► Float
   current, not yet merged
```

1. **Filed.** An issue joins the project by the *Auto-add* workflow, in Backlog. It gets a type
   (Task, Bug, Enhancement, Epic, RFC, Upstream report or Log), a `domain:*` label and an `area:*`
   label when it is filed.
2. **Ready.** At a plan step an agent moves an item that meets PLANNING.md's Ready bar to Ready, and
   gives it a Rank.
3. **In Progress.** A session claims it with a **claim comment** on the issue, which is the claim's
   record: `tools/python/schedule.py claim` posts it, settles a race by comment order, and sets
   Status and the Agent field where the account can. A claim whose lease ends with no activity for
   48 hours goes back to Ready ([PLANNING.md](docs/PLANNING.md#claiming)).
   An item may start beside other claims by the overlap rule: only claims In Progress hold their
   paths, a crate takes two at once, and an issue labelled `claim:exclusive` holds its crates alone.
4. **In Review.** The work is up as a PR, or a stack of PRs, one per layer.
5. **Done.** The PR merges and closes its issue. Done goes only on closed issues: the project's
   *Auto-close* workflow closes any issue that is set to Done.

Three side paths:
- **A decision.** A question only the maintainer can answer goes on the issue with the `decision`
  label, and the item stays out of Ready until it is answered.
- **Handoff.** Finished work by someone else comes in through Handoff (below).
- **Float.** Work that should stay current with `main` but must not merge yet waits in Float
  (below), until a person moves it to Handoff or takes it back.

## Labels on pull requests

A PR carries only **flow labels**. These say what may be done with the PR. What the work *is*
(area, domain, kind, upstream and so on) goes on its issue, not on the PR.

| Label | Means | Added by | Removed by | Allows |
|---|---|---|---|---|
| `handoff` | Handed off: the author is done with it, and the maintainer's agents may take it from here | The maintainer, or the PR's author, including an agent session for the PRs it wrote. **Never an agent for anyone else's work** | The author or the maintainer, to take the work back; it ends when the PR merges or closes | Agents may rebase it, push to its branch, close it as superseded, and merge it |
| `float` | Keep it up to date, but don't merge it yet | The maintainer, or the PR's author, or the author's own agent if the author has told it to. **Never an agent for anyone else's work** | The author or the maintainer, to take it back, or when moving it to `handoff`; also the merge driver, moving it to `handoff` when it is on the critical path (see Float) | Agents may rebase it and push to its branch, and nothing more: never merge or close it |
| `in-batch` | A merge lane holds it in a batch: its commits are tested and land as they are (#2330) | `merge_queue.ts range --record`, with a comment naming the lane | `land` when it merges; `merge_queue.ts unhold` when it leaves the batch | Nothing but the lane's own pushes: `tools/typescript/src/push.ts` and the pre-push hook refuse a force-push to its branch |
| `mergeable` | Rebased on current `main`, and the full presubmit passed on its exact head | Whoever ran the presubmit, after reading the verdict | Anyone who pushes to it, since a new head needs a new pass; also when `main` moves under it with a conflict | A merge, in its stack's order, by whoever may merge it |
| `decision` | Waiting on the maintainer | Anyone who reaches a question only the maintainer can answer | The session that acts on the answer, citing it | Nothing: a PR with `decision` is not merged |
| `claim:exclusive` | The issue's work changes a shared table (the builtins' op numbers, a driver's wire format), so its claim holds its crates alone ([PLANNING.md](docs/PLANNING.md#claiming), the overlap rule) | Whoever files or plans the issue | Whoever finds it no longer true, with a comment | Nothing else to start in its crates while it is In Progress, nor it while anything else is |

Retired labels: `status:in-progress`, `status:ready-for-review` and `status:blocked`. The project's
Status field and GitHub's blocked-by links replace them, so don't add them. The tools remove them
where they find them.

**Draft PRs** are work in progress. Nobody but the author touches a draft unless it is in Handoff.
The RFC drafts (`rfc/*` branches) are the usual case.

## Handoff

Handoff is how finished work by someone other than the maintainer's sessions joins the plan. That
includes a contributor's speculative stack, an RFC, or a branch an old session left behind. Such
work may have gone stale against `main`, or it may be a submission waiting for a place in the queue.

**Authority.** The maintainer's agents may update or merge **another person's PR only while it is in
Handoff**, and may update but never merge one in Float. Outside those two they may read it, test it
locally and comment, nothing more. An agent puts only its own PRs into Handoff, never anyone
else's: for another author's work the permission always comes from a person.

**For people: handing work off.**
1. Put the `handoff` label on each PR. For a stack, label every layer.
2. Set the PR's project Status to **Handoff**; a contributor and their agents set it themselves. If
   the PR isn't in the project, or for an older PR handed off by label alone, the label is enough:
   the next triage adds it and sets the Status.
3. Optionally, say in a comment what you'd like done: merge as is, refresh against `main`, or treat
   it as a proposal.

To take work back, remove the label. Agents stop at their next step, and say what they had changed.

**For agents: finishing side work.** An agent session hands its own work off **before** it reports
completion, so the work stays visible on GitHub if the session dies:
1. Push its branch to `origin` (never `main`). For a stack, push every layer's branch.
2. Open one PR per layer. The bottom layer is based on `main`, and each layer above on the branch
   below it. Title each PR with its commit's subject. The body says what changed, how it was
   checked, which issue it serves (`Closes #N` for a layer's sub-issue), and the session URL.
3. Put each PR into Handoff with `tools/shell/handoff.sh --agent REF PR...`: the `handoff` label,
   Status **Handoff**, and a `**Handed off** #A, #B` comment on each issue the PRs close or name.
   An account that can't write the project gets the label alone, and the next `schedule.py sync --apply`
   sets the Status; contributors' agents with project access (napes's, since 2026-12-28) set it.
   Run `schedule.py review N` on the issue, which moves it to In Review.
4. Then report to the coordinator, with the PR numbers.

The coordinator then integrates them like any handed-off work: the full presubmit on the top of the
stack, `mergeable`, and the merge in order. A session that dies after step 3 loses nothing; one
that dies before it leaves its branch, which the next triage finds by its claim comment.

**The duty of care for external PRs** (the maintainer, 2026-12-24: "We have a higher duty of care
when reading external PRs, and determining their impact on the system and our plans; don't assume
that they fit well, or haven't been subsumed by later work"). A clean rebase and passing checks
don't show that a PR still belongs: it was written against an older `main` and older plans (#1061
was replaced by #764's design, and its refusal guard hid the live bug #1422). Before rebasing or
merging another author's PR, read its whole diff and assess:
- what it changes, and every claim it makes: contracts, axioms or `unproved`, gates, tools;
- whether `main` or work in flight already does all or part of it, in another form;
- whether it fits the current design: the ADRs, docs/design, the RFCs, and the TypeScript tooling
  direction (#829);
- libraries or lemmas it duplicates;
- its effect on the queue and the ranks.

Write the assessment in a comment on the PR. Ask the maintainer about anything risky, obsolete or
partly subsumed before integrating it.

**For agents: triage, at each plan step.** `tools/python/schedule.py handoff` lists Handoff items with
their stack, base branch, age and mergeability. For each stack, bottom layer first:

| Finding | Outcome |
|---|---|
| Still applies, and merges cleanly or with small conflicts | Ready, ranked like any item. Its issue is the item; the PRs are its layers |
| Still applies, but needs real rework against `main` | Backlog, with a comment listing what changed under it |
| Changes a design, an RFC or a declared difference from Julia | `decision`, with the question on the PR or its issue |
| Superseded by work already on `main` | Closed, with a comment naming what replaced it |

Each outcome gets a comment on the PR saying what was found and why.

**Updating and merging handed-off work.**
- **Rebase on the PR's own branch**, keeping the author's commits and authorship. Don't open a copy
  under another branch name: the PR's history and review stay in one place.
- When a stack's lower layer merges, retarget the next layer's base to `main` and rebase it.
- Run the full presubmit on the top of the stack, add `mergeable`, and merge in order with
  `gh pr merge N --squash`, as for any stack ([CONTRIBUTING.md §5](CONTRIBUTING.md#5-commit-submit-merge)).
  The squashed commit keeps the author's name, and the PR body credits them.
- Work that is in flight has priority. If a Handoff stack changes files that a claimed item is
  changing, it waits until that item merges, then rebases onto it.

**Merging handed-off work in batches.** The coordinator's merge agent lands Handoff PRs 6 to 10
layers at a time, with `tools/typescript/src/merge_queue.ts` (#1741). The merge lanes own the
queue (the maintainer, 2026-12-25: "the merge coordinator agent should assemble stacks, and verify
them via local presubmit on the head. once it sends them up, it should investigate why they don't
become ready, which might be merge errors as well as CI issues, and auto-repair them. the merge
coordinator agent should work to be more robust against this form of slippage"):
- nobody else hand-merges in parallel with them;
- a lane chases each PR until GitHub shows it merged, and repairs what blocks it: conflicts, CI
  failures, drafts, wrong bases, unlinked stacks, stale branches. It never weakens a check to get
  green;
- hardening its own tooling is part of the role: the merge queue, its resolvers, and cheap prechecks
  before the long presubmit. Why: batches kept slipping after a green presubmit, from resolver
  residue, stacks GitHub refused to merge, and table conflicts between parallel PRs.
- speedups that keep what the build checks go first; a small, restorable churn is acceptable, with
  the restore filed. A PR that speeds up the build or the tests goes to the head of the next batch
  if no contract is weakened, no proof or test is dropped or made weaker, no coverage is lost, and
  the same tests pass, compared by name; the lane checks its description for these before batching
  it. Acceptable churn: other PRs rebased over moved tests, a conflict resolved in-batch, a test
  reshaped, a small gap with an obvious way back, whose restore issue is ranked right behind it and
  named in the landing post on #39. A large loss, or one with no clear way back, is held. Not at all
  costs: we take process improvements, large ones above all, because they make all later work
  cheaper (the maintainer, 2026-12-30, #4283).
 One branch of one's own ships
with `tools/shell/ship.sh` instead; a batch is for others' handed-off layers, or many of one's own.
1. **Assemble** on a local branch from `origin/main`: `merge_queue.ts range --record PR...` gives
   each PR's own commits and holds each PR in the batch (the `in-batch` label, and a comment naming
   the lane, `--lane L`; `unhold PR...` lets go of one that leaves the batch unmerged); `merge_queue.ts pick SHA...` picks them in order. A conflict it can't
   resolve line by line stops it, for a faithful hand repair that keeps both sides' intent.
2. **Precheck**, minutes: `merge_queue.ts precheck` catches the clashes no single layer has, such as
   two layers importing one name, a name or module one layer removed that another still uses, a
   generated file one layer's change made stale, or an unsupported program that another layer's
   change made run. It also finds stale ports (#2015), which git merges silently or a hand repair
   resolves the wrong way: a layer that deletes, moves or ports a file that `main` or an earlier layer
   changed after the layer's base (it names the commits the deletion would drop); a layer that edits
   a file `main` or an earlier layer deleted or moved (it names where it went); and two layers that
   move or delete one file differently. Port the change by hand, then add a line `Repaired: PATH` to
   that fixup commit's message, and precheck passes the file. After a hand repair in a `.rt` or
   `.antt` file, add `--build-changed`: it builds the code of the crates the batch changed (no
   proofs), so a syntax slip fails in minutes, not after the presubmit's build (#2685).
3. **Presubmit**, the full one, on the batch head: `merge_queue.ts presubmit start HEAD NAME`, then
   `presubmit wait NAME`. The batch must sit on today's origin/main: after a landing, rebase a batch
   built on the old head onto the new one, whose tree is the same; `start` refuses otherwise, since
   the mutant sample reads the crates changed since the merge base. On a failure, the fix goes into
   the PR that caused it, as a commit of its own, or that PR leaves the batch with a comment saying why.
   On a pass, `merge_queue.ts coverage NAME` commits the pass's coverage map of Julia's tests
   (`docs/design/julia-tests-coverage.json`, from the presubmit's `julia_tests.ts check --all`) onto
   the batch, a commit that changes that file alone, and prints the head to land (#3236).
4. **Land**: `merge_queue.ts land HEAD PR=SHA,...`, in tested order, from the worktree where
   `range --record` assembled the batch (2026-12-28): the recorded picks live in that worktree's
   `build/merge_queue/`, and `land` fills in and checks each PR's commits from them. A PR's top commit alone is enough: `land` fills in its lower commits and the batch's fixups on them, says so, and stops when a list given in full differs (#2427). Each PR's branch is rebuilt from
   exactly the tested commits, and it ends only when `main`'s tree equals the tested head.
5. **Chase** each PR until GitHub shows it merged, and comment on #39 with the batch.

## Float

Float is for work that should keep up with `main` but must not merge yet. Examples: a stack that
waits on an RFC's acceptance, a speculative branch the author wants to keep alive, or an RFC draft
whose code should keep building.

**For people.** Put the `float` label on each PR (every layer of a stack), and set its Status to
**Float**. To let it merge, swap `float` for `handoff` and set Status to Handoff: it is then
triaged like any handed-off work. To take it back, remove the label.

**Claiming a Float PR on the critical path** (the maintainer, 2026-12-30: "A float can be moved to
handoff, so the merge driver could choose to claim it, if it is in the critical path"). The merge
driver may swap `float` for `handoff` on a PR that blocks planned work, with a comment on the PR
naming what it blocks and citing this rule. It is then batched like any hand-off, at its head as it
stands when the batch is recorded. Until then its author can put it back in Float, and the driver
re-reads every PR's labels just before recording a batch and again just before each squash, so a
late `float` stops it.

**For agents.** At each plan step, and after a merge that touches a Float PR's files:
- rebase it onto the current `main`, on its own branch, keeping the author's commits. A stack is
  rebased bottom layer first, each layer onto the one below;
- run `tools/shell/presubmit.sh --static`, and the builds and tests of the crates it changes. The
  full presubmit is not needed, because nothing merges from Float;
- comment only when something changed: what was rebased, and what conflicted. A conflict that
  needs the author's judgment is left unresolved, with a comment saying where it is, rather than
  guessed;
- when that judgment has been given and an agent takes the work over, say so **on the Float PR
  first**: what was chosen, by whom, and that the work has started. The author may be working on the
  same question.

**Re-examining Float work** (the maintainer, 2026-12-25). Porting a Float PR forward is also the
time to re-read it with the duty of care given to any external PR: does it still fit the design,
has later work subsumed part of it, and what would it change in the plan? Record the verdict in the
rebase comment.

**When a Float PR needs significant rework**, such as a redesign against later decisions, a split, or
code that main has replaced, don't rewrite it on its own branch. Make a **new branch** from `main`
(and a new PR), and **cross-cite** the two: the new PR's body names the Float PR it reworks, and
the Float PR gets a comment that names the new branch and PR. The original stays in Float,
unchanged, as the record of the author's design, until its author or the maintainer closes it or
takes it back.

A Float PR never gets `mergeable` and is never merged or closed by an agent while it is in Float (the
merge driver's claim above moves it to Handoff first). When a Float stack
and a claimed item touch the same files, the claimed item wins, and the Float stack is rebased onto
it after it merges.

## How people redirect the work

- **On an issue:** a comment on the item's issue. The claiming session reads it at its next step.
- **By a redirect comment:** the coordinator (or the maintainer) posts one of two claim comments on
  the claimed issue, which reach any agent, on any machine, whoever started it:
  - `` **Redirect** to `<login>/<ref>`: <what to change> ``: change course, as said;
  - `` **Revoked** `<login>/<ref>` (<reason>) ``: stop. The claim ends there.

  Every agent rereads its claimed issue's comments **at each layer boundary**, beside META_CYCLE's
  decisions check, and before it pushes. A Redirect or Revoked newer than its last read is acted on
  first, and acknowledged with a comment on the issue. A revoked agent stops, and says on the issue
  where it stopped and which branch holds what it had.
- **On a decision:** answer on the `decision` issue. The coordinator checks those before each cycle.
- **Directly:** a message to the coordinator session. It relays to its own agents, by message, and to
  any other agent by a redirect comment. An agent that is redirected mid-layer finishes or abandons
  that layer cleanly, with no half-made commits.
- **Taking an item off the queue:** set its Status back to Backlog, with a comment (and a `**Revoked**`
  comment if an agent holds it).

The coordinator never merges anything that carries `decision` or `float`; a Float PR on the critical
path is claimed into Handoff first, by the rule in Float. It never lets an agent
change another author's PR unless that PR is in Handoff or Float.
