include("decision.jl")

# Check the four local arithmetic choices separately from the ordinary calls.
separate(x, y, z) = x*y + z
function trial()
    x, a, b, c = coefficients()
    println(VERSION, " inputs ", (x, a, b, c))
    for inner in (separate, fma), outer in (separate, fma)
        y = inner(x, a, b)
        z = outer(x, y, c)
        println(inner, " ", outer, "  ", y, "  ", z, "  ", z > 0.0)
    end
    println("alone ", alone(x,a,b,c), "  with product ", diagnostic(x,a,b,c))
    println("fixed ", fixed(x,a,b,c), "  with product ", fixed_diagnostic(x,a,b,c))
    println("retained ", retained(x,a,b,c), "  with product ", retained_diagnostic(x,a,b,c))
    println("export cases ", (t001(), t002(), t003(), t004(), t005(), t006(), t007()))
end

trial()

# Inspect the code without instrumenting either body.
if "--asm" in ARGS
    using InteractiveUtils
    for f in (alone, diagnostic, fixed, fixed_diagnostic)
        println(f)
        s = sprint(io -> code_native(io, f, NTuple{4, Float64}; debuginfo=:none, dump_module=false))
        for line in split(s, '\n')
            occursin(r"(mul|add|comi|cmp|seta|call)", line) && println(strip(line))
        end
    end
end

module Trig
include("math.jl")
end
println("sinpi and cospi exact ", (Trig.t001(), Trig.t002()))
