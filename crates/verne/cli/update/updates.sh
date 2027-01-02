#!/bin/bash
# updates.sh UPDATE [OUT]: asks UPDATE about each update of updates/cases.txt and compares its answers with updates/NAME.txt. Numbers of
# turns are left out: they change with every change of how Verne lowers a call. With OUT, a folder, the answers are written there instead:
#     crates/verne/cli/update/updates.sh bazel-bin/crates/verne/cli/update/update_unproved crates/verne/cli/update/updates
set -euo pipefail
update=$1
out=${2:-}
here=crates/verne/cli/update/updates
bad=0
n=0
while read -r name programs; do
  case $name in '' | '#'*) continue ;; esac
  paths=()
  for p in $programs; do
    case $p in
      .*) paths+=("$here/${p#.}.jl") ;;
      *) paths+=("tests/conformance/run/$p.jl") ;;
    esac
  done
  got=$("$update" "$here/$name.old.jl" "$here/$name.new.jl" "${paths[@]}" |
    sed -E 's/turn [0-9]+(,[0-9]{3})*/turn N/g; s/^(  seen  .*run, )[0-9]+(,[0-9]{3})* /\1N /')
  if [ -n "$out" ]; then
    printf '%s\n' "$got" > "$out/$name.txt"
  elif ! diff "$here/$name.txt" <(printf '%s\n' "$got"); then
    echo "$name: another answer (< expected, > got)"
    bad=$((bad + 1))
  fi
  n=$((n + 1))
done < "$here/cases.txt"
echo "$n updates, $bad with another answer"
[ "$bad" -eq 0 ]
