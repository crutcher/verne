# Use the same process as capture for the shipped accuracy grid and threshold.
# Also probe both sides of each of the three thresholds.
file = joinpath(Sys.BINDIR, "..", "share", "julia", "test", "math.jl")
lines = readlines(file)
@assert occursin("((exp2, log2)", lines[428]) && occursin("1.2*eps", lines[440])
X = Base.include_string(Main, "let T=Float64, invfunc=log2\n" *
                        join(lines[430:436], "\n") * "\nend")
let count = 0, peak = 0.0
    for x in X
        y, ref = call_exp(x), exp2(widen(x))
        if isfinite(eps(Float64(ref)))
            u = eps(Float64(ref))
            @assert abs(y-ref) <= 1.2*u
            count += 1
            peak = max(peak, Float64(abs(y-ref)/u))
        end
    end
    println(stderr, count, " grid cases passed, peak in eps(Float64(ref)) ", peak)
end
@assert call_exp(-1075.) === 0.0 && call_exp(nextfloat(-1075.)) === nextfloat(0.)
@assert call_exp(-1022.) === floatmin() && call_exp(prevfloat(-1022.)) < floatmin()
@assert call_exp(1024.) === Inf && isfinite(call_exp(prevfloat(1024.)))
