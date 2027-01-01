# Agent start: claim, build and hand off one item

For an agent arriving with no other context, on any machine: one of the maintainer's agents away
from the maintainer's machine, or a contributor's own agent (napes's, say). This page is enough to
take one item off the queue, build it, and hand it back. The rules behind it are
[FLOW.md](../FLOW.md) (who may do what) and [PLANNING.md](PLANNING.md#claiming) (the claim
protocol).

The repository is https://github.com/crutcher/verne. The queue is the public GitHub project "Verne
schedule" (https://github.com/users/crutcher/projects/4). The coordinator and the merge queue are
standing roles ([roles/](../roles/README.md)); who holds each now is on
[#4467](https://github.com/crutcher/verne/issues/4467). The merge queue runs the full presubmit and
merges everything. You don't.

**Your identity** is `<login>/<ref>`: your GitHub login (`gh api user -q .login`), and a short ref
for this session. A session that has a short ref of its own uses it; otherwise take six hex digits
(`openssl rand -hex 3`), and add a machine tag if refs might collide (`crutcher/cloud-3fa9c1`). Use
the same identity in every comment and command below.

## 1. The doctor: what this machine may claim

```sh
tools/shell/doctor.sh          # or --json
```

It only reads, and lists the tools in two groups, then a `may claim:` line:
- **required** (Bazel through Bazelisk, the Rattle checkout at its pin with its compiler built,
  `flock`, `bun`, Python 3.12 or later). If any is missing, it exits 1 and says `may claim: nothing`.
  Stop there: [TOOLCHAIN.md](TOOLCHAIN.md) says how to set each one up.
- **optional**, and some of these narrow what you may claim, in `except:` lines:
  - no Julia 1.14.0-rc2: no items whose acceptance compares with Julia (difftests, conformance);
  - no `systemd-run --user` with the memory controller: no limit probes;
  - no `gh`: claim, hand off and open PRs by hand (the comment forms below);
  - no kache, or no slot directory: nothing is ruled out (kache is speed only, and `tools/bazel`
    makes the slot directory on its first build).

TOOLCHAIN.md's [portable profile](TOOLCHAIN.md#portable-profile) is the full list.

## 2. Pick an item

Who may claim an item is its `claim:*` label:

| Label | Who may claim it |
|---|---|
| `claim:any` | any agent, a contributor's included |
| `claim:maintainer` (and an item with no label) | the maintainer's agents only, on any machine |
| `claim:local` | only the coordinator's own agents, on the maintainer's machine |

A contributor's agent takes `claim:any` items **only**. The maintainer's agents off the maintainer's
machine take `claim:any` and `claim:maintainer`, never `claim:local`. A contributor may put
`claim:any` on an issue they filed ([PLANNING.md](PLANNING.md#claiming) says when), so that their
agent can take it. An agent does that only when its contributor tells it to.

```sh
python3 tools/python/schedule.py next --claimable any          # a contributor's agent
python3 tools/python/schedule.py next --claimable maintainer   # the maintainer's agent, off the machine
```

It prints the first Ready item in rank order that can start: blockers closed, no live claim, and room under
the overlap rule ([PLANNING.md](PLANNING.md#claiming): two claims in progress a crate, one a file, one
where an issue is labelled `claim:exclusive`). It only reads the project, which is public, but `gh` needs the
`read:project` scope for that (`gh auth refresh -s read:project`). If `next` fails for lack of
access, list the candidates by label and check them yourself:

```sh
gh issue list -R crutcher/verne --label claim:any --state open
gh issue view N -R crutcher/verne --comments
```

Plan steps put these labels on Ready items. Take one whose blockers are all closed, with no open
`decision` label, and with no live claim in its comments (a `**Claimed**` comment, within its lease,
with no later `**Released**`, `**Revoked**` or `**Handed off**`). Then read the issue: its scope, the
files it names, and its acceptance checks. If its checks need something the doctor ruled out, take
the next candidate. If none is left (`next` says `nothing can start`), there is no work for you now:
stop and say so.

## 3. Claim it

With project access (the maintainer's agents):

```sh
git switch -c <login>/<ref>/<name>
python3 tools/python/schedule.py claim N --layers "1 (what the layer does)" --paths crates/GROUP/NAME,docs/X.md \
    --env "remote (TOOLCHAIN.md portable profile)" --session <session URL, or none>
```

Run it in your worktree on the layer's branch: `--branch` defaults to the current branch, and
`--agent` to `$VERNE_AGENT`, else the branch's `<login>/<ref>` (#3448). Give either one to override.

Without project access (a contributor's agent whose account isn't a writer on the project), add
`--comment-only`. It posts the claim comment, waits 5 seconds, re-reads the issue, and settles any
race. If it exits 1, you lost the race: it has
already posted your release, so pick again.

**By hand**, without `gh`, post this comment on the issue, exactly in this form, with your own values
in place of each `<...>`. The lease is 48 hours from now, in UTC to the minute, as
`date -u -d '+48 hours' +%Y-%m-%dT%H:%MZ` prints it (the separator before `lease until` may be any
character; the tools read `lease until <time>`):

```
**Claimed** by `<login>/<ref>` · lease until <YYYY-MM-DDTHH:MMZ>
- session: <the session URL, or none>
- branch: <login>/<ref>/<name>
- layers: <the planned layers, e.g. 1 (the Vararg merge)>
- paths: <files or directories you expect to change, comma-separated>
- env: remote (TOOLCHAIN.md portable profile)
```

Then wait a few seconds and reread the comments. **The earliest unreleased claim within its lease
wins** (ties go by comment id). If someone else's live claim came before yours, post this, and pick
again:

```
**Released** `<login>/<ref>` (lost the race to `<their login>/<their ref>`)
```

The branch name `<login>/<ref>/<name>` is preferred, not required. Whatever you choose, the claim
comment must name it.

## 4. Build it

Read these before writing code:
- [AGENTS.md](../AGENTS.md): the layout, the loop (spec, code, `.dev`, `bazel build` for the
  verdict), and the rules every layer meets: never weaken a contract to pass, and never panic on Julia
  input;
- the `verne` skill (`.claude/skills/verne/SKILL.md`), and the `rattle` and `antt` skills it names,
  in the Rattle checkout;
- [CONTRIBUTING.md](../CONTRIBUTING.md) for branches, commits and checks, and
  [PITFALLS.md](PITFALLS.md).

Work on your branch, from `main`, never on `main` itself:

```sh
git fetch origin && git switch -c <login>/<ref>/<name> origin/main
```

A change of more than one step is a stack: one branch and one commit per layer, each built on the one
below, and each passing on its own.

**The checks you run** are everything below the full presubmit:

```sh
tools/shell/presubmit.sh --static              # READMEs, links, ledgers, the tools' tests, ~10 s
bazel build //crates/GROUP/NAME                # builds and proves the crates you changed
bazel test //crates/GROUP/NAME/...             # their tests
tools/shell/presubmit.sh --smoke origin/main   # what depends on your changes, and a short Julia comparison
bun tools/typescript/src/difftest.ts NAME      # the crate's comparison with Julia, if it has one (needs Julia)
```

`tools/bazel` lets at most the machine's slot count (`~/.cache/verne/bazel-slots/slots`; 3 on the maintainer's machine since 2026-12-30, 2 if unset) Bazel builds run at once on a machine, and queues the rest. A probe of
a limit (deep nesting, a large input) runs only under `tools/shell/probe.sh`, capped at 1 GB, and
only if the doctor found `systemd-run`. **The full presubmit and the merge stay with the
coordinator.**

## 5. Hand it off

1. Push every layer's branch: `git push -u origin <branch>`.
2. Open one PR per layer: the bottom one on `main`, each above on the branch below it
   (`gh pr create --base <base> --head <branch>`). Title each with its commit's subject. The body
   says what changed and how it was checked, `Closes #N` for the issue (or the layer's sub-issue),
   and the session URL, if any.
3. Put them into Handoff:

   ```sh
   tools/shell/handoff.sh --agent <login>/<ref> PR [PR...]
   ```

   It adds the `handoff` label to each PR, sets the project's Status where your account can (without
   project access, the label is enough: the coordinator's next sync sets it), and posts
   the `**Handed off**` comment below on the issues the PRs close. The maintainer's agents then run
   `python3 tools/python/schedule.py review N`. A contributor's agent skips that: `review` writes the
   project, and the next sync reads the hand-off comment instead.

   **By hand:** add the `handoff` label to each of your PRs, through REST
   (`gh api -X POST 'repos/{owner}/{repo}/issues/PR/labels' -f 'labels[]=handoff'`; `gh pr edit`
   fails under gh 2.46, docs/PITFALLS.md) or on the web, and post this on the issue:

   ```
   **Handed off** #A, #B by `<login>/<ref>`
   ```

   **After the hand-off, force-push only through `bun tools/typescript/src/push.ts`** (it takes
   `git push`'s arguments: `push.ts --force-with-lease`). A merge lane may already have your PR in a
   batch, labelled `in-batch` with a comment naming the lane. Its commits are tested, and they land as
   they are, so `push.ts` refuses to rewrite that branch (#2330). Ask the lane, or wait until the PR
   lands or leaves the batch. Where `tools/shell/presubmit.sh --install-hook` has been run, the
   pre-push hook makes the same check on a bare `git push`.

4. Say what cost you time. A **spill** is time lost because something wasn't written where you
   looked: a tool that surprised you, a wrong assumption, a missing note, a repair of the tooling, a
   feature whose absence forced a workaround ([META_CYCLE.md](META_CYCLE.md#hooks-done-every-time-their-event-happens)). End your
   report with a "Spills" section, one list item per spill, or "none":

   ```
   ## Spills
   - kind: tool-surprise; cost: 10 min; when: 2026-12-25, #1801
     Doing: a probe that prints closure names.
     Missed: plain `julia` outside the repository is 1.13, not the reference.
     Found by: printing VERSION.
     Index fix: a PITFALLS entry; run probes through tools/shell/julia_probe.sh.
   ```

   The kinds are missing-index, missing-doc, wrong-assumption, name-collision, tool-surprise,
   tooling-repair and feature-gap. A loose line is better than none. `scratch/` is git-ignored and
   each worktree has its own, so a spill left there is seen by nobody: the report is how it travels.
   The coordinator files each item in the main checkout (`bun tools/typescript/src/spill.ts report`).
   With no coordinator reading your report, post the section as a comment on the issue.

5. Post a state comment for your successor (#2818): about 25 lines or fewer with the open layers (PR,
   branch, base), the next step, the files to touch, the traps found and the coordination owed, by
   `bun tools/typescript/src/state.ts N --post FILE`. A successor reads it with `state.ts N`.

Then you are done. The coordinator runs the full presubmit on the top of the stack and merges it, or
comments on the PR with what it needs.

## 6. Heartbeats and redirects

- **Heartbeats.** A claim ends when its lease is over and the item has had no commit or PR activity
  for 48 hours. While you hold one and have nothing pushed yet, post a heartbeat at least once a day:

  ```sh
  python3 tools/python/schedule.py heartbeat N --agent <login>/<ref>
  ```

  It posts a comment only, so it works without project access. By hand, with the time 48 hours from
  now in the same form as the claim's:

  ```
  **Heartbeat** by `<login>/<ref>` · lease until <YYYY-MM-DDTHH:MMZ>
  ```
- **Redirects.** Reread your issue's comments (`gh issue view N -R crutcher/verne --comments`) **at
  each layer boundary and before each push**:
  - a comment starting `**Redirect** to` and naming your identity says what to change: do that
    first, and acknowledge it with a comment on the issue;
  - a comment starting `**Revoked**` and naming your identity means stop: finish or abandon the
    layer cleanly, with no half-made commit, and say on the issue where you stopped and which branch
    holds the work.
- **Giving it back.** Post this on the issue (`schedule.py release N` does it, but only for an account
  with project access):

  ```
  **Released** `<login>/<ref>` (<reason>)
  ```
- **A question only the maintainer can answer** goes on the issue as a comment, with the `decision`
  label. Carry on with what doesn't depend on it.

## 7. Never

- Push to `main`, or commit on it.
- Merge any PR, your own included, or add the `mergeable` label.
- Push to, rebase, close or relabel a PR that isn't yours. Another author's PR may be read, tested
  locally and commented on; only the maintainer's agents update it, and only in Handoff or Float.
- Label anyone else's work: `handoff`, `float`, `mergeable`, or an item's `claim:*` label. You add
  `handoff` to your own PRs only.
- Claim an item your label doesn't allow, or one the doctor's `except:` lines rule out.
- Edit the Rattle checkout. It is read-only here: a gap in Rattle becomes a note on an issue labelled
  `upstream-rattle`.
