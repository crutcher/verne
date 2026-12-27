# Run this file alone. Read each row in the order II, IS, SI, SS.
function witness(xs...)
    try
        return f(xs...)
    catch e
        e isa MethodError && e.f === f && e.args === xs || rethrow()
        n = length(Base.methods_including_ambiguous(f, Base.typesof(xs...)))
        n == 0 && return "none"
        n > 1 && return "ambiguous"
        rethrow()
    end
end

showfour() = println(join((witness(x, y) for x in (1, "s") for y in (1, "s")), '\t'))

f(::Int, ::Any) = "m0"
showfour()
f(::Any, ::Int) = "m1"
showfour()
f(::Int, ::Int) = "m2"
showfour()
