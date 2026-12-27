# Every stage installs a closure, immediately calls it and throws back
# to the next stage. The repeated +2 path is hot. Zero takes the +1 path.
function stages(n)
    body = "z"
    for j in n:-1:1
        arg = j == 1 ? "x" : "z"
        body = "try tick($arg, y) catch z; $body end"
    end
    """
    f(x, y) = 0
    tick(x, y) = if iszero(x)
        @eval f(x::Int, y) = throw(\$x + 1)
        Base.invokelatest(f, x, y)
    else
        @eval f(x::Int, y) = throw(\$x + 2)
        Base.invokelatest(f, x, y)
    end
    entry(x, y) = $body
    """
end

# Finish on the last handler. Each zero consumes one allowance.
function guide(stages, zeros)
    stages == 0 && return "(spend stop stop)"
    l = zeros == 0 ? "stop" : guide(stages-1, zeros-1)
    r = guide(stages-1, zeros)
    "(spend $l $r)"
end

function stress(dir)
    println("Expect 2^n - 1 forks without a guide and n on the nonzero path.")
    println("Saving through one zero should keep n(n+1)/2 forks and never fall back.")
    println("A wrong result after resumption or a fork count above the allowance defeats this test.")
    flush(stdout)
    file = project(dir, "growth")
    sizes = [2, 4, 6, 8]
    queries = String[]
    certs = IOBuffer()
    open(file, "w") do io
        println(io, """
        from Prim.Native.Nat use ℕ
        from std.Path use refl, ◌≡◌
        from own.Machine use Expr, World, anyK, captured, compile, empty,
          ifZero, input, install, intK, invalid, key, latest, leave, lit, localV,
          on, ordinary, pinned, plus, put, raised, returned, send, x, y,
          State, resume, replay
        from own.Observe use answer, direct, err, pair, ret, start
        from own.Clip use branches, build, Clip, execute, forks, remaining, spend, stop
        """)
        for n in sizes
            source = stages(n)
            # One call, seven transitions per stage, return and finish.
            gas = 7n + 3
            println(io, """
            abbrev w$n : World Expr
            w$n = $(lower(source))
            abbrev s$n : State Expr
            s$n = start 0 input w$n
            abbrev c$n : Clip
            c$n = build $gas pinned $(guide(n, 0)) s$n
            abbrev d$n : Clip
            d$n = build $gas pinned $(guide(n, 1)) s$n
            """)
            push!(queries, "branches (compile $gas pinned s$n)", "forks c$n", "forks d$n")
            println(certs, """
            noFallback$n : (i : ℕ) → remaining i d$n ≡ 0
            unfolding remaining build start
            noFallback$n i = grind
            """)
            for (k, x) in enumerate([3; 0:-2:-2(n-1)])
                i = bits(x)
                first, last = reference(source, x)
                @assert first[1] == :ret && last == (:err, first[2])
                x in (3, 0, -2(n-1)) && push!(queries, "remaining $i c$n")
                # The fifth step has installed the first method but not called it.
                println(certs, """
                full$(n)x$k : direct $gas $i pinned w$n ≡ pair $(answer(first)) $(answer(last))
                unfolding direct
                full$(n)x$k = refl
                guided$(n)x$k : answer (execute $i pinned c$n) ≡ $(answer(first))
                unfolding answer execute build start
                guided$(n)x$k = refl
                once$(n)x$k : answer (execute $i pinned d$n) ≡ $(answer(first))
                unfolding answer execute build start
                once$(n)x$k = refl
                cut$(n)x$k : answer (resume $(gas-5) pinned (replay $i (compile 5 pinned s$n))) ≡ $(answer(first))
                unfolding answer resume replay compile start
                cut$(n)x$k = refl
                """)
            end
        end
        println(io, "counts : ", join(fill("ℕ", length(queries)), " × "))
        println(io, "unfolding branches compile forks build start remaining")
        println(io, "counts = (", join(queries, ", "), ")")
    end
    raw = normal(file, "counts")
    counts = parse.(Int, split(raw, r"[\s(),]+"; keepempty=false))
    @assert length(counts) == length(queries)
    println("stages    full    hot   one zero   hot fuel left (hot, first zero, last zero)")
    for (j, n) in enumerate(sizes)
        row = counts[6j-5:6j]
        println(join(lpad.([n; row], 6), "  "))
        @assert row == [2^n-1, n, n*(n+1)÷2, 0, 7n-1, 6]
    end
    open(file, "a") do io
        write(io, take!(certs))
    end
    check(dirname(file))
    println("Both guides and a cut after the first install matched all $(sum(sizes .+ 1)) entry results.")
    println("No fallback on any input with the second guide.")
end
