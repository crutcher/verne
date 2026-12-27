# Replay the original maximum, then collect every input attaining it.
include(joinpath(ARGS[1], "test/testhelpers/ULPError.jl"))
using .ULPError
hardware(::Type{T}) where T = Core.Compiler.have_fma(T)
for f in (cosc, sinpi, cospi), T in (Float32, Float64)
    hi = f === cosc ? T(1) : T(0.25)
    r = range(start = -hi, stop = hi, length = 5000)
    bound = f === cosc ? 4 : (hardware(T) ? 1.0 : 1.5)
    m = ulp_error_maximum(f, r)
    errors = [ulp_error(f,x) for x in r]
    open(joinpath(ARGS[2],string(f,"-",T,"-",ARGS[3])), "w") do io
        for x in r
            write(io,x)
        end
    end
    @assert maximum(errors) == m
    indices = findall(==(m), errors)
    println((f,T,m,bound,m < bound,indices))
end
