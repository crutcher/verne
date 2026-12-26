#!/usr/bin/env bash
# Check a generated standalone program with the installed Rattle toolchain.
# The caller gives a fresh output directory with the proof library in unknown/.
set -eo pipefail
here=$(cd "$(dirname "$0")" && pwd)
frontier=$(cd "$here/../.." && pwd)
# The other scripts use RATTLE for a checkout. common.sh uses it for the binary.
RATTLE_SOURCE=${RATTLE_SOURCE:-${RATTLE:+$RATTLE/rattle}}
RATTLE=${RATTLE_BIN:-}
. "$frontier/lanes/running/common.sh"
cd "$1"
export TMPDIR="$PWD"
logic RattleLinuxHost=logic/linux/host
base=$RATTLE_OUT/bazel
step() { nice -n 19 "$RATTLE" "$@" --threads 1 --crate-name instant; }
if [[ ! -d checked ]]; then
  cp -RL "$base/checked_linux_logic" checked
  chmod -R u+w checked
fi
cp "$base/linux_logic.hashes" hashes
chmod u+w hashes
LOGIC[1]=$PWD/hashes
LOGIC[3]=$PWD/checked
add() {
  LOGIC+=(--logic "$1=$2")
  (cd "$2" && bash "$RATTLE_SOURCE/bazel/hash_library.sh" "$1" . *.antt) >> hashes
}
add julia "$frontier/definition/src"
add unknown "$PWD/unknown"
step logic --output checked "${LOGIC[@]:0:2}" "${LOGIC[@]:4}"
files --spec specs
files --antt proofs
step theorem --library-crates "$(IFS=,; echo "${BELOW[*]}")" --output instant.theorem "${LOGIC[@]}" "${CRATE[@]}" src/main.rt
libs=()
for l in "${BELOW[@]}"; do libs+=("$RATTLE_OUT/library/$l/$l.theorem"); done
step verdict --sliced --output instant "${LOGIC[@]}" "${libs[@]}" instant.theorem
