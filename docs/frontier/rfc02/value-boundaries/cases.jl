# Compare endpoints, slices and lengths without materializing a large range.
@assert VERSION in (v"1.14.0-rc1",v"1.14.0-rc2") && Sys.WORD_SIZE == 64
println("Julia ",VERSION)
let r = typemin(Int):typemax(Int)
    checked = try
        Base.checked_length(r)
    catch e
        e isa OverflowError || rethrow()
        :overflow
    end
    @assert (isempty(r),length(r),checked) == (false,0,:overflow)
    s = 0:typemax(Int)
    @assert length(s) == typemin(Int) && s[1:1] == 0:0
    println("Full signed range nonempty with length zero. Slice ",s[1:1])
end
let r = range(Int8(-128),length=Int8(0))
    @assert (first(r),last(r),isempty(r)) == (-128,127,false)
    println("Requested empty: ", (first(r),last(r),isempty(r)))
end
let r = UInt(10):UInt(1):UInt(20)
    @assert isempty(r[3:-1:1]) && collect(r)[3:-1:1] == [12,11,10]
    println("Unsigned backward slice ",r[3:-1:1]," vs ", collect(r)[3:-1:1])
end
let r = Int8(0):Int8(-128):Int8(-128)
    @assert isempty(reverse(r)) && reverse(collect(r)) == [-128,0]
    println("Reverse ",collect(reverse(r))," vs ",reverse(collect(r)))
end

# Distinguish the nearest representable number from an interval bound.
setprecision(1200) do
    for T in (Float64,Float32)
        x = -nextfloat(zero(T))
        y = mod2pi(x)
        turn = 2big(π)
        @assert (y < turn, y == T(turn+x)) == (T === Float64,true)
        println(T, " below exact 2π and nearest ", (y < turn, y == T(turn + x)))
    end
    q = 683//8195
    lower, upper = reinterpret(Float16,0x2d55), reinterpret(Float16,0x2d56)
    @assert Float16(q) === upper && nextfloat(lower) === upper
    l, u = Rational{Int}(lower), Rational{Int}(upper)
    @assert l < q < u && q - l < u - q
    println("Half rounding ",string(reinterpret(UInt16,Float16(q)),base=16),
        " vs ",string(reinterpret(UInt16,Float16(BigFloat(q))),base=16))
end
@assert rem(0x01,0x01,RoundUp) == 1
println("Directed remainder ",rem(0x01,0x01,RoundUp))
let x = Int64(4)^29 - 1
    est = log(4,x)
    @assert 4^(ceil(Int,est)-1) > x && prevpow(4,x) == 4^28
    println("Estimate ",est,", power at ceiling minus one too high ",4^(ceil(Int,est)-1) > x,
            ", stock previous power correct ",prevpow(4,x)==4^28)
end

# Byte hits are not necessarily substrings. Reversing bytes can also
# create a single code point where the old string held two invalid ones.
let s = "aα", t = "a\xce"
    r = findfirst(t,s)
    @assert r == 1:2 && s[r] != t && isempty(replace(s,t=>""))
    println("Partial match ", (r,s[r] == t, replace(s,t=>"")))
end
let s = "\xa5\xc3"
    @assert s[reverseind(s,1)] != reverse(s)[1] && collect(Iterators.reverse(s)) == reverse(collect(s))
    println("Reversal ", (s[reverseind(s,1)] == reverse(s)[1],
        collect(Iterators.reverse(s)) == reverse(collect(s))))
end
