#!/usr/bin/env bash
# Run at the repository root. Keep the build and the TSV files in scratch.
set -euo pipefail
export LC_ALL=C GIT_NO_LAZY_FETCH=1
here=$(cd "$(dirname "$0")" && pwd)
common=$(git rev-parse --path-format=absolute --git-common-dir)
rattle=$(realpath "${RATTLE:-$common/../../rattle}")/rattle
rev=efe4369133bd410932b49cc7b4b24c499598dc52
if [[ $# == 1 ]]; then
    stage=$1
    mkdir "$stage"
else
    stage=$(mktemp -d "${EVAL_WORK:-${TMPDIR:-/tmp}}/census.XXXXXXXX")
fi
echo "Working in $stage" >&2
packages=(rattle/{facts,show} math/{nat,bigint,bigfloat} util/{numtext,utf8,normalize,unicode}
          verne/{semantics,lexer,syntax,ast,base,types,dispatch,ir,xir,eval,platform,lower})
git archive "$rev" tests/conformance/run "${packages[@]/#/crates/}" | tar -x -C "$stage"
cd "$stage"
# Reuse the exact private helpers by widening their visibility in this copy.
sed -i -E 's/^fn (opened|marker_of|here)\(/pub fn \1(/; s/^enum Marker /pub enum Marker /' crates/verne/lower/src/run.rt
sed -i -E 's/^fn (va_ok|last_va|where_parts|distinct|part_names)\(/pub fn \1(/' crates/verne/lower/src/linearize.rt
std=core,os,access,heap,global,alloc,std
inputs=()
deps=''
for c in ${std//,/ }; do
    inputs+=("$c=$rattle/library/$c/src/lib.rt$deps")
    deps+=",$c"
done
for package in "${packages[@]}"; do
    name=${package#*/}
    inputs+=("$name=crates/$package/src/lib.rt$deps")
    deps+=",$name"
done
"$rattle/build/rattle" build --unproved --threads 1 --crate-name census --output "$stage/census" \
    --library-crates "$std" "${inputs[@]}" "census=$here/main.rt$deps" -O3
ulimit -S -s 1048576
measure() {
    local prefix=$1
    shift
    local count=${prefix}count.tsv details=${prefix}details.tsv
    ./census "$@" tests/conformance/run/*.jl >"$count" 2>"$details"
    ./census "$@" --recursion tests/conformance/run/*.jl >"${prefix}recursion.tsv" 2>"${prefix}recursion-details.tsv"
    cmp "$count" "${prefix}recursion.tsv"
    cmp "$details" "${prefix}recursion-details.tsv"
    # A coarse check on execution of accepted prefixes. No comparisons
    # of values, intermediate state, or exception messages.
    awk -F '\t' '
        BEGIN { while ((getline row < "tests/conformance/run/known_differences.txt") > 0) { split(row, words, " "); known[words[1]] = 1 } }
        NF != 5 || $2 !~ /^(parse|finish|throw|lowering|reject)$/ { print "Invalid row", $0; bad = 1 }
        $2 == "finish" || $2 == "throw" || $2 == "lowering" {
            file = $1
            sub(/\.jl$/, ".out", file)
            if ((getline line < file) != 1) { print "Missing fixture", file; bad = 1 }
            else if (($2 == "finish") != (line == "ok")) {
                if ($1 in known) { print "Known difference", $0; close(file); next }
                print "Unexpected exit", $0
                bad = 1
            }
            close(file)
        }
        END { if (NR != 577 || bad) exit 1 }
    ' "$count"
    echo "$count"
    cut -f2 "$count" | sort | uniq -c
    awk -F '\t' '$2 == "reject" {print $4, $5}' "$count" | sort | uniq -c | sort -nr
}
measure ''
measure expanded- --expanded
