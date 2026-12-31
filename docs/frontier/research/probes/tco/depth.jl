# Bounded TCO probe: overflow depth, frames in stacktrace()/catch_backtrace, by shape.
f(n::Int) = n == 0 ? 0 : f(n - 1)                       # self tail
ev(n::Int) = n == 0 ? true : od(n - 1)                  # mutual tail
od(n::Int) = n == 0 ? false : ev(n - 1)
tf(n::Int) = try; n < 0 && throw(DomainError(n)); n == 0 ? 0 : tf(n - 1); finally; end  # "tail" inside try/finally (body may throw, so the try stays)
tc(n::Int) = try; n < 0 && throw(DomainError(n)); n == 0 ? 0 : tc(n - 1); catch; -1; end # inside try/catch
tfn(n::Int) = try; n == 0 ? 0 : tfn(n - 1); finally; end  # try/finally around a nothrow body (elided)
big(n::Int, a::Int, b::Int, c::Int, d::Int, e::Int, g::Int, h::Int) = n == 0 ? a+b+c+d+e+g+h : big(n - 1, b, c, d, e, g, h, a)  # self tail, many args
d(n) = n == 0 ? 0 : d(Base.inferencebarrier(n - 1))      # dynamic dispatch
nt(n::Int) = n == 0 ? 0 : 1 + nt(n - 1)                 # NOT tail (control)

const SHAPES = [("self", f), ("mutual", ev), ("tryfinally", tf), ("trycatch", n -> tc(n) == -1 ? throw(StackOverflowError()) : 0), ("tryfin-nothrow", tfn), ("self-8args", n -> big(n,1,2,3,4,5,6,7)), ("dispatch", d), ("nontail", nt)]

# Largest n (up to cap) without StackOverflowError, by doubling then bisection.
function ok(g, n)
    try
        Base.inferencebarrier(g)(n)
        return true
    catch e
        e isa StackOverflowError && return false
        rethrow()
    end
end
function maxdepth(g, cap)
    lo, hi = 0, 1
    while hi <= cap && ok(g, hi); lo = hi; hi *= 2; end
    hi > cap && return ">= $lo (no overflow up to cap $cap)"
    while hi - lo > max(1, lo ÷ 1000)
        m = (lo + hi) ÷ 2
        ok(g, m) ? (lo = m) : (hi = m)
    end
    "≈ $lo"
end

function main()
    cap = 1 << 26
    flush(stdout); println("opt=", Base.JLOptions().opt_level, " compile=", Base.JLOptions().compile_enabled, " VERSION=", VERSION)
    for (name, g) in SHAPES
        t = @elapsed r = maxdepth(g, cap)
        println(rpad(name, 15), r, "  (", round(t; digits=2), " s)"); flush(stdout)
    end
end
main()
