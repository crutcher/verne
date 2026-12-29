#!/usr/bin/env bash
# The drift run (#1542; RFC 08 §3; ADR 0008, decision 5): what changes when the reference Julia
# changes. It runs the whole conformance corpus and the difftests' regressions under each Julia given,
# with the reference profile's command line, and lists every expectation that Julia writes otherwise.
# It rewrites nothing: the list is for triage into docs/julia-versions.md (the ledger), and the bump
# playbook (docs/julia-bump.md) says what follows.
#
#     tools/shell/drift.sh                       the reference, the newest 1.14 (`+1.14`) and the nightly
#     tools/shell/drift.sh +nightly              one Julia: a juliaup channel (`+CHANNEL`), a path to a
#     tools/shell/drift.sh ~/julia/bin/julia       `julia` binary, or `reference`
#     tools/shell/drift.sh --no-difftest +nightly    the corpus and the checks only
#     tools/shell/drift.sh --out DIR ...         keep each Julia's output under DIR/VERSION (default: a
#                                                folder under $TMPDIR, named on the last line)
#
# For each Julia, in order:
#   1. the reduction proviso (tools/julia/reduction_proviso.jl): every float expectation rests on it.
#      If it fails, the corpus is not run for that Julia, since its list would mean nothing;
#   2. the build-id table's module set: the modules of the system image that declare a type
#      (tools/julia/type_modules.jl), against those of `types`' src/build_ids.rt. The ids
#      themselves differ in every build; a module added or gone means the table must be regenerated;
#   3. the fusion maps (#1541): listed as not yet, until they exist;
#   4. the corpus: tests/conformance/regenerate.sh, run on a copy of tests/conformance with
#      VERNE_REFERENCE_JULIA and JULIA set (tools/shell/julia_probe.sh), so every expectation is made
#      exactly as the reference's is: one normaliser, not two. In the copy `set -e` is dropped, so a
#      tool that fails leaves its expectation empty and the run goes on. Each file the copy changes,
#      adds or removes is a line: `M`, `A` or `D`, and its path under tests/conformance;
#   5. the harness: what the run wrote to stderr. The lex/ and parse/ tools read JuliaSyntax's
#      internals (tests/conformance/tools/), so an error there is the harness's, not Julia's: an
#      expectation it left empty is marked `(harness)`;
#   6. the difftests: each crate's regressions (tests/difftest/CRATE/regressions.txt) through its driver
#      and through this Julia (tools/typescript/src/difftest.ts CRATE --fuzz 0). The drivers are built once.
#
# Under the reference every list is empty. The exit status is 0 if nothing differs under any Julia, 1 if
# something does, and 2 for a bad argument or a Julia that doesn't run. Each Julia takes about 5 minutes
# (2026-12-25), most of it the corpus's 600-odd starts of Julia, one at a time.
set -euo pipefail
. "$(dirname "$0")/caller_root.sh"
root=$(caller_root tools/shell/drift.sh)
cd "$root"

out_root=
difftest=1
targets=()
while [ $# -gt 0 ]; do
  case "$1" in
    --out) out_root=$2; shift 2 ;;
    --no-difftest) difftest=; shift ;;
    -h|--help) sed -n '2,/^set -euo/p' "$0" | sed '$d; s/^# \{0,1\}//'; exit 0 ;;
    -*) echo "drift.sh: unknown option $1" >&2; exit 2 ;;
    *) targets+=("$1"); shift ;;
  esac
done
[ ${#targets[@]} -gt 0 ] || targets=(reference +1.14 +nightly)
[ -n "$out_root" ] || out_root=$(mktemp -d "${TMPDIR:-/tmp}/verne-drift.XXXXXX")
mkdir -p "$out_root"
out_root=$(cd "$out_root" && pwd)
read -r -a flags < tools/reference_julia_flags
launcher="${JULIAUP_HOME:-$HOME/.juliaup}/bin/julia"
[ -x "$launcher" ] || launcher=julia

# `binary TARGET`: the absolute path of TARGET's `julia`.
binary() {
  local dir
  case "$1" in
    reference) dir=$(tools/shell/julia_probe.sh --bindir) || return 1 ;;
    +*) dir=$("$launcher" "$1" --startup-file=no -e 'print(Sys.BINDIR)' 2> /dev/null) || return 1 ;;
    *) dir=$("$1" --startup-file=no -e 'print(Sys.BINDIR)' 2> /dev/null) || return 1 ;;
  esac
  [ -x "$dir/julia" ] && echo "$dir/julia"
}

# The module set of the build-id table, a name a line, sorted.
table_modules() {
  python3 - "$(bun tools/typescript/src/crate_dirs.ts types)/src/build_ids.rt" <<'EOF'
import re, sys
text = open(sys.argv[1]).read()
def array(name):
    return [int(w) for w in re.search(rf"pub const {name}: \[[^\]]+\] = \[([^\]]*)\]", text).group(1).split(",")]
names, starts, lens = array("MODULE_NAMES"), array("MODULE_STARTS"), array("MODULE_LENS")
for s, n in sorted(zip(starts, lens)):
    print(bytes(names[s:s + n]).decode())
EOF
}

crates=$(bun tools/typescript/src/difftest.ts --crates | tr '\n' ' ')

# `one TARGET BIN ID OUT`: the run for one Julia, its summary on stdout; OUT/differs holds 0 or 1.
one() {
  local target=$1 bin=$2 id=$3 out=$4 version=${3%% *} differs=0 copy n how file mark crate
  echo "== $target: Julia $id ($bin), corpus at $(git rev-parse --short HEAD)"

  # 1. The reduction proviso.
  if "$bin" "${flags[@]}" tools/julia/reduction_proviso.jl > "$out/proviso.txt" 2>&1; then
    echo "proviso: holds"
  else
    echo "proviso: FAILS; the corpus is not run (its expectations rest on it):"
    sed 's/^/  /' "$out/proviso.txt"
    echo 1 > "$out/differs"
    return
  fi

  # 2. The build-id table's module set.
  table_modules | LC_ALL=C sort > "$out/modules.table"
  "$bin" --startup-file=no -e 'include("tools/julia/type_modules.jl"); foreach(println, modname.(type_modules()))' \
    2> "$out/modules.err" | LC_ALL=C sort > "$out/modules.julia" || echo "  (type_modules.jl failed: $(tail -1 "$out/modules.err"))"
  if cmp -s "$out/modules.table" "$out/modules.julia"; then
    echo "build-id table: the same $(wc -l < "$out/modules.table") modules"
  else
    differs=1
    echo "build-id table: the module set differs (regenerate the table at the bump):"
    diff "$out/modules.table" "$out/modules.julia" | sed -n 's/^</  gone:/p; s/^>/  new: /p'
  fi

  # 3. The fusion maps.
  echo "fusion maps: not yet (#1541)"

  # 4 and 5. The corpus, on a copy, and what its run wrote to stderr.
  copy=$out/tree
  mkdir -p "$copy/tests"
  cp MODULE.bazel "$copy/"
  cp -r tests/conformance "$copy/tests/conformance"
  tar -C "$root" --exclude=tools/typescript/node_modules -cf - tools | tar -C "$copy" -xf -
  ln -s "$root/tools/typescript/node_modules" "$copy/tools/typescript/node_modules"
  sed -i 's/^set -euo pipefail$/set -uo pipefail/' "$copy/tests/conformance/regenerate.sh"
  JULIA=$bin VERNE_REFERENCE_JULIA=$version tools/shell/probe.sh --mem 2G \
    bash "$copy/tests/conformance/regenerate.sh" > "$out/regenerate.out" 2> "$out/regenerate.err" || true
  cp tests/conformance/regenerate.sh "$copy/tests/conformance/regenerate.sh"
  (cd "$copy/tests" && diff -ru "$root/tests/conformance" conformance > "$out/changes.diff") || true
  { (cd "$copy/tests" && diff -rq "$root/tests/conformance" conformance) || true; } | sed -E \
    -e "s#^Files $root/tests/conformance/(.*) and conformance/.* differ\$#M\t\1#" \
    -e "s#^Only in $root/tests/conformance(/(.*))?: (.*)\$#D\t\2/\3#" \
    -e "s#^Only in conformance(/(.*))?: (.*)\$#A\t\2/\3#" -e 's#\t/#\t#' | sort -k2 > "$out/changed.txt"
  n=$(wc -l < "$out/changed.txt")
  echo "corpus: $n expectations differ"
  [ "$n" -eq 0 ] || differs=1
  while IFS=$'\t' read -r how file; do
    mark=
    case "$file" in lex/* | parse/*) [ -s "$copy/tests/conformance/$file" ] || mark=" (harness)" ;; esac
    echo "  ${how:0:1} $file$mark"
  done < "$out/changed.txt"
  if grep -q . "$out/regenerate.err"; then
    echo "harness and notes (regenerate.sh's stderr, first 20 lines; all in $out/regenerate.err):"
    head -20 "$out/regenerate.err" | sed 's/^/  /'
  fi

  # 6. The difftests' regressions.
  if [ -n "$difftest" ]; then
    for crate in $crates; do
      if JULIA=$bin bun tools/typescript/src/difftest.ts "$crate" --fuzz 0 --no-build > "$out/difftest.$crate.txt" 2>&1; then
        echo "difftest $crate: $(grep -m1 "^$crate: " "$out/difftest.$crate.txt" | sed "s/^$crate: //")"
      else
        differs=1
        echo "difftest $crate: differs:"
        head -12 "$out/difftest.$crate.txt" | sed 's/^/  /'
      fi
    done
  fi
  echo $differs > "$out/differs"
}

# The difftests' drivers, built once for every Julia.
if [ -n "$difftest" ]; then
  drivers=$(bun -e 'import { crates } from "./tools/typescript/src/difftest.ts"; console.log(Object.values(crates()).map((c) => c.driver).join(" "))')
  # shellcheck disable=SC2086
  bazel build $drivers > "$out_root/drivers.log" 2>&1 || { echo "drift.sh: building the difftest drivers failed: $out_root/drivers.log" >&2; exit 2; }
fi

status=0
seen=" "
for target in "${targets[@]}"; do
  bin=$(binary "$target") || { echo "drift.sh: $target doesn't run as Julia" >&2; exit 2; }
  id=$("$bin" --startup-file=no -e 'print(VERSION, " ", Base.GIT_VERSION_INFO.commit_short)')
  if [[ "$seen" == *" $id "* ]]; then
    echo "== $target: Julia $id, run above"
    continue
  fi
  seen="$seen$id "
  out=$out_root/${id%% *}
  rm -rf "$out"
  mkdir -p "$out"
  one "$target" "$bin" "$id" "$out" 2>&1 | tee "$out/summary.txt"
  [ "$(cat "$out/differs" 2> /dev/null || echo 1)" = 0 ] || status=1
done
echo "drift: each Julia's output is under $out_root"
exit $status
