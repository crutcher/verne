#!/usr/bin/env bash
# Produce two local AnTT projects. The published modules stay unchanged.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
dir=$1
rattle=${RATTLE:-/opt/rattle}
project() {
  printf '{"name":"%s","mounts":{%s"std":"%s","native":"%s/native","text":"%s/native-text","RattleIeee":"%s/ieee","RattleIntegers":"%s/integers"},"native-extensions":["nat","char","string"]}\n' \
    "$1" "$3" "$rattle/antt/lib" "$rattle/antt/lib" "$rattle/antt/lib" "$rattle/rattle/logic/semantics" "$rattle/rattle/logic/semantics" > "$2/antt-project.json"
}
project julia "$dir/definition" ''
project openbase "$dir/project" "\"julia\":\"$dir/definition\","
