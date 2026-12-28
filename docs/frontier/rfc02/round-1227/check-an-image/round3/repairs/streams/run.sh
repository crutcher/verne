#!/bin/bash
# Compare every reported stream with a fresh native process for that call.
set -euo pipefail
cd "$(dirname "$0")/../../../../../../../.."
source docs/frontier/rfc02/round-1227/check-an-image/env.sh
src=$own/round3/repairs/streams
work=$(mktemp -d "$work/streams.XXXXXX")
tree=$work/docs/frontier/rfc02
script=$tree/definition/tools/export.jl
mkdir -p "$tree/definition" "$tree/yardstick" "$work/images"
cp -R "$def"/{src,tools,prelude,table.tsv} "$tree/definition/"
cp "$def/../yardstick/"{lower,wrapped}.jl "$tree/yardstick/"
echo "Scratch project in $work"
if [[ ${1:-} == --stack ]]; then
    (cd "$work"
     for patch in "$src"/../{binders/export,start/start,lowering/01-name,lowering/02-once,lowering/03-edition,lowering/04-warnings}.patch; do
         git apply "$patch"
     done)
fi

function check_warning_rows() {
    local kind=$1 f a b
    test "$(wc -l < "$work/$kind.rows")" = "${#rows[@]}"
    for f in "${rows[@]}"; do
        a=$(od -An -v -tx1 "$work/$f.out" | tr -d ' \n')
        b=$(od -An -v -tx1 "$work/$f.err" | tr -d ' \n')
        if [[ $kind == before && $f == t002 ]]; then b=; fi
        awk -F '\t' -v f="$f" -v a="$a" -v b="$b" '
            $1 == f { n++; if ($2 != a || $3 != b || $4 !~ /^answers nothing/) exit 1 }
            END { if (n!=1) exit 1 }' "$work/$kind.rows"
    done
}

function stream_term() {
    od -An -v -tu1 "$1" | awk '
        { for(i=1;i<=NF;i++) s=s $i " ∷ " }
        END { print s ? "(" s "[])" : "[]" }'
}

function check_batch_labels() {
    local file=$1 name=$2 f a b
    julia_rc "$script" --batch "$file" "$work/images" >"$work/$name.log" 2>"$work/$name.stderr"
    test ! -s "$work/$name.stderr"
    grep -Fq '0 programs left out' "$work/$name.log"
    for f in "${rows[@]}"; do
        a=$(stream_term "$work/$f.out")
        b=$(stream_term "$work/$f.err")
        grep -Fq "  (struct typeof⟨$f⟩ empty, struct Nothing empty, $a, $b)" "$work/images/${name}Image.antt"
    done
}

invoke='include(ARGS[1]); getglobal(Main,Symbol(ARGS[2]))()'
warn=$own/cases/warn.jl
rows=(t001 t002 t003 t004)
echo 'Expect the runtime warning outside the second row before the fix. All other rows should agree.'
for f in "${rows[@]}"; do
    julia_rc -e "$invoke" "$warn" "$f" >"$work/$f.out" 2>"$work/$f.err"
done
grep -q '^WARNING: import of Source.origin' "$work/t002.err"
printf 'from Julia\n' | cmp - "$work/t003.err"
test ! -s "$work/t001.err"
test ! -s "$work/t004.err"
julia_rc "$script" --alone "$warn" >"$work/before.rows" 2>"$work/before.err"
cmp "$work/t002.err" "$work/before.err"
check_warning_rows before

echo 'Expect the warning once in row two, silent neighbours unchanged and both image labels exact.'
(cd "$work"; git apply "$src/streams.patch")
julia_rc "$script" --alone "$warn" >"$work/after.rows" 2>"$work/after.err"
test ! -s "$work/after.err"
check_warning_rows after
check_batch_labels "$warn" Warn
echo "Recovered $(wc -c < "$work/t002.err") bytes in t002."

echo 'Expect Julia and C to interleave in source order with pipes and the plain-file host.'
echo 'A regular file gives Julia a buffered IOStream. Expect the C warning first there.'
order=$src/order.jl
rows=(t001 t002 t003)
for f in "${rows[@]}"; do
    julia_rc -e "$invoke" "$order" "$f" 2>&1 >"$work/$f.out" | cat >"$work/$f.err"
done
printf 'before after\n' | cmp - "$work/t002.out"
test "$(wc -l < "$work/t002.err")" = 3
head -1 "$work/t002.err" | grep -qx left
sed -n '2p' "$work/t002.err" | grep -q '^WARNING: import of A.origin'
tail -1 "$work/t002.err" | grep -qx right
julia_rc -e "$invoke" "$order" t002 >"$work/file.out" 2>"$work/file.err"
cmp "$work/t002.out" "$work/file.out"
sed -n '2p' "$work/t002.err" >"$work/first"
{ cat "$work/first"; printf 'left\nright\n'; } | cmp - "$work/file.err"
julia_rc "$script" --alone "$order" >"$work/mixed.rows" 2>"$work/mixed.err"
test ! -s "$work/mixed.err"
check_warning_rows mixed
check_batch_labels "$order" Order
echo 'All seven rows match both labelled streams. The buffered control differs in order.'
