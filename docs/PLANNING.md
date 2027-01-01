# Planning: the plan, the queue and the dashboard

The policy for Verne's plan, decided on #1327 (2026-12-24). The plan itself never lives in this
repository. It lives in GitHub issues and the "Verne schedule" project
(https://github.com/users/crutcher/projects/4). This page says how they are kept; [META_CYCLE.md](META_CYCLE.md)
says when.

## Where each part of the plan lives

| Part | Where |
|---|---|
| The order of work | The project's **Rank** field, issue by issue |
| A feature's layers (one per stacked PR) | **Sub-issues** of its issue, ranked in the project like any item |
| Each issue's kind (budget share) | The project's **Kind** field: Feature, Meta or Introspection |
| What state an item is in | The project's **Status** field (below) |
| What blocks what | GitHub's blocked-by links; for open pull requests a link can't name (a PR stack the work builds on), the `waits-on` label and a body line `**Waits on:** #a, #b` |
| Dates | Day iterations, refit from the estimates and the measured room at each plan step: a forecast, never a gate ([below](#day-iterations-are-a-forecast)) |
| The history of the plan | One comment per plan step on the planning log, #1340 |
| Questions for the maintainer | Issues labelled `decision`, or asked directly |
| Reports against Julia or Rattle, or our repaired build of Julia | Issues labelled `upstream-julia`, `upstream-rattle` or `patched-julia`, type Upstream report ([below](#reports-against-julia)): in the project, but in their own view, never in the ranked queue or the trajectory |

No plan data goes in git-tracked files or only in the dashboard's datasets. The dashboard is derived
from issues and the project, and can be rebuilt from them at any time.

### Reports against Julia

| Label | Means | Ends |
|---|---|---|
| `upstream-julia` | A bug in Julia itself | When Julia's own release has the repair; a repair in our build doesn't close it |
| `patched-julia` | Our repaired build of Julia: a mistake in a repair, a decision, a release. Never together with `upstream-julia` | When a release of our build has it |
| `repair:ready` | With either one: the repair is written and waits for our build's next release | At that release |
| `repair:released` | With `upstream-julia`: our build repairs it. A line in the issue says since which release | It stays |
| `repair:parked` | With either one: looked at, and not repaired for now. The issue says why | When somebody repairs it |
| `repair:needs-full` | With `upstream-julia`: small repairs kept losing right answers, so it stays out of our build until a full repair holds. The issue says why | When a full repair holds |

No `repair:*` label means that nobody has repaired it, or not all of it. The `repair:*` labels and the
line between the `repair state` markers are written by a tool from the repairs themselves, for the issues of
the contributor who keeps that build, so don't set them by hand.

Both kinds have type Upstream report, which keeps them out of the queue. **The exception is an issue
with `claim:any`:** it holds work for Verne that anybody may take, so it keeps the type Bug or Task,
and with it a place in the queue. An issue that tracks a release of our build is a Task.

### Day iterations are a forecast

The Day iterations are a forecast for modeling, relative cost and visibility, not a quota or a
gate: an agent never stops, waits or holds back because today's items are done or taken (the
maintainer, 2026-12-25). Work is picked by rank and by what can start (`schedule.py next`, which
never reads the Iteration field); a Day running out of room only moves the forecast.

## Who decides

An agent ranks and schedules (the maintainer, 2026-12-24). At each plan step it re-ranks and
re-schedules, and records the moves in the step's #1340 comment. It may pull a meta item ahead of
the 10:50:40 order when measured evidence shows it pays back within 4 days (`Saves (h/day)`), citing
the evidence on #1340; a small, bounded experiment toward one needs only a stated hunch
([META_CYCLE.md](META_CYCLE.md), "Picking by kind"; the maintainer, 2026-12-25). A call that is the maintainer's
goes to a `decision` issue, or is asked directly.

**Milestones are the agents' to manage** (the maintainer, 2026-12-24: "Milestones are your artifacts
to manage; you can close and re-shuffle them."). When a recheck finds a milestone or its epic with
all its scope on `main`, close it with a comment naming the PRs. Split, merge or reorder milestones
as the plan needs, and report the change in the plan step's #1340 comment rather than asking first.
A change to what a milestone means, such as dropped scope or a new goal, is still a `decision`.

## What goes first

The rules in this section order the queue. The maintainer gave each one on 2026-12-28, and the plan
step applies them when it re-ranks ([Plan steps](#plan-steps)).

### Directed foundational changes first

> "the rework should be the goal for feature slots until complete, except for feature work which
> blocks that rework." (the maintainer, 2026-12-28, of the state/effect/binding rework)
>
> "In general, landing foundational changes should be a priority when they are directed, as other
> feature work built in the interim is generating future migration work." (the same day)

**Why:** the rework had stalled while every slot chased stdlib loading. Each feature built on the
old foundation in the meantime is migration work later.

**How it applies.** While a directed foundational change is open:
- its layers take the feature slots, and other feature work is taken only when a layer of the change
  is blocked on it;
- feature agents still on the old foundation wrap up promptly rather than build more on it;
- its PRs go to the front of every merge batch, ahead of anything not yet in presubmit, in a fast
  batch of their own when that's quicker;
- wrong-answer fixes for code already on `main` still outrank it, and the lanes still land whatever
  is handed off;
- its progress is reported on #1340.

The current one is #3687's effects and regimes plan (the E-plan, with #3686 and #3669). **It covers
the E-plan's foundation only** (the maintainer's answer to #3687's option 1, 2026-12-30): through
E4's inference (#3914), #3669 and #3852. The E-plan's optimizers (E5, E6c, dead cells, folding with
cells, inlining) are feature work, ranked by corpus impact under [coverage before JIT mechanics](#coverage-before-jit-mechanics).
The state/effect/binding rework before it ([ADR 0010](../adr/0010-foreign-call-environment/README.md):
#2479, #2191, #2868, #2486) closed with barrier #3379 on 2026-12-30.

**The serial period (2026-12-29 to 2026-12-30; #3379, #3696).** While barrier #3379 was open, the
rework ran on one agent (role `rework`): it built, rebased, repaired and landed every layer, tools
and docs included, and the other feature slots were shut. Presubmits skipped the mutant sample
(`PRESUBMIT_MUTANTS=0`), and each issue group landed as one stack, with one full presubmit on its
top (#3594). **Why:** the parallel rework tracks had cross-conflicted in shared core files, and the
rebase bounces cost more than the parallelism gained. Its measurements, pick→land time, agent hours,
reruns, conflicts and layers per landing, are summarised in the comments on
[#39](https://github.com/crutcher/verne/issues/39). The planning economics review
([META_CYCLE.md](META_CYCLE.md)) weighs whether the barrier paid for itself.

### Coverage before JIT mechanics

> "Extending parsing/lowering/test equivalence coverage over this surface is a higher goal than the
> JIT mechanics, *because* until we've covered this, we have unmodelled semantics which may force
> redesigns. We don't want to remove the "recursive eval proofs hold space for JIT code" as a thing;
> but the general support goal outside of framework refinement and semantics should be impact ordered
> over this surface" (the maintainer, 2026-12-30; #1340)

"This surface" is the conformance corpus (#4010): Base, the stdlib, and the libraries added to it
(#4082: the AlgebraicJulia packages, DataStructures, OrderedCollections, LogExpFunctions, and their
dependencies).

**Why:** a part of the surface that Verne doesn't parse, lower or run yet may hold semantics the
evaluators don't model. Found late, such semantics can force a redesign of whatever was built on the
old model, and an optimizer is built on all of it. Coverage turns that unknown into known work
first.

**What "JIT mechanics" means** (the maintainer, 2026-12-30):

> "Optimizer transforms are not JIT transforms; a JIT here is a potential future mechanic where an
> evaluator may replace portions of an xcode tree with generated machine code (for some machine or
> virtual machine or bytecode); in a way similar to the incremental way that v8 and Java does. they
> are related"

A JIT is an evaluator feature: it replaces parts of a body's XCode with generated code, piece by
piece while the program runs. Optimizer transforms rewrite XCode into XCode. They are related
because a JIT would consume what the optimizers do: the analyses and the facts kept beside a body
(`XCode.facts`, #4054), and the relation a pass preserves. No JIT work is filed today.

**The tiers.** Feature work is ranked in three tiers, in this order:

1. **Framework refinement and semantics.** The directed foundational change (the E-plan's
   foundation), the phases and passes made real in the code (#4054's layers), `Semantics` and its
   environment (#1688, #1693), and the proofs that hold space for JIT code: the recursion against
   the machine (tail-sim, #1697), the relation a pass preserves (#3908), and sound marks. A fix to
   what a construct means, such as a wrong answer or a world-age rule, is semantics.
2. **General support, ranked by impact over the corpus.** Everything else: what widens the surface
   Verne parses, lowers and runs equivalently, by the corpus's ladder (parse, then lower, then load,
   then equivalent tests), weighted by the refusals a blocker accounts for and the fan-out it
   unblocks (the corpus ranking, #4024, and the [corpus pull](#two-passes)). **Optimizer
   transforms are in this tier** (the E-plan's E5 and E6c, dead cells, folding, reordering,
   inlining; #3687, option 1). No rule puts them last: each is ranked by its measured impact on the
   corpus, such as the share of bodies it fires on or the tests it frees, and one with little
   measured impact ranks low on that evidence. That measure is the value side of
   [optimizers follow semantics](#optimizers-follow-semantics), whose couplings still apply.
3. **JIT mechanics,** as defined above: generating code for parts of XCode, and its tuning. An item
   here is pulled up only on corpus evidence, cited on the item and in the plan step's #1340
   comment.

**The corpus's tooling is ranked with tier 1,** as meta work (#4020 to #4029, #4082), because tier
2's order is read from it. Until its ranking exists, tier 2 is ordered by the measures the
[feature-order review](#feature-order) reads by hand.

**How it combines with the other rules:**
- **[Directed foundational changes first](#directed-foundational-changes-first)** is tier 1's head,
  and holds the feature slots as before. It covers the E-plan's foundation only (#3687, option 1),
  so a slot that the foundation frees goes to tier 2 by impact.
- **Pass 1 of the [two passes](#two-passes) is unchanged.** A tier never orders an item before its
  blockers, and a blocker inherits its dependents' place: a lower-tier item that blocks tier-1 work
  is ranked with tier 1.
- **Pass 2 ranks inside a tier.** The weak edges (blast radius, lowering → eval, the corpus pull,
  payback, collisions) move an item among its tier's items. The tiers are kept in the project's
  Rank, which the planner's pass 2 starts from.
- **Proofs that hold space are tier 1; proving a particular transform is tier 2,** ranked with the
  transform.
- **Tail-call optimization is downstream of coverage** (the maintainer, 2026-12-30: "tail call optim
  is downstream of coverage of julia features; we work it in where we can"). The tail move on the
  machine and its option (#1697 to #1699, and #4054's tail layers) are tier 2, taken where they
  fit beside coverage work and never ahead of it by rule. What tier 1 keeps is the proof that holds
  the space: the recursion against the machine (tail-sim).
- Wrong-answer fixes for code already on `main` still outrank all three tiers.

### Two passes

> "Planning should be done in two passes; the know deps graph, and then a risk/uncertainty weak edge
> pass, and then the selected order should incorporate both" (the maintainer, 2026-12-28; #3382)

**Why:** the transitive feature map misses the costs that dominate: the spillage from building inside
a foundational change's blast radius, and the eval migration a lowering feature may force. Those are
expected costs, not prerequisites, so they get a pass of their own instead of being forced into
blocked-by links.

1. **Pass 1, the known graph.** The blocked-by links and the layer stacks. They are hard constraints:
   nothing is ordered before its blockers.
2. **Pass 2, weak edges for risk and uncertainty.** Each one raises or lowers an item's priority and
   never changes what can start:
   - the **blast radius** of a foundational change, a partial blocker of the features it touches
     ([below](#blast-radius-and-sequence-points));
   - the **soft dependency from lowering to eval**, scaled by its uncertainty
     ([below](#lowering-leans-on-eval));
   - the **coupling of optimizers to XCode**, in both directions, each weighed as a blast radius
     ([below](#optimizers-follow-semantics));
   - **meta payback**: an item that pays back within 4 days moves forward
     ([META_CYCLE.md](META_CYCLE.md), "Meta work is an investment in velocity");
   - the **corpus pull** (the maintainer, 2026-12-30; #4010's D5): an issue is pulled forward by hours
     that grow with the log of the corpus items it unblocks, under a cap, so the largest blocker can't
     outrank everything. The weights are in `docs/weak_edges.json`; the planner applies them once
     the corpus ranking exists (#4024, then #4027), and until then the feature-order review reads
     the measures by hand;
   - the **expected collision spillage** of items that edit the same hot files: groups entered by
     hand, and the spill log's `cross-conflict` entries that name the colliding issues, each pushed by
     the minutes it lost, halved every 3 days of its age (`spill_half_life_days` in
     `docs/weak_edges.json`), so a collision that stops recurring fades;
   - a blocker **inherits its dependents' pull**: pulling an item forward is worthless while its
     blockers stay put, so a blocker is pulled at least as far as the furthest-pulled of its transitive
     dependents (the max, not the sum). Pushes don't propagate.
3. **The chosen order** is feasible by pass 1 and ranked by pass 2's weights. Each plan step's #1340
   comment says which weak edges moved which items, so the reasons can be audited.

**The tool** (#3382; [tools/README.md](../tools/README.md)) is `bun tools/typescript/src/schedule.ts plan`.
- **Its policy** is [`docs/weak_edges.json`](weak_edges.json): the radii (each with its barrier, the
  change's issues and the `area:*` labels' shares of its migration hours), the lowering pulls by
  `eval-impact:high` and `eval-impact:low` label (with neither, unknown), the payback horizon,
  collision groups entered by hand, the couplings (directed groups, `from` the issues that may
  change XCode's shapes, `to` the items that lean on them), and the corpus pull's weights (a
  `//corpus` entry, a comment to the tool until #4027 reads it). With `--spills scratch/spill` it adds the `cross-conflict` spills
  that carry an `issues:` line.
- **Every edge is in agent-hours.** It moves an item along the queue's time axis, the summed estimates
  of the items before it. The report gives each moved item's place by pass 1 alone and by both
  passes, with the reasons.
- **The plan step applies it.** `schedule.py sync --weak-edges` packs the iterations in the planned
  order, while Rank keeps the dragged order, so the moves don't compound from step to step.
  `trajectory.ts --edges docs/weak_edges.json` puts each item's weak edges on the console's Plan tab.
- **The weights are first guesses**, set 2026-12-28. The planning economics review
  ([META_CYCLE.md](META_CYCLE.md)) checks them against what happened.

### Blast radius and sequence points

> "when considering dependency ordering in planning, the transitive feature map (which is currently
> used) is not the only cost source; the blast radius of changes, such as the state rework, taint
> existing features that they touch, and so should be modeled as though they were partial blockers
> of those features. We can see meta and meta-meta engineering on tools through the same economic
> lens. The overall rule is expected future spillage and risk wins; we seek to make path ordering
> choices to reduce expected spillage, and increase expected velocity. Sometimes, this means
> introducing sequence point issues which exist entirely to group a blast radius behind an artificial
> 'happens after' barrier" (the maintainer, 2026-12-28; #3382)

- **When ranking and scheduling** (plan steps, refills, planning reviews), estimate how much each
  candidate overlaps the foundational changes in flight: files, specs and proof surface. Count the
  overlap as a cost, the migration it will need.
- **When a directed foundational change starts, file a barrier issue:** a sequence point titled
  `barrier: …` that the change's layers block, and that blocks the features in its radius. The first
  was #3379, for the rework. Its body names the radius: the files and components the change moves.
- **A feature that only touches the radius lightly** may go ahead when its owner judges the migration
  small, and says so on the issue.
- **Meta and meta-meta work** (tools, and tools that build tools) are weighed the same way: by the
  spillage they remove or cause, and when.
- **Planning briefs**, including planning reviews by agents, model the radius, not only the
  dependency graph.

### Lowering leans on eval

> "Lowering feature coverage should be treated as having an implict impact on eval implementation, as
> implementation of lowering feature sometimes has an impact on tree semantics and xcode semantics
> which requires migration. This is a soft dep, but suggests lowering have a raised priority in
> proportion to the impact uncertainty" (the maintainer, 2026-12-28; #3382)

**Why:** a change to eval's semantics found late costs a migration of everything built on eval in
the meantime. Doing uncertain lowering early turns hidden eval work into known work while it is
still cheap.

- **A soft edge, lowering → eval.** It never blocks. It raises a lowering issue's rank.
- **The raise scales with how uncertain its effect on eval is:**
  - **high** when rc2's lowered form for the feature uses IR forms or semantics that Verne's tree or
    XCode evaluator lacks: new statement or expression kinds, scoping, captured variables,
    `Core.Box`, world-age points, new `Expr` heads;
  - **low** when the feature desugars entirely into forms eval already runs;
  - **unknown** counts as high until surveyed.
- **A survey pays for itself:** lower rc2's example and compare its IR forms against what both
  evaluators handle. That settles high or low cheaply, and a high one moves forward before more eval
  work is built on the old semantics.
- It ranks feature work, and the lanes' order for PRs outside the rework. It doesn't override
  [directed foundational changes first](#directed-foundational-changes-first) while one runs.

### Optimizers follow semantics

> "we want *some* optimizations to be built; but we have a coupling risk, lowering or eval feature
> work may change XCode, which requires the optimizers to be rebuilt, and optimizer research may also
> change xcode; so we want the optimizer work to be impact sorted, and some core semantic work may
> end up disabling an optimizer transform which will then need to be reworked afterwards." (the
> maintainer, 2026-12-30;
> [#3687](https://github.com/crutcher/verne/issues/3687#issuecomment-8236153631), question 6)

**Why:** a transform is proved against XCode's shapes as they are. Lowering and eval features still
move those shapes, and so does research on the optimizers. A transform built on a shape that then
moves is built twice.

- **Optimizer work is impact-sorted.** Each transform is ranked by its value against its coupling.
  - Value is what it unlocks or speeds up, with evidence.
  - Coupling is the XCode shapes it reads or rewrites, and the open issues that may change them.
  - The transforms that pay most and lean least on moving shapes go first. The sort is redone when a
    transform is filed, and when an issue that moves a shape opens or closes. The first one is on
    [#3687](https://github.com/crutcher/verne/issues/3687#issuecomment-8236384444).
- **The coupling is a weak edge, in both directions,** weighed as a blast radius: the chance that the
  change reaches the item's shapes, times the item's rework. They are the `couplings` of
  `docs/weak_edges.json`.
  - *Semantics → optimizer:* while a lowering or eval issue that may change a shape is open, the
    transforms on that shape are pushed back.
  - *Optimizer research → XCode's consumers:* while research that may change XCode is open (a new
    statement kind, a new relation for passes), the stage's own consumers of it are pushed back.
  - An edge pushes only its `to` side. A collision group can't say this: it keeps whichever item
    ranks first.
- **Core semantic work never waits for an optimizer,** in rank or in review. No edge pushes a
  lowering or eval feature behind a transform. Optimizer research that changes XCode migrates
  XCode's consumers in the layer that makes the change, and that cost is in its own estimate.
- **A semantic change may disable a transform.** When it breaks a transform's proof or what the
  transform assumes, the change lands with the transform switched off. It isn't held until the
  transform is repaired, and it doesn't repair the transform itself unless that is a few lines.
- **Every transform has a switch of its own, from its first layer:**
  - the pipeline leaves it out when it is off, and the others still run and still chain;
  - its code and proofs are in a module of their own that no other transform, and nothing outside
    the passes crate, imports, so its target can be parked without breaking a build;
  - its proof is its own statement about its own output, so the pipeline's proof is the chain of
    those that are on.
- **A disabled transform gets a rework issue,** filed by the change that disabled it. The issue
  cites that change, says which shape or assumption moved, and takes a `couplings` entry if the
  shape is still moving. It is ranked by the same sort, not ahead of semantic work.
- **E6c (#3915, the congruence of the pass relation) gates only the passes whose proofs need it:**
  those that drop, add or reorder cells inside a body, or replace code that allocates. Blocked-by
  links to it go on those alone. A pass whose input and output keep the same heap and the same
  exchanges proves its simulation directly and doesn't wait.
- It ranks optimizer work among itself and against features. It doesn't override
  [directed foundational changes first](#directed-foundational-changes-first) while one runs.

### Planning is a spillage surface

> "Introspection passes should consider adjustments to how we evaluate risk and uncertainty,
> parallelism and sequence points, and the tooling to support this cost economic meta reasoning; and
> treat the whole measurement, balancing, scheduling planning problem as a spillage surface to
> incrementally optimize. We seek to minimize tokens and tool calls for expected future velocity, not
> as a total target, but at some velocity: spillage efficiency rate (so that becomes a knob we can
> adjust later)" (the maintainer, 2026-12-28; #3412)

**Why:** planning has costs and errors of its own, such as wrong risk weights, idle slots, missed
sequence points, stale agents and re-planning. They are spillage like any other.

- **Introspection reviews the planning economics** at each pass: the review's checklist is
  [META_CYCLE.md](META_CYCLE.md)'s "Planning economics review" row.
- **Planning errors are spills.** They go in the spill log under the planning kinds
  ([META_CYCLE.md](META_CYCLE.md), "A spill").
- **The cost side is tokens and tool calls** per agent run, against the output: layers handed off
  and landed, and the forecast's movement. `pool_report.ts` is to read them from the session
  transcripts (#3412, layer b). Until then the coordinator keeps a hand ledger,
  `scratch/economics/runs.tsv`, from the task notifications' usage.
- **The objective is a knob,** not a total: the fewest tokens and tool calls per unit of expected
  future velocity, at a chosen **velocity:spillage efficiency** operating point. It is not set yet.
  The process is to measure first, then propose a starting value on #1340 for the maintainer, and
  record it here.

## The work queue

The project is the queue agents take work from. Each item's **Status** moves:

`Backlog` → `Ready` → `In Progress` → `In Review` → `Done`

| Status | Meaning | Who sets it |
|---|---|---|
| Backlog | Filed; not yet fit to start | The *Item added* workflow; a plan step |
| Ready | Fit for an agent to start (below) | A plan step, or whoever files it if it meets the bar |
| In Progress | Claimed by one agent ([below](#claiming)) | The agent, when it claims; or `sync`, from its claim comment |
| In Review | The item's PR is up | The agent (`schedule.py review`); or `sync`, from a `**Handed off**` comment |
| Done | Closed | The *Item closed* and *Pull request merged* workflows |

**Handoff** and **Float** hold work by others outside the queue, by label and Status: see
[FLOW.md](../FLOW.md#handoff).

"Blocked" is not a Status. It is read from the blocked-by links, so the two can't disagree.

**Done is never set by hand or by a tool on an open issue.** The project's *Auto-close issue*
workflow closes an issue whose Status is set to Done, so Done follows a close and never causes
one; *Item reopened* moves a reopened issue back out of Done.

**Ready** means:
- **Scope:** one stack's worth of work, or one layer for a sub-issue. The issue says what is in and
  out, and names the crates and files.
- **Acceptance:** stated as checks, such as a test, a probe table against the reference Julia, a
  lemma's statement, or a SPEC claim. Presubmit passes.
- **Unblocked:** every blocker is closed; no open `decision` is on it; and the overlap rule lets it
  start (`next` and `audit` check it: [below](#claiming)).
- **Fields:** Kind, a milestone and a Rank place are set.

**Picking.** Take the first Ready item by Rank, of a kind under its share of the 10:50:40 budget
(META_CYCLE's Pick), that the picker may claim: `tools/python/schedule.py next [--kind K]
[--claimable any|maintainer|local] [--count N]`. It skips items that the overlap rule holds back,
items already claimed by a comment that the fields don't show yet, and items labelled `waits-on`
while a PR or issue their `**Waits on:**` line names is open (`sync` lists those); `--count N` lists
the first N, so a stuck one can be passed over. How to claim it is [below](#claiming).

**The labels before Status (history).** Until the maintainer added the Ready and In Review options
(2026-12-24), Todo stood for Backlog, the `status:in-progress` and `status:ready-for-review` labels
marked claims beside the Status, and `next` took the first unclaimed item that could start. The queue
moved onto Status that day (#1327): `tools/python/schedule.py migrate-status --apply` set each
labelled item's Status (and its Agent, from its latest claim comment), marked the top items that
met the bar Ready, and removed the labels. It is repeatable: a dry run without `--apply` lists what
it would change. `claim`, `review` and `release` now remove the labels rather than add them; the
labels stay in the repository, unused.

## Claiming

Agents claim from three places: the coordinator's pool on the maintainer's machine, the maintainer's
agents on other machines, and contributors' agents under their own accounts (FLOW.md's
[participants](../FLOW.md#who-takes-part); RFC #1459, adopted 2026-12-24). They don't share one
account, and not all of them can write the project. So a claim's record is a comment, which anyone
with repository write can post, and the project mirrors it. An agent arriving cold starts at
[AGENT_START.md](AGENT_START.md).

**The claim comment is the record.** A claim is a structured comment on the issue:

```
**Claimed** by `napes/7f3a21` · lease until 2026-12-26T18:00Z
- session: <the session URL, or none>
- branch: napes/7f3a21/union-vararg
- layers: 2 (the Vararg merge; union_g)
- paths: crates/verne/types/src/gunion.rt, crates/verne/types/specs/GUnion.antt
- env: remote (TOOLCHAIN.md's portable profile)
```

The agent is `<login>/<session ref>`, in backticks, and the lease's end is in UTC, to the minute. The
other claim comments are one line each:

| Comment | Posted by | Means |
|---|---|---|
| `` **Heartbeat** by `<login>/<ref>` · lease until <time> `` | the holder | its lease, extended |
| `` **Released** `<login>/<ref>` (<reason>) `` | the holder, the coordinator, or `sync` | the claim is given back |
| `` **Handed off** #A, #B by `<login>/<ref>` `` | the holder (`handoff.sh`) | the work is in those PRs; the claim has no lease from then on |
| `` **Redirect** to `<login>/<ref>`: <what to change> `` | the coordinator or the maintainer | change course ([FLOW.md](../FLOW.md#how-people-redirect-the-work)) |
| `` **Revoked** `<login>/<ref>` (<reason>) `` | the coordinator or the maintainer | stop: the claim ends |

`tools/python/schedule.py` holds the grammar, with one parser and one emitter (its "Claim comments"
section). Claims posted before #1459 still parse. The project's **Status** and **Agent** fields
mirror the comments: the claimer sets them where its account can, and otherwise the coordinator's
`schedule.py sync --apply` does, at the next plan step. The Agent field holds the ref alone for the
maintainer's agents (`a469d9`), and the whole identity for anyone else's (`napes/7f3a21`).

**Claiming with the tool.** `schedule.py claim N [--agent REF] [--branch B] --layers TEXT --paths P,...
--env TEXT` (the branch by default the worktree's current one, the agent `$VERNE_AGENT` or the
branch's `<login>/<ref>`), with the session URL from `--session URL`, `--session none` or `$CLAUDE_SESSION_URL`:
1. it posts the claim comment;
2. it waits 5 seconds and re-reads the issue's comments;
3. it settles the race (below). A loser posts `` **Released** `<me>` (lost the race to `<winner>`) ``,
   exits 1, and picks again;
4. a winner sets Status In Progress and the Agent field. If the account can't, that is only a
   warning: the comment is the claim.

`--comment-only` leaves the project alone, for an account without project access. `claim` refuses an
item another agent holds, by comment or by field, unless given `--force`, which first posts a
`**Released**` for the old holder. When the item's PR is up, `schedule.py review N` moves it to In
Review (for an account without project access, `handoff.sh`'s `**Handed off**` comment does, at the
next sync). `schedule.py release N` gives a claim back. An item that is In review or Done keeps its
Status, so reviewed work isn't offered to the next agent; `release N --requeue` sends an In review
item back to Ready, for work whose PR was abandoned.

**The race rule.** There is no lock. Every claimer reads the same comments in comment-id order and
applies the same rule: **the earliest unreleased claim within its lease wins**, and ties go by
comment id. A claim posted while another agent's claim is live loses for good. A release or a
revocation naming the holder, or naming no one, ends the claim. A hand-off by the holder makes it
lease-free.

**Leases and heartbeats.** A claim's lease is 48 hours (`--lease-hours` changes it). A
`**Heartbeat**` from the holder while its claim is live extends it (`schedule.py heartbeat N --agent
REF`), so an agent with no commit yet keeps its claim. A heartbeat can't revive a lease that is over:
claim again. A claim goes back to Ready when its lease is over **and** the item has had no commit or
PR activity for 48 hours. `sync --apply` then posts `` **Released** `…` (lease expired) ``, sets
Status Ready and clears Agent. A claim whose lease is over but whose work is still moving is left
alone. `audit` lists the expired leases (`lease_expired`).

**Paths and overlap.** A claim declares the files and directories it expects to change, its
`paths`. An item with no claim is taken to change the paths its body names, or, if it names none,
its `area:*` label's crates and directories. Overlap is judged by crate directory inside `crates/`,
and by path outside it.

**The overlap rule** says which Ready items may start beside the claims that are live (#1991,
adopted provisionally on 2026-12-25):

1. **Only a claim In Progress holds its paths.** A handed-off claim holds nothing. Its work waits to
   merge; whoever builds beside it rebases when it lands, as at every merge.
2. **A crate takes two claims In Progress at once**; a third item in that crate waits. A file or
   directory outside `crates/` takes one.
3. **A claim on a shared table holds its crate alone.** Label the issue `claim:exclusive` when its
   work changes a table that every layer in the crate reads or adds to by hand, such as a driver's
   wire format. (The builtins' op numbers were such a table until #1766 generated them from
   one, `eval/builtins.tsv`.) While it is In Progress nothing else starts in its crates, and it
   doesn't start while anything else is In Progress there.

`next` skips the Ready items the rule holds back, and `audit` lists them, with any claims In
Progress that are together beyond it (`overlaps`). The rule replaces "no live claim on the crate",
under which 51 waiting stacks left 1 of 20 Ready items startable on 2026-12-25, and which was not
being followed. What it risks is what two days without a rule cost: about 7% of agent-hours
repairing conflicts, nearly half of them in add-a-row files that the row-merge driver now merges
(#1742). If conflicts in a crate rise, lower `CRATE_CAP` in `schedule.py`, or mark the item
`claim:exclusive`. The label is not one of the Claimable labels below, though it shares their
prefix: it says nothing about who may claim.

**Claimable: who may claim an item.** Each Ready item has one Claimable value:

| Value | Label | Who may claim | Typical items |
|---|---|---|---|
| `any` | `claim:any` | any agent, a contributor's included | a crate-local layer with its acceptance stated as checks |
| `maintainer` (the default) | `claim:maintainer` | the maintainer's agents, on any machine | process and tooling files the coordinator owns; anything touching merge policy |
| `local` | `claim:local` | the coordinator's own pool on the maintainer's machine | large probes, long proof runs, the merge stack |

It is kept twice: as a `claim:*` label, which any account can read and set, and as the project's
single-select **Claimable** field, which the Agent Queue view groups by. **The label wins, then the
field, then `maintainer`.** An item with a label reads as its label (with two labels, the narrowest
one). An item with only the field reads as the field, and one with neither reads as `maintainer`.
`sync --apply` copies a label into the field, and gives a field with no label its label. `audit`
lists the Ready items whose label and field disagree or that have only one of them
(`claimable_drift`), and the Ready items with neither (`claimable_unset`). `next --claimable any`
takes only `any` items, `maintainer` takes all but `local` ones, and `local` takes anything.

A plan step sets Claimable on every item it makes Ready. It widens an item to `any` when the item
meets the Ready bar and its scope and checks are self-contained: it names its files, and its
acceptance can be run under [TOOLCHAIN.md's portable profile](TOOLCHAIN.md#portable-profile).

**A contributor may widen an issue they filed.** They put `claim:any` on it themself, or tell their
agent to, and any agent may then claim it, theirs included. This doesn't hold for an issue that has
another `claim:*` label, a live claim or an open `decision`: there the contributor asks in a comment.
The maintainer can narrow it again at any time, by changing the label.

**Contributors' agents** claim only items labelled `claim:any` (the maintainer, on #1459). An
account with the project's write access (napes's, since 2026-12-28: "We need to give napes agents
access to editing the project") claims and hands off like a remote agent, setting Status and Agent
itself. One without it claims with `--comment-only` or posts the comment by hand, and posts
`**Heartbeat**`, `**Released**` and `**Handed off**` the same way. `claim` warns when a
contributor's agent claims an item that isn't `any`. Their PRs are the contributor's own work,
under FLOW.md's [Handoff](../FLOW.md#handoff) rules.

**The mirror runs at plan steps.** `schedule.py sync --apply` mirrors the claim comments into Status
and Agent, releases expired leases, releases hand-offs whose work has all merged (below), gives Status Handoff to PRs labelled `handoff` that have none,
and keeps the `claim:*` labels and the Claimable field in step. It runs at plan steps only (#1459's decision); the console is also
rebuilt every 8 hours between them (2026-12-27). Between them, a remote claim is live by its
comment, and `next` and `audit` read the comments, but the project's fields may not show it yet.
Without `--apply`, `sync` lists the claim changes it would make.

## Layers as sub-issues

When an issue's layers are planned, file each layer as a sub-issue of it, in order. The project's
*Auto-add sub-issues* workflow adds them. Each says what the layer does and how it is checked. The
layer's PR closes its sub-issue with `Closes #N`. The parent closes with its last layer, or by hand
when what is left moves to other issues (say where).

Small fixes inside one PR stay in that PR. A sub-issue is for a layer that is reviewed and merged
on its own.

**A claim covers its own issue, never its sub-issues** (#2016; until then both were done). Each layer
is claimed when it starts. The agent building a stack claims its next layer as it hands off the one
below; where a layer is blocked by the one below, `next` offers it to no one sooner. A parent's own
claim, where it has one, ends once no open pull request is for it or for one of its open sub-issues
(one that closes it, one its last hand-off names, or one whose body says `Closes` or `Part of` it,
as `audit`'s `review_no_pr` reads them). `sync --apply` then posts `` **Released** `…` (hand-off
merged) `` and clears Agent. A parent with open sub-issues goes to Backlog, with them listed, since
they are the items to pick, not it. One with none is listed for closing (its Status stays In review,
and `audit` lists it in `review_no_pr` until it is closed or its comment says what is left).

## Domains

The trajectory console shows progress by **domain**: a part of the Julia surface (parsing, numbers,
types, dispatch, …) or of the tooling (test libraries, proof engineering, planning, …). Inside a
domain, issues are grouped by their `area:*` label.

- **The map** is one issue of type Log titled `Domain map` (#1373). Its body holds exactly one fenced
  code block with the info string `domains`: a JSON array, in the order the console lists them, of
  `{"id", "name", "group", "expected", "summary", "basis"}`. `id` is a slug (`[a-z0-9-]+`), `group` is
  `julia` or `tooling`, `expected` is an integer, and `basis` says how it was estimated.
- **One domain per issue.** Every issue, open or closed, carries exactly one `domain:<id>` label,
  and an `area:*` label. Logs and upstream reports (`upstream-julia`, `upstream-rattle`,
  `patched-julia`) carry none, unless their type says that they are work.
- **Expected size** is a domain's whole size in layers (merged stacked PRs), done and to come:
  merged work, open issues at the domain's observed layers per issue, and the surface not yet filed.
  It is re-estimated at plan steps, and the step's #1340 comment names what changed.
- **New domains** are added to the map, with their label, at a plan step. A new issue gets its
  domain and area when it is filed.

## Feature order

The feature-order review ([META_CYCLE.md](META_CYCLE.md)) re-ranks feature work from what the
missing features force. Its conclusions live in the project's order and on #1340; this section keeps
the rules it ranks by, and the order as last reviewed.

**The rules it ranks by:**
- **A measured gap goes before a proof that unblocks nothing.** The measure is the workaround
  surface: the programs under `tests/conformance/unsupported/` by the issue each cites, the shapes a
  difftest generator leaves out, and the refusals in code that name an issue. An issue that accounts
  for refused programs ranks ahead of completeness and refinement proofs in the same milestone.
- **The chain to running programs goes first inside a milestone.** Layers on the blocked-by path to
  the first program that runs end to end rank ahead of layers beside the path.
- **The folder must measure the gap.** A feature that is refused has a program in `unsupported/`
  citing its open issue. A broad gap with no program there (2026-12-25: methods with `where`,
  capturing closures, `do`, `try`) is invisible to the review, so the review files one.
- **A crate past three times its line budget gets a window.** New claims in it stop, the claims in
  flight land, one agent splits it, and claims resume. Every edit to a large crate reruns its whole
  theorem check, and every layer in flight there is a merge repair
  ([TOOLCHAIN.md](TOOLCHAIN.md#what-a-pool-day-costs)). When to hold a window is the maintainer's
  to confirm, as a `decision` on the split's issue.
- **Coverage before JIT mechanics** ([above](#coverage-before-jit-mechanics)): the review keeps the
  three tiers and orders tier 2, optimizer transforms included, by impact over the corpus. It
  cites the measurement behind each optimizer's place, and behind any JIT item it pulled up.
- **A milestone's number is not its rank.** An issue with no milestone that accounts for refused
  programs can rank ahead of a later milestone's work, and of the current one's refinements.

**The order as reviewed on 2026-12-25 (#1721):**

1. M9's chain to a method with `where` that runs: #1231 → #1233 → #1234 → #1236 → #1237 → #1238 →
   #1239. #1233 and #1234 are the next claims in `types`.
2. The measured gaps, which are outside `types`: #940 (integer `^` by a negative literal: 9 of the
   33 refused programs, two generator carve-outs), then #1104 (built-in constructors, 5 programs,
   after #1234), #836 and #793.
3. The compiler stage's switch-over, #1692 and #1693, while `eval` is still small enough to move
   cheaply. Its later layers (#1695 to #1699, #1711) follow M9's chain: they unblock no program,
   and wait on #1688 and #1544.
4. M9's refinements, after #1236: #1314, #1315, #1371, #1241, #1351.
5. The `types` split (#795) in a window before #1237's declared-name layers (#1701 to #1706): see
   the decision on #795.

Nothing in M10, M11 or M12 accounts for a refused program today, so none of it moves ahead of M9.

## Plan steps

The forecast changes only at a plan step. A plan step is triggered by:
- a re-rank, or layers planned for an issue (sub-issues filed);
- a batch of issues filed from a design;
- a milestone or epic that opens or closes;
- a `decision` filed or answered;
- the end of a feature-order review or a parsimony pass.

A step:
1. runs `tools/python/schedule.py audit` and fixes what it lists, and triages the Handoff items
   that `schedule.py handoff` lists ([FLOW.md](../FLOW.md#handoff));
2. re-ranks by the [two passes](#two-passes): the blocked-by graph, then the weak edges, with
   [directed foundational changes first](#directed-foundational-changes-first) and
   [coverage before JIT mechanics](#coverage-before-jit-mechanics). It moves Backlog items
   that meet the bar to Ready, and sets the Claimable of each item it makes Ready (a `claim:*` label;
   `any` when its scope and checks are self-contained, [above](#claiming));
3. runs `tools/python/schedule.py sync --weak-edges --apply`: the iterations, packed in the two
   passes' order, the claim comments mirrored into Status and Agent with expired leases released, Status Handoff for `handoff`-labelled PRs, and the
   `claim:*` labels and the Claimable field in step;
4. posts one comment on #1340: the moves and the weak edges that made them, items added and dropped,
   and what is now first;
5. rebuilds and uploads the dashboard.

Between plan steps the dashboard is a snapshot of the last step, rebuilt (step 5 alone) when 8 hours
have passed since its last build: at every plan step or every 8 hours, whichever comes first (the
maintainer, 2026-12-27). A merge alone doesn't refresh it.
