# Sourced by run.sh and arrays/run.sh, with `keep` set to yes or no: check the tools, go to this folder, make a new folder `dir`
# under $WORK, or where mktemp puts it, and in it a copy of the definition and the AnTT project `openbase`, with src/ still empty.
: "${RATTLE:?Set RATTLE to the checkout of Rattle}"
: "${ANTT:?Set ANTT to the proof checker, antt}"
: "${JULIA:?Set JULIA to the julia of 1.14.0-rc1}"
RATTLE=$(cd "$RATTLE" && pwd)
cd "$(dirname "${BASH_SOURCE[0]}")"
julia=("$JULIA" -O1 --startup-file=no --threads=1,0 -C x86-64)
[[ $("${julia[@]}" -e 'print(VERSION)') == 1.14.0-rc1 ]] || { echo "JULIA has to be 1.14.0-rc1" >&2; exit 2; }
if [[ -n ${WORK:-} ]]; then mkdir -p "$WORK"; dir=$(mktemp -d "$(realpath "$WORK")/unknown-base.XXXXXXXX"); else dir=$(mktemp -d); fi
if [[ $keep == yes ]]; then echo "Kept in $dir"; else trap 'rm -rf -- "$dir"' EXIT; fi

project() {
  printf '{"name":"%s","mounts":{%s"std":"%s","native":"%s/native","text":"%s/native-text","RattleIeee":"%s/ieee","RattleIntegers":"%s/integers"},"native-extensions":["nat","char","string"]}\n' \
    "$1" "$3" "$RATTLE/antt/lib" "$RATTLE/antt/lib" "$RATTLE/antt/lib" "$RATTLE/rattle/logic/semantics" "$RATTLE/rattle/logic/semantics" > "$2/antt-project.json"
}
export DEFINITION=$dir/definition
cp -R ../definition "$DEFINITION"
mkdir -p "$dir/openbase/src"
project julia "$DEFINITION" ''
project openbase "$dir/openbase" "\"julia\":\"$DEFINITION\","
