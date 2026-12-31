a, b = 9.03e283, 3.99e-308
n = 0; A = 0.0; B = 0.0
rnd(s) = (s = xor(s, s << 13); s = xor(s, s >> 7); xor(s, s << 17))
s = UInt64(88172645463325252); seen = 0
for i in 1:4000
    global s, seen
    s = rnd(s); x = ldexp(1 + (s >> 12) * 2.0^-52, 900); s = rnd(s); y = ldexp(1 + (s >> 12) * 2.0^-52, -1040 - Int(s % 30))
    r = Base.two_mul(x, y); i <= 3 && println(x, " ", y, " ", r); seen = hash(r, UInt(seen))
end
println(seen)
println(Core.Intrinsics.have_fma(Float64), " ", Base.two_mul(1.7e283 , 3.3e-308), " ", fma(reinterpret(Float64, 0x7ff8000000000001), 1.0, reinterpret(Float64, 0x7ff8000000000002)) |> bitstring)
println(1.7e283 ^ 3.0, " ", 1e-200^1.6)
