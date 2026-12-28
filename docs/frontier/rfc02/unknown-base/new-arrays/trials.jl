# Two comparisons with Julia. First, each call against the law of its theorem, written in Julia: long vectors, words that wrap, and new
# storage. Then the answers of the theorems themselves: Julia's result and the caller's vector after the call become equations in
# src/Trials.antt, which AnTT checks.
include(joinpath(ENV["ARRAYS"], "trials.jl"))

const EXTREMES = [typemin(Int64), -1, 0, 1, typemax(Int64), 37, -37]

function laws()
    cases = 0
    for n in (0, 1, 2, 3, 4, 5, 16, 17, 63, 1025), j in eachindex(EXTREMES)
        a = [EXTREMES[mod1(j + i - 1, end)] for i in 1:n]
        old, k = copy(a), EXTREMES[j]
        for (f, len, law) in (
                (reverse, n, i -> old[n + 1 - i]),
                (collect, n, i -> old[i]),
                (copy, n, i -> old[i]),
                (x -> map(identity, x), n, i -> old[i]),
                (x -> map(-, x), n, i -> -old[i]),
                (x -> map(Base.Fix2(+, k), x), n, i -> old[i] + k),
                (x -> map(Base.inferencebarrier, x), n, i -> old[i]),
                (x -> x .+ k, n, i -> old[i] + k),
                (diff, max(0, n - 1), i -> old[i + 1] - old[i]))
            b = f(a)
            @assert b !== a && a == old && b == [law(i) for i in 1:len]
            @assert len == 0 || b isa Vector{Int64} && b.ref.mem !== a.ref.mem
            cases += 1
        end
    end
    @assert map(identity, Int64[]) isa Vector{Int64} && map(Base.inferencebarrier, Int64[]) isa Vector{Any}
    println("$cases calls in Julia follow the laws")
end

function answers()
    equations = 0
    open("src/Trials.antt", "w") do io
        println(io, TOLD, """

            from openbase.Fill use answer
            from openbase.Vector use Data, cells
            from openbase.Spool use mapped
            use openbase.World as B
            use openbase.Reverse as R
            use openbase.Collect as C
            use openbase.Bulk as M
            use openbase.Broadcast as X
            use openbase.DiffHeap as D
            use openbase.Lap as L
            use openbase.Shift as S""")
        for n in SIZES, (j, words) in enumerate(WORDS[n])
            a = "(given $(list(words)))"
            of(f, law, wide="false") = "L.expect ($f) $n $a $wide (cells $n (mapped ($law) $a))"
            calls = Any[
                ("reverse", reverse, "answer (R.input $n $a) $n (R.out $n $a)"),
                ("collect", collect, "C.resultAt $n $a (cells $n $a)"),
                ("copy", copy, "answer (M.input $n $a) $n $a"),
                ("diff", diff, "D.answer $n $a"),
                ("identity", x -> map(identity, x), of("B.id", "S.same")),
                ("negate", x -> map(-, x), of("B.neg", "S.minus"))]
            n > 0 && push!(calls, ("barrier", x -> map(Base.inferencebarrier, x), of("B.barrier", "S.same", "true")))
            for (i, k) in enumerate((3, typemin(Int64), typemax(Int64)))
                push!(calls, ("broadcast$i", x -> x .+ k, "answer (X.input $n $a $(digits_of(k))) $n (X.out $n $a $(digits_of(k)))"))
                push!(calls, ("shift$i", x -> map(Base.Fix2(+, k), x), of("S.fix $(digits_of(k))", "S.plus $(digits_of(k))")))
            end
            for (name, f, theorem) in calls
                caller = copy(words)
                result = f(caller)
                println(io, "\npub $(name)_$(n)_$j : after ($theorem) ≡ ($(seen(result, caller)), $(seen(caller, caller)))\n$(name)_$(n)_$j = refl")
                equations += 1
            end
        end
    end
    println("$equations answers of the theorems are compared with Julia's")
end

laws()
answers()
