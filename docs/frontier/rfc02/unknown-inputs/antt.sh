#!/bin/bash
# ./antt.sh check src     runs AnTT here and says how long it took and how much memory. It writes the project file first; the other scripts need it.
set -euo pipefail
cd "$(dirname "$0")"
rattle=${RATTLE:-$(cd "$(git rev-parse --path-format=absolute --git-common-dir)/.." && pwd)/../rattle}
lib=$(cd "$rattle/antt/lib" && pwd); logic=$(cd "$rattle/rattle/logic/semantics" && pwd); definition=$(cd ../definition && pwd)
project() {
  printf '{"name": "%s", "mounts": {%s"std": "%s", "native": "%s/native", "text": "%s/native-text", "RattleIeee": "%s/ieee", "RattleIntegers": "%s/integers"}, "native-extensions": ["nat", "char", "string"]}\n' \
    "$1" "$2" "$lib" "$lib" "$lib" "$logic" "$logic"
}
# A fresh archive lacks the definition's ignored project file. Mount the
# same sources in scratch space without writing in the definition.
if [[ ! -f "$definition/antt-project.json" ]]; then
  scratch=$(mktemp -d "${EVAL_WORK:?set EVAL_WORK to a scratch directory}/definition-XXXXXX")
  ln -s "$definition/src" "$scratch/src"
  project julia '' > "$scratch/antt-project.json"
  definition=$scratch
fi
sep=$(cd "$logic/../sep" && pwd)
project unknown "\"julia\": \"$definition\", \"reals\": \"$lib/reals\", \"RattleFloats\": \"$(dirname "$sep")/floats\", \"RattleSep\": \"$sep\", " > antt-project.json
exec /usr/bin/time -f '%e s, %M KB' nice -n 19 "${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}" "$@"
