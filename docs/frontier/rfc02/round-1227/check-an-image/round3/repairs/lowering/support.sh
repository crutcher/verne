# Source from a script in this directory. Run only trusted programs.
set -euo pipefail
cd "$(dirname "$0")/../../../../../../../.."
source docs/frontier/rfc02/round-1227/check-an-image/env.sh
here=$own/round3/repairs/lowering
scratch=$(mktemp -d "$work/lowering.XXXXXX")
echo "Inspect results in $scratch"
tree=docs/frontier/rfc02
mkdir -p "$scratch/$tree"/{yardstick,definition/tools}
cp "$def/../yardstick/"{lower,wrapped}.jl "$scratch/$tree/yardstick"
copy=$scratch/$tree/definition
cp "$def"/tools/{setup.jl,export.jl,known.txt,toy.jl,paths.jl} "$copy/tools"
cp "$def/table.tsv" "$copy/"
ln -s "$def/src" "$def/prelude" "$copy/"

apply_fix() {
    (cd "$scratch" && git apply "$here/$1.patch")
}

# The production template and the production setup-aware deserializer.
# Julia replays the wrapper independently of the toy and the evaluator.
replay() {
    local stage=$1 file=$2 docs=false
    local -a flags=()
    local body='t001()'
    if [[ ${3:-} == docs ]]; then flags=(--docs); docs=true; fi
    if [[ ${3:-} == missing_s ]]; then
        body='try t001(); error("expected absent s") catch e; e isa UndefVarError && e.var === :s || rethrow(); end'
    fi
    local stem=$scratch/$stage
    julia_rc "$scratch/$tree/yardstick/lower.jl" "${flags[@]}" "$file" "$stem.jls" >"$stem.live" 2>"$stem.log"
    ! grep -q '^CANT ' "$stem.log" || { head -c 500 "$stem.log"; exit 1; }
    sed "s|@PATH@|\"$stem.jls\"|g; s|@DOCS@|$docs|g" "$scratch/$tree/yardstick/wrapped.jl" >"$stem.jl"
    julia_rc -e "include(ARGS[1]); include(ARGS[2]); $body" "$copy/tools/export.jl" "$stem.jl" >"$stem.out" 2>"$stem.err" || {
        head -c 500 "$stem.err"; exit 1
    }
}
