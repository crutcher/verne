#!/bin/bash
# same_as_verne.sh BATCH VERNE: every program through BATCH in one process, and each through VERNE in its own: the exit
# statuses and the bytes of stdout and stderr are the same. The second program reads what the first one bound, and the
# third what the first one changed in a cell: a process that the programs shared would show in both.
set -euo pipefail
batch=$PWD/$1
verne=$PWD/$2
cd "$TEST_TMPDIR"
export VERNE_DEV=1
unset VERNE_STDLIB RUNFILES_DIR
printf 'mutable struct C; n::Int; end\nleft = C(1)\nbump(s) = (s.n += 5; s.n)\nprintln(bump(left))\n' > a.jl
printf 'println(1)\nprintln(left.n)\n' > b.jl
printf 'mutable struct C; n::Int; end\nleft = C(1)\nprintln(left.n)\nprintln(bump(left))\n' > c.jl
printf 'println(gcd(12, 18))\nthrow(ArgumentError("no"))\n' > d.jl
printf 'println("before")\nprintln(regex_or_not = r"a")\n' > e.jl
printf '' > f.jl
: > asked
: > want
n=0
for p in a b c d e f a; do
  for way in m r; do
    flag=--machine
    [ $way = r ] && flag=--recursion
    printf '%s %s\n' $way "$PWD/$p.jl" >> asked
    code=0
    "$verne" $flag "$PWD/$p.jl" > out 2> err || code=$?
    printf '%d %d %d\n' $code "$(stat -c %s out)" "$(stat -c %s err)" >> want
    cat out err >> want
    n=$((n + 1))
  done
done
"$batch" < asked > got
cmp want got
# The programs end in different ways, or the comparison says little.
[ "$(grep -acE '^0 [0-9]+ [0-9]+$' want)" -ge 4 ]
[ "$(grep -acE '^1 [0-9]+ [0-9]+$' want)" -ge 4 ]
echo "$n runs the same"
