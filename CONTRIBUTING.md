# Contributing to Verne

How a change gets from an idea to `main`. The rules for the code itself are in
[AGENTS.md](AGENTS.md) and [the spec](docs/SPEC.md); how it is written is [STYLE.md](STYLE.md).
Agents and people follow the same process. Who takes part, the flow of work through the project's
Status, and what each PR label means and allows are in [FLOW.md](FLOW.md). Read it before touching a
PR you didn't open: another author's PR may be changed only in Handoff or Float.

## 1. Start from an issue

GitHub issues are the plan: there are no plan files.

- Start at the pinned entry issue, [#246](https://github.com/crutcher/verne/issues/246), for the epics
  and the process, and at #39 for the current state.
- Take the next item (`tools/python/schedule.py next`), and claim it with `schedule.py claim N --agent
  REF --branch B` ([docs/PLANNING.md](docs/PLANNING.md#the-work-queue)).
- Work you find along the way becomes a new issue, filed under the epic it serves
  (`tools/python/schedule.py add N`).
- A question only the maintainer can answer goes on its issue with the `decision` label. Don't
  guess the answer.

## 2. Work on a branch, never on `main`

**Never commit to `main`, not even locally.** Every edit is made on a local branch, created before
the first edit.

- For one step, use a plain branch. For more than one, use a stack of small layers on one line of
  branches (`gh stack init NAME`, then `gh stack add NAME` for each next layer). Each layer builds,
  proves and passes on its own.
- Advice, not a rule (#3679): put a stack's changes to the public specs of low crates (`types`,
  `eval`) together into its lowest layer. Each such change proves every crate above it again, even
  an unused definition (at least 68 proofs and tests for one in `types`), while a layer with only
  private changes proves its own crate. Where that makes a layer hard to review, clarity goes first.
- Check that `gh stack init` and `add` succeeded, and that the branch name is new. A failed `init`
  leaves you on `main`.
- If a commit lands on `main` anyway: branch it (`git branch NAME`), switch to that branch, and point
  `main` back at `origin/main` (`git branch -f main origin/main`).
- Never use `git checkout -- FILE` to undo an experiment: it throws away uncommitted work. Restore
  from a copy, or from `git show HEAD:FILE`.

## 3. Write it

- Read [AGENTS.md](AGENTS.md) first: before writing code, before writing a utility, and the loop.
- Look for an existing library or lemma before writing one. [crates/README.md](crates/README.md)
  lists every library, and `bun tools/typescript/src/lemmas.ts` searches the lemmas. A utility that
  existed but wasn't found is a defect: file it with the `findability` label.
- A new crate meets [docs/CRATES.md](docs/CRATES.md): its README sections, its marks, and its
  testing subcrate if it has one.
- A decision that shapes the design gets an ADR in [adr/](adr/README.md). Read the ADRs that cover
  what you change.
- A mistake that costs you a build cycle goes in [docs/PITFALLS.md](docs/PITFALLS.md). A gap in
  Rattle becomes a Rattle note ([ADR 0006](adr/0006-rattle-policy/README.md)); Rattle itself is
  read-only for now.

## 4. Check it

Every claim is checked by the build, and the tests that apply.

| When | Run |
|---|---|
| After each edit | `bazel run //crates/GROUP/NAME:NAME.dev` (open goals; no verdict) |
| For the verdict | `bazel build //crates/GROUP/NAME`, then `bazel test` on its tests |
| Before each commit | `tools/shell/presubmit.sh --static` (about ten seconds) |
| Each layer below a stack's top | `tools/shell/presubmit.sh --static` only (#3680) |
| Before merging | the full presubmit on the top commit (below) |

There is no CI (#6), so the full presubmit is the gate, and the gate is at the merge: pushing a branch or
opening a pull request doesn't need it ([FLOW.md](FLOW.md): agents push and hand off, and whoever merges
runs the full presubmit and adds `mergeable`). It needs the reference Julia on the
`PATH` and fails without it:

```sh
PATH=$HOME/.julia/juliaup/julia-1.14.0-rc2+0.x64.linux.gnu/bin:$PATH \
  tools/shell/presubmit_snapshot.sh REV
```

It checks `REV` in a sibling worktree, so your tree stays free to edit while it runs (a few
minutes): run it in the background and keep building the next layers. In a stack it runs on the top
layer only, and each layer below gets `--static` and no builds or tests of its own (#3680). If the
top fails, find the first layer that fails by halving, running only the targets that failed: the fix
belongs in that layer. The cost: a layer broken and then repaired by a later one goes unnoticed, so
where one layer lands before the rest, it is the top of what lands and gets the full run.
`tools/shell/layer_check.sh` stays, for work on one layer.
`tools/shell/presubmit.sh --install-hook` makes `git push` refuse to update `main` with a commit that hasn't
passed, or that no passed one stands on. Every other branch goes through.

The rules a pass must keep are [AGENTS.md's](AGENTS.md#rules) (from [the spec](docs/SPEC.md)): above
all, never get a pass by weakening a contract, strengthening a `requires`, or skipping proofs.

## 5. Commit, submit, merge

- **Commit messages** follow [STYLE.md](STYLE.md#commits-and-pull-requests): what changed, why, and
  a `Checked:` paragraph saying how it was checked.
- **Submit** a stack with `gh stack submit --auto --open` (`git fetch --prune` first if it reports
  stale info). A single branch ships with `tools/shell/ship.sh`.
- **Title each PR** with its commit's subject before merging. A layer of several commits otherwise
  merges under its branch name.
- **Merge** only after the full presubmit has passed on that exact commit, and after reading its
  verdict:
  - a stack: `gh stack merge TOP --squash --yes`;
  - a single PR: `gh pr merge N --squash --subject "SUBJECT (#N)" --delete-branch`.
- **Afterwards,** pull `main`, close the issues the change finished with a comment naming the PR, and
  rebase any layers still above it.

## What happens every time, and every so often

[docs/META_CYCLE.md](docs/META_CYCLE.md) maps the recurring duties: rechecking open issues, the
tightening review after a feature lands, parsimony scans, introspection, and tracker refreshes.
