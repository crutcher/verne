# The meta-cycle

This page maps how work on Verne moves. It lists what is done every time something happens, what is
done every so often, and what each activity leads to. It is the one place for those rules; before
this page they were spread over the entry issue (#246), `AGENTS.md`, the `verne` skill, and the
maintainer's instructions to agents.

The page describes; it doesn't run anything. A cycle planner is meant to read it with the recent
history (the merges, the issues, #39) and the schedule order (`tools/python/schedule.py list`), and schedule the near future for task workers. So each activity
gives:
- its **trigger**: an event, or a cadence;
- what it **does**;
- what it **leads to**;
- the **evidence** that shows when it last ran.

When the maintainer gives a new "every time" or "every so often" rule, add it here, in the same
shape. **Every process, planning or workflow rule goes into the repository** (the maintainer,
2026-12-28: "Process rules like this should be integrated into the repo documents, so they aren't
local"), in the same step it is first followed, through a docs layer: recurring duties here, ordering
and estimates in [PLANNING.md](PLANNING.md), PR states in [FLOW.md](../FLOW.md), design in an ADR.
A session's local memory is invisible to other agents, other sessions and contributors, and it
drifts; it keeps at most a pointer and the maintainer's framing. A rule's substance (what to do and why) lives in its ADR, SPEC rule or CRATES requirement;
this page keeps its trigger, cadence and evidence, and links there.

**The current mode** (since 2026-12-24): feature work, run by a coordinator with a pool of agent
worktrees ([FLOW.md](../FLOW.md)). The coordinator plans, briefs agents, takes Handoff and merges in
batches; agents claim, build and hand off. The integration phase (#980, 2026-12-23 to 12-24), which
paused feature work until a pass exposed nothing new, is over.

## The states

```mermaid
stateDiagram-v2
    [*] --> Enter
    Enter --> Decisions
    Decisions --> Pick
    Pick --> Build
    Pick --> Survey: new component or area
    Survey --> Build
    Build --> Check: the build proves it
    Build --> Spike: a blocker that can be set aside
    Spike --> Build: continue around it
    Build --> Ask: a stall that is the maintainer's to decide
    Ask --> Pick: proceed on the stated assumption
    Check --> Land
    Land --> AfterMerge
    AfterMerge --> Decisions: every merge
    AfterMerge --> Recheck: every few merges
    AfterMerge --> Boundary: a layer, milestone or foundation is done
    Recheck --> Decisions
    Boundary --> Decisions
```

Each merge goes back to `Decisions` and on to the next item. A merge is not a stopping point, and a
turn never ends on a plan ("next is X"): X is started. Work stops only for a stall, or for a
decision that is the maintainer's. **Go forward without heavy review** (the maintainer, 2026-12-19:
"I want you to go forward without heavy review; raise questions when there are stalling problems"):
keep the gates (proofs, presubmit, conformance), but skip extra review rounds, such as multi-agent
reviews or long verification detours, and don't pause for confirmation.

### Enter: a session starts or resumes

1. Read #246: the plan, the process, re-entry.
2. Read the latest comment on #39, the current state.
3. Go to `Decisions`.

The trajectory console (https://claude.ai/artifact/8M5YoTCGB9cj1wm864z7KA) shows, as of the last plan
step, each milestone's ETA and its margin from recent throughput, the summary counts and the domains
(Timeline), the Base and stdlib coverage map (Coverage), and the open decisions (Decisions). How the plan is
kept, the work queue and plan steps: [PLANNING.md](PLANNING.md). The schedule project
(https://github.com/users/crutcher/projects/4, read with `tools/python/schedule.py list`) holds the order
to take it in, and the one-day iteration (Day N) that order puts each issue in, filled by each task's
estimate (`Estimate (h)`, `Layers`) against the room a day measured from the actuals (agent-hours closed,
layers merged); `sync` adds Days as the work needs them. The calibration (below) re-measures that room
about every half day.

### Decisions: before every cycle

- Run `gh issue list --label decision --state open --json number,comments`.
- Read every comment by the maintainer newer than the question.
- Act on an answer at once:
  1. acknowledge it on the issue;
  2. drop the `decision` label;
  3. do what it says, before other work;
  4. take a plan step ([PLANNING.md](PLANNING.md#plan-steps)), since a decision's label changed (filing a `decision` question does too).

**Evidence:** the `decision` label's open issues, and their last comments.

Then check the parsimony pass's clock: if #39's latest "Parsimony pass" comment is more than 12 hours
old, or there is none, run a pass (below) before picking feature work.

### Pick: choose the next item

- **Directed foundational changes first** (the maintainer, 2026-12-28): while one is open, such as
  #3687's E-plan (the state/effect/binding rework, 12-28 to 12-30, was the first), its layers take
  the feature slots; other feature work is taken only when one of its layers is blocked on it,
  because a feature built meanwhile on the old foundation is migration work later
  ([PLANNING.md](PLANNING.md#directed-foundational-changes-first)). The rank itself comes from the
  [two passes](PLANNING.md#two-passes): the blocked-by graph, then the weak edges of risk and
  uncertainty.
- **Coverage before JIT mechanics** (the maintainer, 2026-12-30): behind the directed change and the
  rest of framework refinement and semantics, feature work is general support ordered by impact
  over the conformance corpus, optimizer transforms included; JIT mechanics (an evaluator generating
  code for parts of XCode) come after it, pulled up only on corpus evidence ([PLANNING.md](PLANNING.md#coverage-before-jit-mechanics)).
- **Feature slots** (after barrier #3379 closed, 2026-12-30): up to 2 feature worktrees, each with
  its own agent, and the merge coordinator lands what they hand off. #3687's E-plan, the current
  directed foundational change, takes them first. The serial period that ran from 2026-12-29 to
  2026-12-30 is recorded in [PLANNING.md](PLANNING.md#directed-foundational-changes-first).
- Take the highest-ranked open item that can start (its blockers closed), whatever its Day, under the
  work in progress: `tools/python/schedule.py list` prints the open issues in schedule order, first to last, each
  with its iteration. The order is the "Verne schedule" project
  (https://github.com/users/crutcher/projects/4), which an agent re-ranks at each plan step
  ([PLANNING.md](PLANNING.md)); it is
  separate from the "blocked by" links, which still say what can start (the tracker's Dependencies
  view, leftmost column, "Can start now"). The Day iterations are a forecast for modeling, relative
  cost and visibility, not a quota or a gate: an agent never stops, waits or holds back because
  today's items are done or taken (the maintainer, 2026-12-25;
  [PLANNING.md](PLANNING.md#day-iterations-are-a-forecast)).
- The iterations are derived from the order (`schedule.py sync --apply`; without `--apply` it only
  prints the plan). An issue ranked above an issue it
  waits on can land in an earlier iteration than its blocker: `sync` names it, and the tracker's
  Schedule view draws its arrow in red. Its blocker still goes first.
- Claim it ([PLANNING.md](PLANNING.md#claiming)) with `tools/python/schedule.py claim N --agent
  REF --branch B --layers TEXT --paths P,...`: the claim comment, which is the record, then Status
  and the Agent field. (The `status:*` labels marked claims until 2026-12-24; they are no longer
  used.) When its PR is up, `schedule.py review N`; to give it back, `schedule.py release N`. An
  agent off this machine starts at [AGENT_START.md](AGENT_START.md), and picks with `schedule.py
  next --claimable any` (a contributor's) or `--claimable maintainer` (the maintainer's).
- At each layer boundary, beside the decisions check, reread the claimed issue's comments: act first
  on a `**Redirect**` or `**Revoked**` newer than the last read, and acknowledge it
  ([FLOW.md](../FLOW.md#how-people-redirect-the-work)). An agent with no commit yet, near its lease's
  end, posts a heartbeat (`schedule.py heartbeat N --agent REF`).
- When its layers are planned, file each as a sub-issue of it ([PLANNING.md](PLANNING.md#layers-as-sub-issues)).
- Keep the budget at **10:50:40, introspection:meta:feature** (the maintainer, 2026-12-22; it was
  60:40 and before that 40:60 meta:feature).
  - **Introspection** is the analysis of the process: what work costs, where time is lost (the spill
    log), which meta work would pay off, and whether past meta work did pay off.
  - **Meta** is harnesses, fuzzers, matchers, lemma libraries, proof tools, parsimony, proof debt and
    process. Unification, formalization and proof count as velocity investments, eligible for the
    4-day pull-forward below. The maintainer (2026-12-25): "Proofs, formality and implementation
    unification are a form of future cost reduction: they are cheap to reason about and manipulate,
    and give strong confidence in system behaviour at reduced context. A variation into a special
    case must therefore pay for itself in utility and velocity higher than the benefit of the
    unification, counting the cost of context and of manipulating the special case." The design
    rule that follows is in [AGENTS.md](../AGENTS.md#rules).
  - **Feature** is Julia's surface.

  The aim is to lower the cost of both meta and feature work, step by step, by addressing the largest
  cost points. The ratio is of **time invested**; PR count, lines and issues are proxies for it.
  - **Each issue's kind** is the schedule project's Kind field (Feature, Meta or Introspection), set
    when it is filed (`schedule.py add N --kind K`, or `schedule.py kind N K`).
  - **Picking by kind:** while the last audit has a kind under its share, take that kind's first item
    that can start, `tools/python/schedule.py next --kind K`. Otherwise take the first item that can
    start, `schedule.py next`. Among meta items, prefer the ones introspection ranked highest by cost
    saved.
  - **Meta work is an investment in velocity:** it changes the cost curve of development (the
    maintainer, 2026-12-25). A meta item may be ranked ahead of the 10:50:40 order when evidence
    shows it pays back within 4 days: its estimated hours are less than the agent-hours it saves a
    day times 4. The evidence is measured cost: the spill log, cost-point reviews, presubmit and
    merge timings, repeated repairs. Record the saving as the item's `Saves (h/day)` (`schedule.py saves N
    HOURS`; `list` and `calibrate` show its payback), and cite each pull-forward, with its evidence, on #1340.
  - **A hunch is enough for an experiment** (the maintainer, 2026-12-25): a small, bounded spike,
    measurement or prototype toward a pull-forward needs only a stated intuition, not measured
    payback. It names what it tests, and its result goes on #1340, as evidence for or against the
    full pull-forward.
  - **A layer that mixes kinds** counts in each by its share of the time.
  - **The budget binds agents.** The maintainer chooses their own work, and it counts in the audits
    without being steered by them.

**Evidence:** the claim (Status and Agent) and its comment; the issue's timeline; the schedule project's order.

### Survey: before a new component, or a design in a new area

- **Needs survey:** list the component's expected users and operations, grounded in how Julia
  really uses it, and design for that whole surface, not only the first user. Factor mechanics that
  several components share into internal components. Write the survey into the epic or the design
  doc before the code.
- **Prior art:** Julia's source, GHC's and Idris 2's, Simon Peyton Jones's papers, and the
  Typeclassopedia (#344's report). Cite what bears on the design in the issue.
- **Reference behaviour** is Julia 1.14 (`tools/reference_julia`). Probe it, and don't trust a
  recorded probe that hasn't been rerun (`docs/PITFALLS.md`).

### Build: a layer

The loop is in `AGENTS.md` and the `verne` skill: spec, code and contract, `.dev` until no goal is
open, then `bazel build` for the verdict. A layer is small, builds and proves on its own, and closes
an issue or one step of it. Its exits:

- **The build proves it:** go to `Check`.
- **A blocker that can be set aside without serious rework:** encapsulate it, open a spike (an issue,
  or a background agent in its own worktree), and continue around it (`Spike`).
- **A stall that is the maintainer's to decide:** a "Question for the maintainer" comment, with
  numbered options and the recommended one, labelled `decision`. Proceed on the stated assumption
  where that is safe (`Ask`). Ask in the session only when work is truly blocked.
  - **While the maintainer is away** (PST evenings and overnight, about 22:00 to 09:00; the
    maintainer, 2026-12-25: "Questions should be routed to decision issues, to be reviewed later"),
    never ask in the session. Post the question as a `decision` comment that stands alone (what the
    items do, the options, the trade-offs, a recommendation) and keep working around it. Go ahead
    on the recommendation only when that is cheap to undo, and say so in the comment.
  - **At any hour, dispatch every refill and lane before asking in the session,** never after: the
    question blocks the whole session. On 2026-12-27 a question asked at about 05:00 PST stalled the
    coordinator for about 7 hours, and every agent finished with nothing refilled.

### Check: the tests that apply

- `bazel test //...`.
- For a law or lemma in pure AnTT, where a false claim is worth keeping: a reject case, a file in the crate's
  `fixtures/reject/` that presubmit runs (#843, `tools/typescript/src/law_fixtures.ts`).
- Against Julia, where there is a driver: `bun tools/typescript/src/difftest.ts`, hand-picked edges, and conformance
  outputs regenerated with `tests/conformance/regenerate.sh`.
- For a foundation library: its laws (`check`, `expect`) and a mutation run (`bun tools/typescript/src/mutants.ts`),
  with each survivor explained; for a big crate, a file at a time (`--file F --all --record`, #1710).

### Land: one layer becomes a merge

1. Commit. The message says what changed and how it was checked, and ends with the session's
   trailer lines. A new public contract or theorem gets a row in its crate's `PROOFS.md`, and a
   status that changed is changed there (#369; `tools/typescript/src/proof_ledger.ts` checks the ledgers in
   presubmit).
2. Run the presubmit, which is the only gate, since there is no CI:
   - the full `tools/shell/presubmit.sh` on a single PR, or on the top layer of a stack;
   - `tools/shell/presubmit.sh --static` alone on each layer below a stack's top; if the top fails,
     halve to the first failing layer, with only the failing targets (#3680, CONTRIBUTING.md §4).
   It runs long, so run it in the background, and don't edit that tree while it runs.
3. Push, and open the PR. The body says what changed and how it was checked.
4. Wait until GitHub's mergeable state is known, then squash-merge, with `(#PR)` in the subject: `gh pr merge N --squash
   --delete-branch`, or `gh stack merge TOP --squash --yes` for a stack.

Agents merge their own layers once the presubmit has passed; the maintainer reviews afterwards.

**Evidence:** `git log origin/main`; each PR's body.

### AfterMerge: every merge

- Close the issue, or tick its checklist. Before that, on today's `main`, and before a
  PR that says `Closes #N` is handed off, on its branch: `bun tools/typescript/src/cited.ts N`. It names what would be
  left citing only closed issues, and so fail the static checks on `main` (#3730).
- Refresh the tracker (below) every 10 merges.
- Every few merges, post a short progress note on #39: what merged, what is in flight, what is
  next.
- Then go back to `Decisions`.

### Recheck: every few merges (about three to five), and at the start of a session

Walk all the open issues, not only those in hand:
- close what is done, naming the PRs that did it;
- tick the checklist items that have landed;
- comment where a later change made an issue easier or different;
- fix missing or wrong blocked-by links (an issue with no link is a defect of the plan);
- note what is ready next.

Post a summary on #39. Run a parsimony pass with it if the last one is more than 12 hours old (below).

**Evidence:** #39's comments that begin "Recheck".

### Boundary: a layer, milestone or foundation is done

- **A milestone ends:** split the next milestone's epic into task issues; survey its needs; run a
  parsimony scan and a foundation rescan.
- **A foundation lands** (an AnTT utility library, `expect`, `check`, `fuzz`, `bench`, the limb
  library, a new testing mechanic): rescan the components built before it. Wherever one would be
  simpler, better proved or better tested on the new foundation, file a `backport` issue blocked by
  the foundation, and do the clearly worthwhile ones.
- **A testing mechanic is planned:** at once, file a `backport` issue for each existing component
  that should move to it, blocked by the mechanic's issue, and list it under "Back-ports" in
  `docs/design/testing.md`.

## Hooks: done every time their event happens

| Event | What to do | Where it shows |
|---|---|---|
| A mistake costs a cycle | Add it to `docs/PITFALLS.md`, under where it bites | `git log docs/PITFALLS.md` |
| A proof iteration teaches a move that will recur (which strategy to reach for, given what a trial says) | A page in `strategies/`, with its row in the index (the maintainer, 2026-12-23) | `git log strategies/` |
| A spill: time lost repairing something, or reaching a build or edit late, because information wasn't at hand though it could have been indexed (the maintainer, 2026-12-22) | Write a candidate at once in the main checkout's git-ignored `scratch/spill/`, as `NNN-slug.md` (`bun tools/typescript/src/spill.ts add` numbers it; numbers are never reused). **A pool agent** has its own `scratch/`, which nobody else sees: it ends its report with a "Spills" section ([AGENT_START.md](AGENT_START.md#5-hand-it-off), step 4), and the coordinator files the items when it reads the report (`spill.ts report --from AGENT < REPORT`). `spill.ts collect` moves in whatever was written to a worktree's own `scratch/spill/` all the same (#1743). Its front matter has `status: candidate`, `kind` (missing-index, missing-doc, wrong-assumption, name-collision, tool-surprise, tooling-repair, feature-gap, cross-conflict, idle-slot, stale-wake, replan-churn, costly-hold), `cost` and `when`. Its body has Doing, Missed, Found by and Index fix. A `feature-gap` spill is time a missing feature cost: a refused form that blocked a probe, a report, a generator or a layer, or a workaround written around it; its Index fix names the feature's issue. A `cross-conflict` spill is time lost rebasing over another PR, resolving a conflict, or re-proving after another PR's change, naming the colliding PRs, the shared files and the minutes (the maintainer, 2026-12-27), and, on an `issues:` line, the colliding issues (`spill.ts add --kind cross-conflict --issues '#A #B'`), which the two-pass planner reads as a collision group pushed by the minutes lost (#3382, `lib/plan.ts`'s `spillCollisions`). The four planning kinds count planning's own errors as spillage (the maintainer, 2026-12-28, #3412): `idle-slot`, a slot or lane left without work; `stale-wake`, a message that woke a finished agent; `replan-churn`, work redone or thrown away because the plan moved; and `costly-hold`, a hold or barrier that cost more than it saved. Past spills can be mined from the session log | `scratch/spill/`; the parsimony pass's count |
| A bug in Julia itself | An issue labelled `upstream-julia`: version, minimal reproduction, cause, what Verne does. Nothing goes upstream without the maintainer | the label |
| A utility existed but wasn't found, or was misused | An issue labelled `findability`; fix the docs, the index (`crates/README.md` and its groups') or the grouping | the label |
| A change to a tree evaluator: eval's (`eval::run`) or lowering's `reval` | Check it against [ADR 0011](../adr/0011-plain-tree-evaluators/README.md): no caches, fast paths, specializations or clever data structures, and readability before speed. An optimization goes to `eval_ir` or the machine instead; calling a shared step (`run_builtin`, #2813's method runner) is fine while the tree evaluator's own code stays plain (the maintainer, 2026-12-26) | the PR's review |
| A lowering, eval or xir change breaks an optimizer transform's proof or what it assumes (the maintainer, 2026-12-30, #3687) | The change lands with the transform switched off; it doesn't wait for a repair. File a rework issue that cites the change and says which shape or assumption moved, add a `couplings` entry to `docs/weak_edges.json` if the shape is still moving, and redo the impact sort ([PLANNING.md](PLANNING.md#optimizers-follow-semantics)) | the rework issue; #3687's impact sort |
| A constraint from another component | Ask whether that component is drawn too narrowly; generalise it when the result is a natural object | the design issue |
| Work turns up along the way | A new issue under the epic it serves, with blocked-by links. Plans aren't kept in files | the tracker |
| An issue is filed | Add it to the schedule project, last in the order, with its kind: `tools/python/schedule.py add N --kind Feature` (or `Meta`, `Introspection`). Give it one `domain:*` label from the domain map (#1373) and an `area:*` label ([PLANNING.md](PLANNING.md#domains)) | `tools/python/schedule.py list`; the tracker's `rank`; the labels |
| An agent hands off: after two layers, or when its item is done (#2818) | Post a state comment on the issue: `bun tools/typescript/src/state.ts N --post FILE` (FILE, about 25 lines or fewer: the open layers with PR, branch and base; the next step; the files to touch; the traps found; the coordination owed; and a line `Actual: N h`, the agent-hours since its own last such line, rework and rebases after a hand-off included, which `schedule.py actuals` takes when the claims' spans read less, #3129. `state.ts` adds the `<!-- verne-state -->` line). A successor orients with `bun tools/typescript/src/state.ts N` (the issue body and the newest state comment; `--state-only` for the comment alone), not the whole thread | the issue's newest state comment |
| A choice that is the maintainer's | A `decision` question on the issue, and continue on the stated assumption | the label |
| The maintainer answers a `decision` | Act at once (see `Decisions`) | the issue |
| A message from the maintainer that is ambiguous, or that conflicts with the code | Ask before acting; don't silently swap in a corrected reading | the conversation |
| "Walk me through" a set of items | One item at a time, and wait for each answer | the conversation |
| A new recurring rule from the maintainer | Add it to this page | `git log docs/META_CYCLE.md` |

## Periodic and background work

The planning reviews below (the walk of all open issues, the feature-order review, the re-rank, a
milestone reshuffle, the parsimony scans) may be delegated to an agent (the maintainer, 2026-12-25:
"when you do the planning review passes, you can task a fable agent to do them"). Brief it with the
duty and what to read; it posts its results on #1340 and asks through `decision` issues, and the
coordinator acts on its report. Why: they are long reads, and delegating them keeps the coordinator
free for the maintainer's questions and the merges.

| Activity | Cadence | Runs as | Evidence of the last run |
|---|---|---|---|
| Plan step ([PLANNING.md](PLANNING.md#plan-steps)) | at a re-rank or when an issue's layers are planned; when a batch of issues is filed from a design; when a milestone or epic opens or closes; when a `decision` is filed or answered; at the end of a feature-order review or a parsimony pass; and at least every 8 hours (the console's rebuild below). Not on each merge: a merge alone doesn't refresh the console (the maintainer, 2026-12-24, #1327; the 8-hour bound, the maintainer, 2026-12-27) | inline: `tools/python/schedule.py audit` (fix what it lists), triage Handoff (`schedule.py handoff`; [FLOW.md](../FLOW.md#handoff)), re-rank by the two passes ([PLANNING.md](PLANNING.md#two-passes): the blocked-by graph, then the weak edges: blast radius, lowering → eval, the corpus pull, meta payback, collisions; and the tiers of [coverage before JIT mechanics](PLANNING.md#coverage-before-jit-mechanics)), set Claimable on the items made Ready (a `claim:*` label: `any` when its scope and checks are self-contained, else `maintainer` or `local`; [PLANNING.md](PLANNING.md#claiming)), then `schedule.py sync --weak-edges --apply` (the iterations, packed in the two passes' order; the claim comments mirrored into Status and Agent, with expired leases released; Status Handoff for `handoff`-labelled PRs; the `claim:*` labels and the Claimable field in step), one comment on #1340 that names the weak edges behind each move, then `bun tools/typescript/src/trajectory.ts build/trajectory/trajectory.json` and a republish of the console with `index.html` and `trajectory.json` | #1340's latest step; the console's build time |
| Console rebuild (the maintainer, 2026-12-27): the trajectory console rebuilt and republished at every plan step, or every 8 hours, whichever comes first | at each plan step; else 8 hours after the last build | inline, by the coordinator: `bun tools/typescript/src/trajectory.ts build/trajectory/trajectory.json --coverage docs/design/inventory-coverage.json --tests docs/design/julia-tests-coverage.json --edges docs/weak_edges.json --spills scratch/spill`, then a republish of the console with `index.html` and `trajectory.json` ([tools/trajectory/README.md](../tools/trajectory/README.md)) | the console's build time |
| Calibration (the maintainer, 2026-12-25): record the actuals of the issues closed in the last 7 days; post their table on #1340 with the drift since the last calibration and the issues whose actual ran more than 4x over or under their estimate (re-estimate the open ones like them); re-pack the iterations at the new room | about every half day | inline: `tools/python/schedule.py calibrate` (a dry run), then `calibrate --apply` (the actuals, the #1340 comment, `sync`); the console is rebuilt at the next plan step | #1340's latest "Calibration" comment |
| Progress note on #39 | every few merges, and at natural checkpoints | inline | #39's comments |
| Recheck of all open issues | every three to five merges, and at a session's start | inline | #39's "Recheck" comments |
| Parsimony pass: unify, formalise, extract libraries (code, tests and AnTT proof mechanics) over what changed since the last pass; lift duplication that recurs across crates' `testing/` subcrates into a core (a shared Verne testing crate, or `expect`/`testkit`; [CRATES.md](CRATES.md#a-testing-subcrate)); treat proof-writing friction as a library target in its own right, without waiting for a feature to need it (the maintainer, 2026-12-23: "You are empowered to build AnTT combinator widget libraries just to make AnTT easier to write"): general combinators in a shared AnTT library in the rattle or util group, with no Verne specifics, domain ones beside their crate's `lemmas/`, tracked as Meta issues that report what each library replaced; and review `scratch/spill/` (first `bun tools/typescript/src/spill.ts collect`, then `count`, whose lines go in the pass's comment): act on each candidate's index fix (PITFALLS, a skill note, a group's README, the symbol index, a `findability` issue), then delete the entries handled | **every 12 hours at most** (the maintainer, 2026-12-22: "every few merges" let 2.6 days go by), and at layer and milestone boundaries; checked in Decisions, before every cycle; and earlier when a pass clearly changes the default trajectory, as before a large layer whose order an audit or the spill backlog could change (the maintainer, 2026-12-23) | read-only background agents, which report only their conclusions; quick fixes in one PR, the rest filed as `parsimony` issues | #39's "Parsimony pass" comments: the window covered, the issues filed, the fixes made, and the spills reviewed, by kind |
| Cost-point review (introspection): rank the open spill candidates and other measured costs (failed presubmits, slow loops, repeated searches) by the time they cost; propose the meta work that removes the largest; check that past fixes paid off: does a fixed spill's kind recur after its fix's merge (e.g. missing-import errors after #724)? | with each parsimony pass, and when the maintainer asks | `bun tools/typescript/src/pool_report.ts --since T` (T: the last review's time) prints the measured costs from the session transcripts: pool utilisation, tool time by class, integration, hand-off to merge and failed batch presubmits; then inline, or a read-only agent, for the causes and the ranking. The same run prints the audit's split by time, count and lines (the audit below), so the two duties share one command | #39's "Parsimony pass" comments: the ranked cost points, and the payoff checks |
| Planning economics review (introspection; the maintainer, 2026-12-28, #3412: "treat the whole measurement, balancing, scheduling planning problem as a spillage surface to incrementally optimize"): check (1) the weak-edge weights of the [two passes](PLANNING.md#two-passes), meaning blast radius, lowering → eval uncertainty, meta payback, collision spillage and the couplings of optimizers to XCode, against what happened: the migration hours items built in a radius really needed, the lowering items whose eval impact proved high, the paybacks claimed against those measured, and the rework hours of the transforms that were disabled (and prune the couplings whose `from` issues have all closed); (2) parallelism: the slots in use against the collision cost they caused (`cross-conflict` spills); (3) sequence points: whether each barrier, such as #3379, and each hold paid for itself; (4) the planning tools themselves; (5) the planning spills (`idle-slot`, `stale-wake`, `replan-churn`, `costly-hold`). The cost side is tokens and tool calls per agent run against layers landed and the forecast's movement, at the velocity:spillage knob ([PLANNING.md](PLANNING.md#planning-is-a-spillage-surface)); a weight or rule to change is filed, or proposed on #1340 | with each cost-point review | inline, beside the cost-point review | #39's "Parsimony pass" comments, and #1340 for proposed weights |
| Context-spend review (introspection; the maintainer, 2026-12-28, #3448: "We need ongoing investigation into ways to reduce context spend for equivalent, including around tool calls. Solutions should be baked into the repo, not local memory"): measure the tokens and tool calls per landed layer by source (tool results by command class, agent messages, briefs, model output), and pick the largest lever (#3448 lists the candidates: one check command per layer, quiet wrappers, briefs as repo pointers, the machine-only dialect, read discipline, run shape). **Never rerun real work to measure a fix** (the maintainer, 2026-12-28: "Do not rerun the largest layer just to investigate a fix; that nearly doubles spend. Either investigate toy examples, and have a family of trial policies the machinery can select from and record, giving continuous feedback as we do cost introspection"). Check a mechanism on a toy probe: a small fixed case, such as one tiny crate edit or one short file. Compare levers by trial policies picked and recorded on normal runs: the family in `docs/policies/context.json`, one picked per agent run by `policy.ts pick` (mostly the current best, a small share of trials) and named in its brief, handoff comment and PR body; `pool_report.ts` groups the cost per landed layer by policy. Each pass reads that table and adjusts the family, and the best policy becomes the default as evidence accrues. A fix lives in the repository (tools, scripts, AGENTS.md, the `verne` skill), never only in a session's memory or scratch files | with each introspection pass | `bun tools/typescript/src/pool_report.ts --since T` ("Cost per layer", #3425; by policy once #3448's layer b lands), then inline | #3448's comments: the policy table, and each lever's probe or trial result |
| Proof-cost scan (#2385): where the crates' proof steps go, and the steps that tactics waste: a crate whose failed tactic calls are a third of its steps or more, or a function past 10 M wasted steps, gets an issue under T2 (#241) naming the move ([choose-what-unfolds.md](../strategies/choose-what-unfolds.md)) and its `Saves (h/day)` | with each parsimony pass | inline, a report and never a gate: `bun tools/typescript/src/proof_steps.ts --all` reads the `.dev` states already in `bazel-bin` in seconds, with no build (each one's age shown); `--fresh CRATE …` reruns the ones that matter | #39's "Parsimony pass" comments: the table's top rows |
| Tightening review (the maintainer, 2026-12-23): bottom-up, strengthen the marks our own code carries ([ADR 0004](../adr/0004-strongest-marks/README.md)), and move tests up the ladder toward proof ([ADR 0005](../adr/0005-test-environments/README.md), #977). Local restructuring is in scope where it allows a tighter proof without a performance explosion. Each new mark or contract becomes a ledger claim, so transitive claims can rest on it (`proof_ledger.ts --missing --since` the last review; a crate's marks are its `CRATE.marks` row). After a feature lands, shrink-wrap again: its new code may break totality along the spine, so chase it back up (`bun tools/typescript/src/ladder.ts chase unmark-partial --lib`, then `chase strict` and `chase split`). A feature may also call something its crate's limit doesn't allow (an `-effects` goal): fix the call, or widen the table with a reason (`limits.ts`) | with each parsimony pass, and whenever a crate is touched | the marks survey per crate (`#![total]`, `#![never_panics]`, `#[partial]`, `panics_only_if`, `io` clauses), then a probe that adds a mark and builds; the test ladder's count per crate (`bun tools/typescript/src/ladder.ts rungs`: checks by rung, and runner bodies strict and partial); the changes as a stack | #39's "Tightening review" comments, and the tracking issue |
| Feature order review (introspection; the maintainer, 2026-12-22): review the order of the next feature layers from the effects of the choices made so far and the workaround surface, meaning what missing features force: refused forms (ranked by the programs of Julia's own tests they block and by what has them downstream in the tests' call graph, `bun tools/typescript/src/julia_tests.ts run` then `rank`: `build/julia_tests/rank_issues.tsv`, by issue, read into the schedule's Rank; `rank.tsv` by blocker, whose top names without an issue get one filed and a line in `tests/conformance/julia_tests/blockers.tsv`; #2551), known differences, probes or programs that can't be written, generators that leave shapes out, layers shaped around a gap. Keep the three tiers of [coverage before JIT mechanics](PLANNING.md#coverage-before-jit-mechanics) (the maintainer, 2026-12-30): framework refinement and semantics, then general support ordered by impact over the conformance corpus (optimizer transforms included, each placed by its measured impact and not by a rule), then JIT mechanics (an evaluator generating code for parts of XCode: nothing filed yet); cite the measurement behind each optimizer's place. Weigh `feature-gap` spills by time; file what has no issue; move issues in the schedule (`schedule.py move`) and their blocked-by links to match; put structural changes to the milestone plan to the maintainer as `decision` issues | with each parsimony pass, at layer and milestone boundaries, and when the maintainer asks | a read-only agent sweeps the evidence; the conclusions are checked inline | #39's "Feature order review" comments (the first: 2026-12-22, which filed #739, #740 and #741) |
| README overview (the maintainer, 2026-12-23): README.md's "Project overview", written for a reader new to the project, not for whoever runs it. It covers what Verne is, how a program runs, how it's checked, what runs today (an example program checked against Julia), what's next, the milestones in plain words, the potential Julia bugs (the open `upstream-julia` issues, each linked, with ADR 0001 for where Verne differs on purpose), the potential Rattle bugs (the open `upstream-rattle` issues, a sibling list kept current the same way; 2026-12-24), where to start reading, and an organized index of `docs/`, grouped by what a reader comes for, which each rebuild may reorganize (2026-12-24). No internal process vocabulary. Its first line stamps the time it was written. Refresh it at each milestone or barrier boundary; otherwise when at least 8 hours have passed since that stamp and a newcomer would see something changed (a milestone, what runs, what's next), and never more often than every 8 hours (the boundaries, the maintainer, 2026-12-30) | checked at the start of each cycle, beside the decisions check | inline; the example program run through `verne` and the reference Julia before it goes in | README.md's stamp |
| Staleness review (the maintainer, 2026-12-30: "some of the docs are outdated. we want a periodic review of what exists in the repo, and if it appears to be orphaned, dead, or no longer being updated. these things should be either auto-fixed (if the fix is clear) or elevated to the user (if the fix is non-obvious, or large)"): the whole repository read for what is orphaned, dead or no longer kept up: docs whose claims contradict the code or a later decision (tools, files, flags or process rules that changed; issues cited as open that closed), broken links, docs no index reaches, docs left behind while their code moved on; tools nothing calls and no README row lists, and rows for tools that are gone; crates and tests nothing depends on or runs; index rows (crates/, tools/, README.md's documentation index, the group READMEs) pointing at nothing, or missing. Existing checkers first (`crate_docs.ts`, `cited.ts`, `presubmit.sh --static`) | daily, and at each milestone or barrier boundary | a read-only-then-fix agent in its own worktree: the clear, small fixes (a stale name with an obvious successor, a dead link with an obvious target, a missing row, a trivially dead script) as one PR labelled `handoff`; the rest, and any deletion beyond a small script, escalated to the maintainer through the coordinator, each with its evidence, options and a recommendation | #39's "Staleness review" comments: the window, the fixes by kind, the PR and the number escalated |
| Float port-forward and re-examination (the maintainer, 2026-12-25): rebase each Float PR onto `main`, and re-read it for fit, subsumption and plan impact; significant rework goes on a new branch and PR, cross-cited with the Float PR ([FLOW.md](../FLOW.md#float)) | at each plan step, and after a merge that touches a Float PR's files | a background agent in a pool worktree | the rebase comment on each Float PR |
| Foundation rescan | when a foundation lands, and at milestone boundaries | a background agent | `backport` issues |
| Introspection:meta:feature audit: classify the work since the last audit as introspection (spill capture and review, audits, cost-point analysis, payoff checks), meta (tools, harnesses, libraries, parsimony, process) or feature, by the schedule project's Kind field (a layer mixing kinds split by share), by time, with count and lines as proxies, against the 10:50:40 budget. Time is **agent-hours**, read from the session transcripts on the coordinator's machine: each pool agent's active time (the gaps between its transcript records, leaving out gaps over 45 minutes), by task: a run is cut at each message from the coordinator, and a task's time is shared equally among the Kinds of the issues that message assigns (an agent's run lasts hours and holds many tasks, so the Kind of its first issue is not its Kind: on 2026-12-25 that gave 9:15:76 where the tasks gave 3:59:38, #1340), while the merge coordinator's time is meta whatever issues its brief names; and the coordinator's own active time (gaps of 5 minutes or less), which is meta, with plan steps, merge batches and their repairs. Work that ends in no PR (scans, audits, filing, hand-off and Float integration) is counted the same way, as its agent's hours. For a stretch one session worked alone, its active time is charged to the next PR it opened; the gap between merges stopped measuring anything once ten agents merged in batches (#1719). An audit says which method it used, and names any issue whose Kind it overrode; when meta is under, the next cycles take meta items first (the audit's suggestions filed as `parsimony` issues) | daily, and when the maintainer asks | a background agent, read-only | #39's "Introspection:meta:feature audit" comments (before 2026-12-23, "Meta:feature audit") |
| Spike on a set-aside blocker | when a blocker is encapsulated | a background agent in its own worktree, or a spike issue | the spike issue |
| Presubmit | before each merge | a background job; the tree stays untouched until it ends | the stamp `ship.sh` reads; the PR body |
| Fresh presubmit (the maintainer, 2026-12-25, #2253): one full presubmit with `PRESUBMIT_FRESH=1`, which reuses no recorded pass, so that an input a reuse key leaves out, or a flaky check recorded on a lucky run, shows within a day | once per merge lane per day, and after a Julia or toolchain change | each merge lane, as one batch's presubmit: `MERGE_LANE=L PRESUBMIT_FRESH=1 bun tools/typescript/src/merge_queue.ts presubmit start REV NAME`. Every `presubmit start` prints the lane's last fresh pass, and says to run this one fresh when there is none in 24 h | the lane's #39 post for that batch says it ran fresh; `build/merge_queue/fresh.tsv` (git-ignored) holds each passing fresh run's time, lane, name and commit |
| Bazel output bases (the maintainer, 2026-12-27, #3245): orphan bases removed, and idle ones cleaned, never a worktree in use; never after each build ("too aggressive"). The coordinator checks `df /` on its loop's ticks: on 2026-12-27 the root disk filled (about 650 GB of bases, 122 GB of them orphans) and every build failed | daily | inline, by the coordinator: `bun tools/typescript/src/bazel_bases.ts` (a dry run, with sizes), then `--apply`. Dropping a worktree is `tools/shell/drop_worktree.sh PATH`, which expunges its base first, never a bare `git worktree remove` | the run's output in the coordinator's log |
| The Rattle stream: Rattle notes ([ADR 0006](../adr/0006-rattle-policy/README.md)) | a note when a Rattle gap or bug costs a cycle; refinement between main-line layers | file or refine an `upstream-rattle` issue in ADR 0006's form, read-only (Rattle's source, scratch copies of verne's `.dev` scripts); work around the gap on verne's side meanwhile | `upstream-rattle` issues |
| Side requests (the tracker, tools) | when asked | a background agent in its own worktree, opening a PR that it merges itself once its full presubmit passes | the PR |
| Drift run (#1542; [fidelity.md](design/fidelity.md#version-as-data)): `tools/shell/drift.sh` runs the corpus and the difftests' regressions under the reference, the newest 1.14 and the nightly, with the bump-time checks; each new line is triaged into the ledger, [julia-versions.md](julia-versions.md), with its upstream change and class | weekly, and before any bump | a background agent in a pool worktree; the ledger's new rows as a PR | the stamp of the newest triaged run, in the ledger's nightly section |
| Reference Julia bump | when Julia 1.14.0 is released, and at each later bump | inline, by the playbook, [julia-bump.md](julia-bump.md): drift and triage, the tables, the specs bottom-up, then `tools/reference_julia` and the regenerated outputs | `git log tools/reference_julia` |

## Concurrency

- **One writer per tree.** A background agent that edits files works in its own git worktree.
- **The presubmit holds its tree** until it ends.
- **The tracker has one writer at a time.** Datasets are updated with `if_version`, and an asset
  is deleted only once nothing references it.
- **Stacks are built bottom-up on one line of branches**, and merged bottom-up while the upper layers
  are still being built. Unrelated parallel PRs on the same files conflict.
- **Address agents by role, resolved from the map at send time** (the maintainer, 2026-12-28: "Local
  agent ids should live in a local map file, not memory"). The coordinator keeps the one map of live
  agents, `scratch/agents.tsv` in the main checkout (git-ignored; a line per role, `role<TAB>id`):
  `coordinator`, `rework` (the serial lane, 2026-12-29 to 2026-12-30), `lane-1`, `T1`–`T4`, `tool-1`,
  and the duties' agents (`lane-2` retired on 2026-12-29). Briefs, messages, issues and memory name
  roles, never ids. In the same turn as each message, resolve the role
  (`awk -F'\t' '$1=="lane-1"{print $2}' scratch/agents.tsv`) and send to what it prints; a role
  marked `-` has no live agent, so message the coordinator instead. A message to an agent that has
  finished wakes it, possibly into a worktree that is now someone else's: on 2026-12-28 stray messages
  to stale ids woke seven finished agents, twice into a worktree another agent then held.
- **Stop an agent before reusing its worktree:** stop it, update the map (`scratch/agents.tsv`), and
  only then brief the next agent there.
- **A merge lane never ends its run while a batch is in flight** (2026-12-28). A lane waiting on the
  other lane, or on a presubmit, arms a background waiter first: a loop that polls `origin/main` (or
  the awaited branch) every few minutes, for a bounded time, and wakes it. A lane that stopped to wait
  with nothing armed left its batch stranded until the coordinator noticed.
- **Messages between agents use the trial dialect** ([AGENTS.md](../AGENTS.md#machine-only-text);
  2026-12-28, #3412): one line per item, `PR #N head SHA | checks | next | blocked | spill`, with
  details on the issue's state comment. Text a person reads keeps its prose standards.
- **A held PR gets a comment naming what holds it** (2026-12-28): the barrier issue, the batch or the
  PR it waits for, so that its author and the next triage see why it isn't merging.
