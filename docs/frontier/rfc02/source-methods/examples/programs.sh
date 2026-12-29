#!/usr/bin/env bash
# Display the final value so each independent process can check it.
set -euo pipefail
dir=$(mktemp -d "${EVAL_WORK:?set EVAL_WORK to the scratch directory}/files.XXXXXXXX")
cat > "$dir/addition.jl" <<'JL'
f(x) = x + 1
println(f(2))
JL
cat > "$dir/mixed.jl" <<'JL'
struct S end
Base.firstindex(::S) = 1
Base.lastindex(::S) = 2
Base.getindex(::S, i) = i
s = S()
f(x) = x + 1
advance() = (global x = f(x))
begin
    x = 0
    if 0 < s[begin] < f(s[end])
        while x < 3
            advance()
        end
    end
    println(f(f(x)))
end
JL
cat > "$dir/recursive.jl" <<'JL'
f(x) = x < 1 ? 0 : f(x - 1) + 1
println(f(3))
JL
cat > "$dir/chain.jl" <<'JL'
f(x) = x + 1
println(0 < f(0) < (true ? f(1) : 4) < 1 < unbound)
JL
cat > "$dir/prefix.jl" <<'JL'
x = 1
f(x) = x + 1
x = f(f(x))
println(f(x))
JL
cat > "$dir/loop.jl" <<'JL'
f(x) = x + 1
begin
    x = 0
    while x < 3
        global x = f(x)
    end
    println(x)
end
JL
cat > "$dir/overload.jl" <<'JL'
struct S end
Base.:+(x::S, y::S) = 3
Base.:<(x::S, y::S) = true
s = S()
println(s < s < s ? s + s : 4)
JL
cat > "$dir/mutual.jl" <<'JL'
left(x) = x < 1 ? true : right(x - 1)
right(x) = x < 1 ? false : left(x - 1)
println(right(3))
JL
cat > "$dir/redefine.jl" <<'JL'
f(x) = x + 1
g(x) = f(x)
a = g(2)
f(x) = x + 10
println(g(a))
JL
cat > "$dir/locals.jl" <<'JL'
bump(x) = x + 1
function f(x)
    y = 0
    while x < 3
        t = x
        x = bump(x)
        y = y + t
    end
    y
end
println(f(0))
JL
cat > "$dir/callback.jl" <<'JL'
h(x) = f(x)
f(x) = (x = x + 1; x + 1)
println(h(1))
JL
cat > "$dir/caught.jl" <<'JL'
h() = try f() catch; x end
f() = (global x = 3; missing_name)
println(h())
JL
cat > "$dir/counter.jl" <<'JL'
f(x) = x + 1
x = 0
x = f(x)
x = f(x)
x = f(x)
x = f(x)
x = f(x)
x = f(x)
x = f(x)
x = f(x)
println(x)
JL
cat > "$dir/countloop.jl" <<'JL'
n = 8
f(x) = x + 1
x = 0
while x < n
    global x = f(x)
end
println(x)
JL
check_files() {
    local label=$1 name log expected
    shift
    for name in addition mixed recursive chain prefix loop overload mutual redefine locals callback caught counter countloop; do
        log="$dir/$label-$name"
        case "$name" in
            mixed) expected=5 ;;
            chain) expected=false ;;
            prefix) expected=4 ;;
            mutual) expected=true ;;
            redefine) expected=13 ;;
            counter|countloop) expected=8 ;;
            *) expected=3 ;;
        esac
        if "$@" "$dir/$name.jl" > "$log.out" 2> "$log.err" &&
            [[ ! -s $log.err ]] && cmp -s "$log.out" <(printf '%s\n' "$expected"); then
            echo "$label $name $expected"
        else
            echo "$label $name disagreed. See $log.out and $log.err" >&2
            return 1
        fi
    done
}
binary=${VERNE:-verne}
check_files julia "${JULIA:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}" -O1 --startup-file=no --threads=1
check_files recursion "$binary" --recursion
check_files machine "$binary" --machine
