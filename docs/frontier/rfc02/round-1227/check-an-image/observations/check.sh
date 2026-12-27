# Sourced by run.sh. Use a new process for every reference call, including
# both silent neighbours. Collect both file descriptors until process exit.
echo 'Expect only the C warning to escape its own row.'
warn=$own/cases/warn.jl
julia_rc "$def/tools/export.jl" --alone "$warn" >"$work/rows" 2>"$work/escaped"
for f in t001 t002 t003 t004; do
    julia_rc -e 'include(ARGS[1]); getglobal(Main, Symbol(ARGS[2]))()' "$warn" "$f" >"$work/$f.out" 2>"$work/$f.err"
    [[ ! -s "$work/$f.out" ]]
    hex=$(od -An -v -tx1 "$work/$f.err" | tr -d ' \n')
    if [[ $f == t002 ]]; then
        cmp "$work/escaped" "$work/$f.err"
        grep -q '^WARNING: import of Source.origin' "$work/escaped"
        echo "C warning in outer stderr only, $(wc -c < "$work/escaped") bytes"
        hex=
    fi
    awk -F '\t' -v name="$f" -v err="$hex" '
        $1 == name { n++; if ($2 != "" || $3 != err || $4 !~ /^answers nothing/) exit 1 }
        END { if (n != 1) exit 1 }' "$work/rows"
done
[[ ! -s "$work/t001.err" && ! -s "$work/t004.err" ]]
printf 'from Julia\n' | cmp - "$work/t003.err"

echo 'Expect collapsed binders, collapsed using order and a second-call label.'
fresh=$(julia_rc "$own/observations/fresh.jl")
recorded=$(cd "$work" && timeout 110s nice -n 19 "$antt" nf --whole -j 2 --process-memory 4GiB src/Questions.antt observations)
printf 'A=Alias, A=B (binder identity), West first in EW, West first in WE, lamp\nfresh %s\nimage %s\n' "$fresh" "$recorded"
[[ $fresh == '1 ∷ 0 ∷ 1 ∷ 0 ∷ 1 ∷ []' ]]
# Either module can receive the lower number. The error is losing the distinction.
[[ $recorded == '1 ∷ 1 ∷ 1 ∷ 1 ∷ 0 ∷ []' || $recorded == '1 ∷ 1 ∷ 0 ∷ 0 ∷ 0 ∷ []' ]]
