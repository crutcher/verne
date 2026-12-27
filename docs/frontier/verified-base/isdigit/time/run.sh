# Usage: run.sh DIR, where DIR holds the binaries verne-base (main) and verne-del (delete-isdigit.patch).
H=$(dirname "$0")
for r in 1 2 3 4 5; do for p in start empty loop; do for b in verne-base verne-del; do for m in "" --machine; do
/usr/bin/time -f "$b ${m:-recursion} $p %U" nice -n 19 $1/$b $m $H/$p.jl 2>&1 >/dev/null | tail -1
done; done; done; done
