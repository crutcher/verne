# Both sides of the tiny cutoffs. The next angle below Float64(pi)/4
# uses the scalar kernels. At 1.0 sine calls the pair cosine kernel.
word(x) = Core.Intrinsics.bitcast(Int64, x)
pair(x) = (word(sin(x)), word(cos(x)))
println(pair(-0.0))
println(pair(5.0e-324))
println(pair(1.0536712127723509e-8))
println(pair(-1.4901161193847656e-8))
println(pair(0.5))
println(pair(-0.7853981633974482))
println(pair(1.0))
println(pair(-1.0))

function swing(theta, h)
    omega = 0.0
    tick = 0
    while theta > 0.0
        omega = omega - h * sin(theta)
        theta = theta + h * omega
        tick = tick + 1
    end
    tick
end
println(swing(1.0, 0.125))
