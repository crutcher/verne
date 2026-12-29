@assert VERSION == v"1.14.0-rc2"

# Evaluate in the promoted type and again without any machine overflow.
function check(a,b,c)
    g,x,y,z = gcdx(a,b,c)
    exact = big(a)*x + big(b)*y + big(c)*z
    @assert g == gcd(big(a),big(b),big(c))
    g, (x,y,z), exact, a*x + b*y + c*z
end
function sweep()
    misses = wrapped = hidden = introduced = 0
    for a in UInt8(1):UInt8(31), b in UInt8(1):UInt8(31), c in Int16.((1,7,87,255))
        g, _, exact, native = check(a,b,c)
        h, _, wide, promoted = check(promote(a,b,c)...)
        @assert g == h == wide == promoted
        misses += exact != g
        wrapped += native != g
        hidden += exact != g && native == g
        introduced += exact == g && native != g
    end
    @assert (misses,wrapped,hidden,introduced) == (2852,2828,24,0)
    println("Hidden by machine arithmetic ",hidden,", introduced ",introduced)
    println("3844 triples, wrong exact sums ",misses,", wrong native sums ",wrapped)
end
args = (0x02,0x03,Int16(87))
mixed = check(args...)
wide = check(promote(args...)...)
@assert mixed[3] == mixed[4] == 513 && wide[3] == wide[4] == 1
@assert mixed[2] isa NTuple{3,Int16}
@assert check(0x08,0x0c,Int16(255))[3:4] == (131073,1)
println("gcd, coefficients, exact and native sums ",mixed," versus ",wide)
sweep()
