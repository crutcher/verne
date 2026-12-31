#!/bin/bash
# The check that stands in for CI: run it before a pull request is merged. Pushing a branch doesn't need it
# (FLOW.md: the gate is at the merge, and a pass on a PR's exact head is its `mergeable` label).
#
#   tools/shell/presubmit.sh                 check the commit that is checked out
#   tools/shell/presubmit.sh --smoke [BASE]  a quick check of what changed since BASE (default origin/main)
#   tools/shell/presubmit.sh --no-build      skip Bazel, to try the other steps. This is never a pass.
#   tools/shell/presubmit.sh --static        only the static checks, in about ten seconds and with no Bazel,
#                                      before committing as well: READMEs, ledgers, tools' tests,
#                                      the spec tools, ADR cases and generated files. Never a pass.
#   tools/shell/presubmit.sh --install-hook  make `git push` refuse to update main with a commit
#                                      that hasn't passed, or to rewrite a branch held in a merge batch
#
# Every run ends with a table of where its time went, a line a step (#2253).
# After the static checks, the steps run at the same time where they can (#3565): the mutant sample in a
# copy of the head beside the build, and the steps that read the build's outputs beside each other once it
# has passed, each with its log under build/presubmit_steps/, printed whole, in order, when all have ended.
# PRESUBMIT_FRESH=1 runs every check: without it, the steps that say so report a pass recorded for the
# same inputs (tools/typescript/lib/reuse.ts, #2253) and don't run it again.
#
# A pass writes the commit's hash to build/presubmit.ok, which the hook and ship.sh read. The hook lets
# every branch but `main` through, and for `main` a commit that the passed commit stands on too.
#
# For a stack, run the full check on the top layer only. Between layers, --smoke builds and tests the
# Bazel targets that depend on the changed files, runs the tools' tests if tools/ changed, and a short
# Julia comparison for a crate that changed. It skips the conformance regeneration and the long runs.
# A smoke pass is never a pass for the hook.

set -euo pipefail
. "$(dirname "$0")/caller_root.sh"
. "$(dirname "$0")/overlap.sh"
root=$(caller_root tools/shell/presubmit.sh)
echo "presubmit.sh: checking $root" >&2
cd "$root"
# Scratch files go under $TMPDIR when it is set, as mktemp's do (/tmp ran out of inodes, B57).
TMP="${TMPDIR:-/tmp}"

# The reference Julia, one version for every tool: tools/reference_julia (#366).
reference_julia=$(cat tools/reference_julia)
stamp=build/presubmit.ok

if [ "${1:-}" = --install-hook ]; then
  hook=$(git rev-parse --git-path hooks/pre-push)
  cat > "$hook" <<'EOF'
#!/bin/bash
# Installed by tools/shell/presubmit.sh. Refuses to update main with a commit that the presubmit hasn't passed,
# and to rewrite a branch whose PR a merge lane holds in a batch (tools/typescript/src/push.ts, #2330).
root=$(git rev-parse --show-toplevel)
refs=$(cat)
if [ -f "$root/tools/typescript/src/push.ts" ]; then
  bun "$root/tools/typescript/src/push.ts" --hook "$@" <<< "$refs" || exit 1
fi
passed=$(cat "$root/build/presubmit.ok" 2> /dev/null || true)
while read -r _ local_hash remote_ref _; do
  [ "$remote_ref" = refs/heads/main ] || continue
  [ "$local_hash" = 0000000000000000000000000000000000000000 ] && continue
  # The passed commit, or one it stands on (a lower layer of a stack whose top has passed).
  if [ -n "$passed" ] && git merge-base --is-ancestor "$local_hash" "$passed" 2> /dev/null; then
    continue
  fi
  echo "error: main: $local_hash hasn't passed tools/shell/presubmit.sh, and the last pass (${passed:-none}) doesn't stand on it" >&2
  exit 1
done <<< "$refs"
EOF
  chmod +x "$hook"
  echo "Installed $hook"
  exit 0
fi

build=yes
[ "${1:-}" = --no-build ] && build=no
static=no
if [ "${1:-}" = --static ]; then
  static=yes
  build=no
fi
smoke=no
if [ "${1:-}" = --smoke ]; then
  smoke=yes
  base=${2:-origin/main}
fi
# A full run clears the last pass's stamp first, so that a failed run leaves none. A static or smoke
# check passes nothing, and leaves it be: a static check before committing deleted the stamp that
# presubmit_snapshot.sh had copied back, and ship.sh then refused the commit that had passed (#794).
[ $static = no ] && [ $smoke = no ] && rm -f "$stamp"

# Each step is timed (#2253): when the next begins, or the script ends, the one before is closed, and at
# the end, pass or fail, a table says where the time went, longest first. It is also written to
# build/presubmit.times (seconds, a tab, the step), which presubmit_snapshot.sh copies back. A step run
# beside others (overlap.sh) takes its row when it is recorded, so the rows keep the order of a serial
# run, and has its own time; the table's last line is the run's time from start to end, which is less
# than the rows' sum when steps overlapped.
step_names=()
step_seconds=()
step_open=
step_started=
run_started=$EPOCHREALTIME
step_close() {
  [ -n "$step_open" ] || return 0
  step_seconds[$step_open]=$(awk -v a="$step_started" -v b="$EPOCHREALTIME" 'BEGIN { printf "%.1f", b - a }')
  step_open=
}
step() { step_close; echo; echo "== $1"; step_open=${#step_names[@]}; step_names+=("$1"); step_started=$EPOCHREALTIME; }
times() {
  step_close
  [ ${#step_names[@]} -gt 0 ] || return 0
  mkdir -p build
  local i
  for i in "${!step_names[@]}"; do printf '%s\t%s\n' "${step_seconds[$i]}" "${step_names[$i]}"; done > build/presubmit.times
  echo
  echo "== Where the time went (build/presubmit.times)"
  sort -t "$(printf '\t')" -k1,1 -rn build/presubmit.times |
    awk -F '\t' '{ total += $1; if ($1 >= 1) printf "%7.1f s  %s\n", $1, $2; else small += $1 }
                  END { if (small > 0) printf "%7.1f s  the steps under a second\n", small; printf "%7.1f s  in all\n", total }'
  awk -v a="$run_started" -v b="$EPOCHREALTIME" 'BEGIN { printf "%7.1f s  from start to end\n", b - a }'
}
# On any exit, the steps still running beside are stopped first (their logs printed, marked stopped);
# an interrupt or a TERM ends the run through this trap too.
trap 'overlap_stop "the run ended before it"; times' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
fail() { echo "error: $1" >&2; exit 1; }

# The reference Julia, found once (#1772) by the one finder, tools/shell/julia_probe.sh: as `julia`
# on the path, through juliaup's launcher, or in juliaup's own directories. Its binary's directory
# then goes first on PATH, so that every stage below, and each tool it runs, gets the reference as
# plain `julia`, from a shell whose PATH never had it too. Asked at the first stage that needs it,
# so the static checks don't pay for a Julia start.
julia_found=""
have_julia() {
  if [ -z "$julia_found" ]; then
    local dir
    if dir=$(tools/shell/julia_probe.sh --bindir 2> /dev/null); then
      PATH="$dir:$PATH"
      export PATH
      julia_found=yes
    else
      julia_found=no
    fi
  fi
  [ "$julia_found" = yes ]
}

# A full run needs the reference Julia: without it the Julia stages would be skipped, and a pass
# that skipped them isn't a full check (the maintainer, #980). --no-build and --smoke may skip them.
if [ $static = no ] && [ $smoke = no ] && [ $build = yes ]; then
  step "Julia $reference_julia is found"
  have_julia ||
    fail "a full presubmit needs Julia $reference_julia, and tools/shell/julia_probe.sh doesn't find it: $(tools/shell/julia_probe.sh --bindir 2>&1 | tr '\n' ' ')"
  echo "julia $reference_julia"
fi

if [ $static = no ]; then
  step "The working tree is clean"
  [ -z "$(git status --porcelain)" ] || fail "there are changes that aren't committed, so what passes isn't what is merged"
fi

step "Rattle is at its pin"
pin=$(grep -oE '\b[0-9a-f]{40}\b' docs/TOOLCHAIN.md | head -1)
rattle=$(sed -En 's|^common --override_module=rattle=(.*)/rattle$|\1|p' user.bazelrc 2> /dev/null || true)
rattle=${rattle:-../rattle}
[ -d "$rattle/.git" ] || fail "there is no Rattle checkout at $rattle (see docs/TOOLCHAIN.md)"
found=$(git -C "$rattle" rev-parse HEAD)
[ "$found" = "$pin" ] || fail "Rattle is at $found, and docs/TOOLCHAIN.md pins $pin"
if [ $build = yes ]; then
  [ -x "$rattle/rattle/build/rattle" ] || fail "the compiler isn't built: $rattle/rattle/build/rattle is missing"
fi
echo "$pin"

step "No shipped target skips its proofs"
# A target may skip proofs only if its name ends in _unproved, which marks one for running and timing.
python3 - <<'EOF' || fail "a target skips proofs: name it NAME_unproved if it is only for development"
import pathlib, re, subprocess, sys
bad = 0
for path in subprocess.run(["git", "ls-files", "*BUILD.bazel"], capture_output=True, text=True).stdout.split():
    for rule in re.split(r"^\)", pathlib.Path(path).read_text(), flags=re.M):
        skips = re.search(r"proved\s*=\s*False|\bunproved(_tests)?\s*=|\baxioms\s*=", rule)
        name = re.search(r'name\s*=\s*"([^"]*)"', rule)
        if skips and not (name and name.group(1).endswith("_unproved")):
            print(f"{path}: {name.group(1) if name else '?'}: {skips.group(0)}", file=sys.stderr)
            bad += 1
sys.exit(1 if bad else 0)
EOF
echo "none"

step "Every crate's README meets docs/CRATES.md's baseline"
bun tools/typescript/src/crate_docs.ts > $TMP/crate_docs.$$ || { grep -v " ok$" $TMP/crate_docs.$$; rm -f $TMP/crate_docs.$$; fail "a crate's README is missing or lacks a section that docs/CRATES.md requires"; }
rm -f $TMP/crate_docs.$$
echo "all of them"
step "The crate groups' rules hold (#778)"
bun tools/typescript/src/group_check.ts || fail "a crate breaks its group's rules: see crates/README.md and tools/typescript/src/group_check_exceptions.txt"

step "Every check is named with its environment's qualifier (#980)"
bun tools/typescript/src/check_names.ts || fail "a doc or source names a check without its qualifier: see the expect crate's README"
bun tools/typescript/src/copies.ts || fail "a file marked copy-of differs from its source: change both (tools/typescript/src/copies.ts)"
bun tools/typescript/src/crate_tests.ts || fail "a crate has no tests, or PENDING is stale: docs/CRATES.md, \"Tests\" (tools/typescript/src/crate_tests.ts)"
bun tools/typescript/src/limits.ts || fail "a proved crate doesn't limit what its functions may do: docs/CRATES.md, \"Marks\" (tools/typescript/src/limits.ts)"
bun tools/typescript/src/version_tags.ts > /dev/null || fail "a spec's version tag is malformed, tags nothing, or is newer than the reference: docs/julia-bump.md (tools/typescript/src/version_tags.ts)"
echo "all of them"

step "No file defines a name twice (#4454)"
bun tools/typescript/src/defined_twice.ts || fail "a file defines one top-level name twice, which a merge can do without a conflict: tools/typescript/src/defined_twice.ts"

step "The proof ledgers check (#369)"
bun tools/typescript/src/proof_ledger.ts > $TMP/proof_ledger.$$ 2>&1 || { cat $TMP/proof_ledger.$$; rm -f $TMP/proof_ledger.$$; fail "a proof ledger names a claim, theorem or check that doesn't exist"; }
head -1 $TMP/proof_ledger.$$
rm -f $TMP/proof_ledger.$$
# A warning, not a failure: a new public contract wants a ledger row, or a reason it needs none.
if git rev-parse --verify -q origin/main >/dev/null; then
  bun tools/typescript/src/proof_ledger.ts --missing --since origin/main | grep ' has a contract' | sed 's/^/warning: /' || true
fi

step "No crate is past the line budget"
# A warning, not a failure: AGENTS.md's rule is to split a crate before it gets there (#143).
bun tools/typescript/src/crate_size.ts > /dev/null
echo "measured (tools/typescript/src/crate_size.ts lists every crate)"

# The static checks, before Bazel, so that what fails in seconds doesn't fail after the build's
# minutes (the spill log: twelve presubmits failed late on rules like these, about 15 minutes each).
step "The tools' own tests pass"
python3 -m unittest discover -s tools/python -p '*_test.py' > $TMP/py_tools.$$ 2>&1 || { tail -40 $TMP/py_tools.$$; rm -f $TMP/py_tools.$$; fail "a test of tools/ fails"; }
tail -3 $TMP/py_tools.$$
rm -f $TMP/py_tools.$$
tools/shell/guard_git_sleep_test.sh > $TMP/guard_git_sleep_test.$$ 2>&1 || { cat $TMP/guard_git_sleep_test.$$; rm -f $TMP/guard_git_sleep_test.$$; fail "tools/shell/guard_git_sleep_test.sh fails"; }
rm -f $TMP/guard_git_sleep_test.$$
tools/shell/handoff_test.sh > $TMP/handoff_test.$$ 2>&1 || { cat $TMP/handoff_test.$$; rm -f $TMP/handoff_test.$$; fail "tools/shell/handoff_test.sh fails"; }
rm -f $TMP/handoff_test.$$
tools/shell/guard_restore_test.sh > $TMP/guard_restore_test.$$ 2>&1 || { cat $TMP/guard_restore_test.$$; rm -f $TMP/guard_restore_test.$$; fail "tools/shell/guard_restore_test.sh fails"; }
rm -f $TMP/guard_restore_test.$$
tools/shell/caller_root_test.sh > $TMP/caller_root_test.$$ 2>&1 || { cat $TMP/caller_root_test.$$; rm -f $TMP/caller_root_test.$$; fail "tools/shell/caller_root_test.sh fails"; }
rm -f $TMP/caller_root_test.$$
tools/shell/overlap_test.sh > $TMP/overlap_test.$$ 2>&1 || { cat $TMP/overlap_test.$$; rm -f $TMP/overlap_test.$$; fail "tools/shell/overlap_test.sh fails"; }
rm -f $TMP/overlap_test.$$
# A crate's one record (NAME.txt) or its records one per file (NAME/, #1710).
for known in tests/mutants/*.txt tests/mutants/*/; do
  [ -e "$known" ] || continue
  name=$(basename "$known" .txt)
  out=$(bun tools/typescript/src/mutants.ts "$name" --check-known 2>&1) || { echo "$out"; fail "$known lists a mutant that the source no longer makes, has an unread survivor, or a record with no stamp or no file"; }
done

if [ -f tools/typescript/package.json ]; then
  step "The TypeScript tools type-check and their tests pass (tools/typescript/README.md)"
  (cd tools/typescript && bun install --frozen-lockfile > /dev/null && bun run test) > $TMP/ts_tools.$$ 2>&1 || { tail -20 $TMP/ts_tools.$$; rm -f $TMP/ts_tools.$$; fail "the TypeScript tools fail"; }
  rm -f $TMP/ts_tools.$$
fi

step "The names the tools look up on GitHub resolve (spill 041)"
# A repository, project or field renamed on one side only breaks the tracker's sync after merging.
# `|| code=$?`, not `; code=$?`: under `set -e` a nonzero exit would end the script before the case.
code=0; python3 tools/python/schedule.py check || code=$?
case $code in
  0) echo "resolved" ;;
  2) echo "warning: skipped, since GitHub can't be asked" >&2 ;;
  *) fail "tools/python/schedule.py names something GitHub doesn't have: rename it on both sides" ;;
esac

step "Every refused conformance program waits on an open issue (#1784)"
# A program in tests/conformance/unsupported/ whose issues all closed should run now: move it to run/.
code=0; bun tools/typescript/src/unsupported.ts --check || code=$?
case $code in
  0) ;;
  2) echo "warning: their issues' states skipped, since GitHub can't be asked" >&2 ;;
  3) echo "warning: this branch is behind origin/main, which has re-cited or lifted those programs: rebase" >&2 ;;
  *) fail "an unsupported/ program cites no issue, or only closed ones: see tools/typescript/src/unsupported.ts" ;;
esac

step "Every refusal names a registered site, lifted by an open issue (#2544)"
# Each `Exception::Refused(N)` is in tests/refusals/registry.tsv, each row is thrown and cites an open issue,
# and no file has more bare `Exception::Unsupported` than tests/refusals/unmigrated.tsv allows.
code=0; bun tools/typescript/src/refusals.ts --check || code=$?
case $code in
  0) ;;
  2) echo "warning: the refusal codes' issues' states skipped, since GitHub can't be asked" >&2 ;;
  3) echo "warning: this branch is behind origin/main, which has dropped or re-cited those codes: rebase" >&2 ;;
  *) fail "a refusal is unregistered or bare, or its code is stale: see tools/typescript/src/refusals.ts" ;;
esac

step "Every builtin is classed a primitive or a stand-in, each stand-in with its reason (#2725)"
# eval's builtins_audit.tsv against its builtins.tsv, with no Julia; generated.ts --check below reruns its
# writer against the reference Julia when an input changes.
bun tools/typescript/src/builtins_audit.ts --check || fail "a builtin has no class, or a stand-in no reason: see eval's README, \"Primitives and stand-ins\""

step "eval tests a builtin operation by its key, never its number (#1766)"
# `ops::is_KEY(o)` and `ops.is_KEY o`, never `o == 31` or `eqb o 31`, so that no proof step is named after an
# operation's number and rows can be added anywhere without renaming one.
bun tools/typescript/src/ops_keys.ts --check || fail "a builtin operation is tested by number: run bun tools/typescript/src/ops_keys.ts --write"

step "The lexer's and parser's specs check with AnTT alone (#610)"
tools/shell/spec_check.sh > $TMP/spec_check.$$ 2>&1 || { tail -20 $TMP/spec_check.$$; rm -f $TMP/spec_check.$$; fail "tools/shell/spec_check.sh fails: the spec tools' standalone project can't be built"; }
tail -1 $TMP/spec_check.$$
rm -f $TMP/spec_check.$$

step "The law fixtures: AnTT accepts each use and refuses each false claim, as its header says (#843)"
# Each crate's fixtures/accept and fixtures/reject, with the antt spec_check.sh runs (tools/typescript/src/law_fixtures.ts).
bun tools/typescript/src/law_fixtures.ts > $TMP/law_fixtures.$$ 2>&1 || { grep -v '^ok ' $TMP/law_fixtures.$$ | tail -30; rm -f $TMP/law_fixtures.$$; fail "a law fixture isn't judged as its header says: see tools/typescript/src/law_fixtures.ts"; }
grep -v '^ok ' $TMP/law_fixtures.$$
rm -f $TMP/law_fixtures.$$

step "Every path an ADR names exists (adr/README.md)"
bun tools/typescript/src/adr_refs.ts || fail "an ADR names machinery that moved: keep its reference current"
echo "all of them"

step "ADR 0001's fixed cases are written up, tabled and cited (#142)"
bun tools/typescript/src/adr_cases.ts --check || fail "tools/typescript/src/adr_cases.ts --check found a case out of step"

step "The conformance profiles, and each profile's own expectations (#1536)"
bun tools/typescript/src/profiles.ts check || fail "a conformance profile or an X@PROFILE expectation is out of step: tests/conformance/profiles/README.md"
bun tools/typescript/src/profiles.ts list

step "The small prelude's source pins and file boundaries agree with Julia (#2065, #4030)"
if tools/shell/julia_probe.sh --bindir > /dev/null 2>&1; then
  bun tools/typescript/src/prelude.ts --check || fail "a small prelude source pin or file boundary differs from the reference"
else
  echo "skipped: the reference Julia isn't installed"
fi

step "Each generated file matches its generator (#141)"
# A keyed (slow Julia) generator is never rerun here, only its key compared (#2774); a full run with
# PRESUBMIT_FRESH=1 reruns those too, under probe.sh's memory cap like every Julia generator.
rerun_keyed=()
[ $static = no ] && [ $smoke = no ] && [ "${PRESUBMIT_FRESH:-}" = 1 ] && rerun_keyed=(--rerun-keyed)
bun tools/typescript/src/generated.ts --check "${rerun_keyed[@]}" || fail "a generated file differs from what its generator writes, or a keyed generator's key is stale: do what the lines above say (tools/typescript/src/generated.ts)"

if [ $static = yes ]; then
  echo
  echo "The static checks passed. They are not a presubmit pass: run the full check before merging."
  exit 0
fi

if [ $smoke = yes ]; then
  step "What changed against $base"
  # The head's own changes, as lib/mutants.ts's changedPaths takes them (#2014): files that differ from
  # $base's tree and also changed since the merge base, so that neither layers $base has squash-merged
  # since nor files it gained since count as this head's.
  changed=$(comm -12 <(git diff --no-renames --name-only "$(git merge-base "$base" HEAD)" HEAD | sort) \
                     <(git diff --no-renames --name-only "$base" HEAD | sort))
  echo "$changed" | sed 's/^/  /'
  [ -n "$changed" ] || { echo "nothing"; exit 0; }

  step "The Bazel targets that depend on what changed build, and their tests pass"
  packages=$(python3 - "$changed" <<'PY'
import os, sys
seen = set()
for path in sys.argv[1].split():
    d = os.path.dirname(path)
    while d and not os.path.exists(os.path.join(d, "BUILD.bazel")):
        d = os.path.dirname(d)
    if d and not d.startswith(".claude"):
        seen.add(f"//{d}:all")
print(" + ".join(sorted(seen)))
PY
)
  if [ -n "$packages" ]; then
    targets=$(bazel query "rdeps(//..., $packages)" 2> /dev/null | grep -v '^@' || true)
    if [ -n "$targets" ]; then
      bazel build $targets
      tests=$(bazel query "tests(rdeps(//..., $packages))" 2> /dev/null | grep -v '^@' || true)
      [ -z "$tests" ] || bazel test $tests
    fi
  else
    echo "no Bazel package changed"
  fi

  # What every crate's comparison also rests on: the pin (the version and its flags), and what the
  # engine imports.
  imported='tools/reference_julia(_flags)?|tools/typescript/lib/(toolkit|output|crate_dirs)\.ts'
  if have_julia; then
    # The engine (difftest.ts, over lib/pipes.ts), the generators (lib/difftest_gens, over lib/jtree.ts;
    # all TypeScript's since #1995), and what the drivers or the oracles share, test every crate; an
    # oracle's own table, or a crate's generators, its crate.
    shared='tools/typescript/src/difftest\.ts|tools/typescript/lib/(pipes|pyrandom|jtree)\.ts|tools/typescript/lib/difftest_gens/(common|index)\.ts|tools/julia/difftest/(oracle|programs|specificity)\.jl'
    for crate in $(bun tools/typescript/src/difftest.ts --crates); do
      if echo "$changed" | grep -qE "^($(bun tools/typescript/src/crate_dirs.ts "$crate")/|tests/drivers/$crate/|tests/driver/|tools/julia/difftest/$crate\.jl\$|tools/typescript/lib/difftest_gens/$crate\.ts\$|($shared|$imported)\$)"; then
        step "A short comparison of $crate with Julia $reference_julia"
        bun tools/typescript/src/difftest.ts "$crate" --fuzz 500 --seed 1 || fail "$crate differs from Julia"
      fi
    done
  else
    step "Short comparisons with Julia $reference_julia"
    echo "warning: skipped, since tools/shell/julia_probe.sh finds no Julia $reference_julia" >&2
    uncompared=", with no comparison with Julia $reference_julia"
  fi

  echo
  echo "The smoke check passed for $(git rev-parse HEAD)${uncompared:-}. It is not a presubmit pass: run the full check on the top of the stack."
  exit 0
fi

# From here the steps run at the same time where they can (#3565), by tools/shell/overlap.sh: the mutant
# sample, in a copy of the head, beside the build and all that follows it; and once the build has passed,
# the steps that only read its outputs, beside each other. Each step is a function below, with its own
# log under build/presubmit_steps/; when all have ended, each is printed whole under its `== NAME`, in this
# order, then each failed one's tail, and the run fails with the first failed step's status, as when they
# ran in turn. Their results are those of a serial run: none writes what another reads. (The conformance
# regeneration rewrites an expectation only when it changed, which fails the run anyway, and by `mv`.)
# Only `bazel test` and syntax_treeform's check, which builds its driver, run one after the other: a
# second Bazel command in this checkout would wait for the first's server, holding a second slot of the
# gate (tools/bazel) all the while. With the mutant copy's builds, a run holds at most two slots.
rm -rf "$root/build/presubmit_steps"
overlap_init "$root/build/presubmit_steps"

# Reuse of passes on unchanged inputs (#2253): on, unless PRESUBMIT_FRESH=1 asks for a run that takes
# nothing on trust. Each step that reuses says so in what it prints.
reuse=(--reuse)
if [ "${PRESUBMIT_FRESH:-0}" = 1 ]; then reuse=(); fi

# A few mutants of each crate the head itself changes against origin/main (lib/mutants.ts's changedPaths:
# not a layer main has squash-merged since; PRESUBMIT_MUTANTS, default 4; 0 skips the step), seeded from
# the commit, built one at a time, and none started past PRESUBMIT_MUTANTS_BUDGET seconds (default 900);
# only a survivor that its tests/mutants/NAME.txt doesn't list fails, and not one that main has too, which
# is reported for the merge coordinator to file or record. A changed crate with no such file (a big one
# recorded a file at a time, or none yet, #1710) gets a kill rate: PRESUBMIT_MUTANTS_RATE mutants (default
# 2) of the whole crate, failing only on a survivor in a file whose current record doesn't list it. The
# rates go to build/mutants/rates.tsv, with the seconds the mutants took; `mutants.ts --rates` sums them.
# The crates take turns (#2502: B67 to B69 skipped lower, eval, syntax and cli, whose mutants take 35 to
# 115 s each): every crate's first mutant, bound only by PRESUBMIT_MUTANTS_BUDGET, then every crate's
# second, a kill-rate crate's only within PRESUBMIT_MUTANTS_RATE_BUDGET seconds of the sample (default
# 180). Before either budget starts, the crates to sample are built and tested as they are, warm, with
# Bazel's output shown (#2366: cold and charged to the budget, B60's baseline builds spent all of it).
# A changed crate the budget leaves with no mutant built prints `warning: mutant sample: …`, which
# `merge_queue.ts presubmit wait` repeats under a PASS.
# It runs from the start of the Bazel stages, so that a survivor is found as early as before (#2014), but
# in a copy of the head (#3565): each mutant is written into a file of the copy and put back after, so the
# steps beside it never read a mutated file. The copy is a sibling worktree (PRESUBMIT_MUTANTS_WORKTREE,
# default ../NAME-mutants, so that `../rattle` resolves from it), kept from run to run, as
# presubmit_snapshot.sh keeps its own, so that its Bazel output base stays warm: a cold one spent about
# 377 s building eval and lower alone (2026-12-29). Each run moves it to the head by a detached checkout;
# PRESUBMIT_MUTANTS_DROP=1 drops it after the sample, by tools/shell/drop_worktree.sh (which expunges its
# base first). Its build/mutants is a link to this checkout's, so the rates land here.
mutant_copy=${PRESUBMIT_MUTANTS_WORKTREE:-$(dirname "$root")/$(basename "$root")-mutants}
mutant_sample() {
  local head
  head=$(git rev-parse HEAD)
  if [ -e "$mutant_copy/.git" ]; then
    git -C "$mutant_copy" checkout -q --detach --force "$head"
    git -C "$mutant_copy" clean -fdq
  fi
  tools/shell/worktree.sh "$mutant_copy" "$head" > /dev/null
  mkdir -p "$root/build/mutants" "$mutant_copy/build"
  if [ ! -L "$mutant_copy/build/mutants" ]; then
    rm -rf "$mutant_copy/build/mutants"
    ln -s "$root/build/mutants" "$mutant_copy/build/mutants"
  fi
  echo "in a copy of the head, $mutant_copy, at $(git -C "$mutant_copy" rev-parse --short HEAD)"
  (
    cd "$mutant_copy"
    bun tools/typescript/src/mutants.ts --changed origin/main --count "${PRESUBMIT_MUTANTS:-4}" --budget "${PRESUBMIT_MUTANTS_BUDGET:-900}" \
      --rate-count "${PRESUBMIT_MUTANTS_RATE:-2}" --rate-budget "${PRESUBMIT_MUTANTS_RATE_BUDGET:-180}" ||
      fail "a mutant of a changed crate survived, and tests/mutants/ doesn't list it, or the crate doesn't build or pass its tests as it is: see above"
    [ -z "$(git status --porcelain)" ] ||
      fail "the mutants left the copy changed ($mutant_copy): the next run's checkout puts it back"
  )
  if [ "${PRESUBMIT_MUTANTS_DROP:-0}" = 1 ]; then
    tools/shell/drop_worktree.sh "$mutant_copy" --force
  fi
}

check_tests() { bazel test //...; }

# A file's top level is one node, and the interpreter recurses along its arguments: 300,000 statements
# need verne's own deep stack.
check_long() {
  local long
  long=$(mktemp --suffix=.jl)
  python3 -c 'import sys; open(sys.argv[1], "w").write("x = 1\n" * 300000 + "println(x + 1)\n")' "$long"
  [ "$(bazel-bin/$(bun tools/typescript/src/crate_dirs.ts cli)/verne/verne "$long")" = "2" ] || fail "verne doesn't run 300,000 statements"
  rm -f "$long"
}

check_binary() {
  bun tools/typescript/src/binary_check.ts || fail "verne's binary differs from Julia on a conformance program"
}

check_bigint_parse() {
  bun tools/typescript/src/bigint_parse_check.ts --plain julia \
    --driver bazel-bin/tests/drivers/bigint/bigint_driver \
    --verne "bazel-bin/$(bun tools/typescript/src/crate_dirs.ts cli)/verne/verne" \
    || fail "BigInt parsing differs from the fixed corpus (tests/difftest/bigint/README.md)"
}

# The ratchet: each program of tests/conformance/julia_tests/passing.txt, extracted from the pinned
# Julia tree (exported once a worktree from @julia_src, which Bazel fetches, or from JULIA_SRC's clone when
# set, #2970), must still be extracted the same
# and agree with Julia, as `verne --recursion FILE` and `verne --machine FILE`; each known difference must still
# differ. Julia runs only the programs the reuse store hasn't seen. `--all` replays every other program
# too (#3223): one that now differs and isn't a known difference fails, as a refusal a change lifted into a
# wrong answer (B98's test/core.jl:8703 and test/show.jl:3603). About three minutes, against `check`'s 40 s.
check_julia_tests() {
  bun tools/typescript/src/julia_tests.ts check --all || fail "a program of Julia's own tests left the expected-pass set, or a refused one now differs (julia_tests.ts check --all)"
  # The coverage map of this tree (#3236), from that report: presubmit_snapshot.sh keeps it on a pass, and
  # the merge queue commits it onto the batch (`merge_queue.ts coverage`), so main's map is main's own.
  # With it, how far `using PKG` gets through each stdlib package (#3236 layer 3, #3210), as the map's
  # `stdlib_reach`: the binary and the pinned stdlib are built by now, and each run is under probe.sh's cap.
  rm -f build/julia_tests/coverage.json build/julia_tests/stdlib_reach.json
  bun tools/typescript/src/stdlib_reach.ts --no-build --json > build/julia_tests/stdlib_reach.json \
    || fail "stdlib_reach.ts couldn't measure the stdlib packages"
  bun tools/typescript/src/julia_tests.ts coverage --report build/julia_tests/check.tsv --reach build/julia_tests/stdlib_reach.json \
    --json build/julia_tests/coverage.json > /dev/null \
    || fail "julia_tests.ts coverage couldn't read check --all's report or stdlib_reach's rows"
}

check_difftest() {
  if [ $build = yes ] && have_julia; then
    # Side by side, but few at a time, since the machine is shared (#1264): PRESUBMIT_DIFFTESTS at once
    # (default 2), and never more than the Bazel gate's live slot count, which `bazel_slots.sh govern`
    # lowers when memory or the load is high; it is read again before each crate starts. Each comparison
    # (its harness, Julia and driver) runs under probe.sh's memory cap, PRESUBMIT_DIFFTEST_MEM (default
    # 1G; the largest, lower's, peaked at about 400 MB on 2026-12-24), where systemd-run is there. The
    # drivers are built already, by `bazel build //...`, so each runs with --no-build and none waits for a
    # Bazel slot.
    # A crate whose cases, driver, oracle and engine are those of a recorded pass reports that pass and
    # runs nothing (--reuse, #2253; lib/reuse.ts): the cases are still generated, being part of the key.
    # PRESUBMIT_FRESH=1 runs every crate.
    local crates want capped logs differ crate
    crates=$(bun tools/typescript/src/difftest.ts --crates)
    want=${PRESUBMIT_DIFFTESTS:-2}
    limit() {
      local slots
      slots=$(tools/shell/bazel_slots.sh show | sed -n 's/^slots \([0-9]*\),.*/\1/p')
      local n=$want
      if [ -n "$slots" ] && [ "$slots" -lt "$n" ]; then n=$slots; fi
      if [ "$n" -lt 1 ]; then n=1; fi
      echo "$n"
    }
    capped=(tools/shell/probe.sh --mem "${PRESUBMIT_DIFFTEST_MEM:-1G}")
    command -v systemd-run > /dev/null || capped=()
    logs=$(mktemp -d)
    for crate in $crates; do
      while [ "$(jobs -rp | wc -l)" -ge "$(limit)" ]; do wait -n || true; done
      # The subshell has the script's `set -e`, so the status is kept by `||`, not read after.
      ( "${capped[@]}" bun tools/typescript/src/difftest.ts "$crate" --no-build --fuzz 5000 --seed 1 "${reuse[@]}" > "$logs/$crate.log" 2>&1 \
          && echo 0 > "$logs/$crate.code" || echo $? > "$logs/$crate.code" ) &
    done
    wait
    differ=
    for crate in $crates; do
      cat "$logs/$crate.log"
      [ "$(cat "$logs/$crate.code" 2> /dev/null)" = 0 ] || differ="$differ $crate"
    done
    rm -rf "$logs"
    [ -z "$differ" ] || fail "these differ from Julia, or didn't run:$differ"
  else
    echo "warning: skipped, since tools/shell/julia_probe.sh finds no Julia $reference_julia or Bazel was skipped" >&2
  fi
}

check_unicode() {
  if [ $build = yes ] && [ "$(julia --startup-file=no -e 'print(VERSION)' 2> /dev/null || true)" = "$reference_julia" ]; then
    # A few seconds: the driver is built already, by `bazel build //...`.
    tools/shell/unicode_check.sh --no-build || fail "unicode differs from Julia on a code point"
  else
    echo "warning: skipped, since julia $reference_julia isn't on the path or Bazel was skipped" >&2
  fi
}

check_structure() {
  if have_julia; then
    bun tools/typescript/src/compare.ts structure-check || fail "the structure relation reads a line as a value that Julia's parser reads otherwise"
  else
    echo "warning: skipped, since tools/shell/julia_probe.sh finds no Julia $reference_julia" >&2
  fi
}

check_jtree() {
  if have_julia; then
    bun tools/typescript/src/jtree_check.ts --count 5000 --seed 1 || fail "jtree's printer writes source Julia reads as another tree"
  else
    echo "warning: skipped, since tools/shell/julia_probe.sh finds no Julia $reference_julia" >&2
  fi
}

check_treeform() {
  if [ $build = yes ] && have_julia; then
    bun tools/typescript/src/jtree_check.ts --rattle --count 2000 --seed 1 || fail "syntax_treeform's printer differs from jtree's, or writes source read as another tree"
  else
    echo "warning: skipped, since tools/shell/julia_probe.sh finds no Julia $reference_julia or Bazel was skipped" >&2
  fi
}

check_conformance() {
  if have_julia; then
    # Julia's run of a program whose bytes it has run before, under the same Julia, is replayed
    # (regenerate.sh's `jl`, #2253), unless PRESUBMIT_FRESH=1; each expectation is compared either way.
    # The runs are shared by all checkouts (conformance_reuse.ts, #3404).
    if [ ${#reuse[@]} -gt 0 ]; then
      bun tools/typescript/src/conformance_reuse.ts
    else
      CONFORMANCE_REUSE=0 tests/conformance/regenerate.sh
    fi
    [ -z "$(git status --porcelain tests/conformance)" ] ||
      fail "regenerating changed the expected output: $(git status --porcelain tests/conformance | head -5)"
    echo "unchanged"
  else
    echo "warning: skipped, since tools/shell/julia_probe.sh finds no Julia $reference_julia" >&2
  fi
}

if [ $build = yes ]; then
  if [ "${PRESUBMIT_MUTANTS:-4}" -gt 0 ] && git rev-parse --verify -q origin/main > /dev/null; then
    overlap_step "A sample of the changed crates' mutants: no new survivor (#117)" mutant_sample
    overlap_start
  else
    step "A sample of the changed crates' mutants: no new survivor (#117)"
    echo "warning: skipped, since PRESUBMIT_MUTANTS is 0, or there is no origin/main" >&2
  fi

  step "Everything builds, and every proof checks"
  bazel build //... || { code=$?; overlap_stop "the build failed"; exit $code; }
fi

# The reference Julia found once, here, so that each step's shell has it first on PATH.
have_julia || true
[ $build = no ] || overlap_step "The tests pass" check_tests
overlap_step "verne runs a long file (#310)" check_long
overlap_step "The binary writes what Julia does, on the conformance programs (#313)" check_binary
[ $build = no ] || overlap_step "BigInt parsing agrees with the fixed corpus (#4052)" check_bigint_parse
overlap_step "Julia's own tests in the expected-pass set still agree, by both evaluators (#2551)" check_julia_tests
overlap_step "The differential tests agree with Julia $reference_julia" check_difftest
overlap_step "unicode agrees with Julia $reference_julia on every code point (#1452)" check_unicode
overlap_step "The structure relation's reader: each value line it reads, Julia's parser reads as the same tree (#1537)" check_structure
overlap_step "jtree's printer: what it prints, JuliaSyntax reads back as the tree printed (#748)" check_jtree
if [ $build = yes ]; then
  overlap_step "syntax_treeform's printer: it prints as jtree does, and Julia and Verne read back the tree printed (#755)" check_treeform "The tests pass"
else
  overlap_step "syntax_treeform's printer: it prints as jtree does, and Julia and Verne read back the tree printed (#755)" check_treeform
fi
overlap_step "The conformance expectations are what Julia $reference_julia gives" check_conformance
overlap_start
code=0
overlap_wait || code=$?
[ "$code" = 0 ] || exit "$code"

echo
if [ $build = no ]; then
  echo "The steps that ran passed, but Bazel was skipped: this is NOT a pass."
  exit 2
fi
mkdir -p build
git rev-parse HEAD > "$stamp"
echo "Presubmit passed for $(cat "$stamp")."
