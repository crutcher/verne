# flipsign_int negates in the operand's width when the second word's high bit is set (#3800).
flip_raw(a, b) = Core.Intrinsics.flipsign_int(a, b)

for T in (Int8, Int16, Int32, Int64, Int128)
    smallest = typemin(T)
    wrapped = flip_raw(smallest, T(-1))
    negated = flip_raw(T(5), smallest)
    unchanged = flip_raw(T(-5), T(0))
    println(wrapped, " ", negated, " ", unchanged)
    println(typeof(wrapped), " ", typeof(negated), " ", typeof(unchanged))
end

for high_bit in (0x80, 0x8000, 0x80000000, 0x8000000000000000, 0x80000000000000000000000000000000)
    T = typeof(high_bit)
    wrapped = flip_raw(T(5), high_bit)
    unchanged = flip_raw(T(5), T(0))
    println(wrapped, " ", unchanged, " ", typeof(wrapped), " ", typeof(unchanged))
end

for a in (false, true), b in (false, true)
    println(flip_raw(a, b), " ", typeof(flip_raw(a, b)))
end

# Top-level calls use Julia's interpreter.
println(Core.Intrinsics.flipsign_int(0x05, 0x80))
try
    Core.Intrinsics.flipsign_int(Int8(1), UInt8(1))
catch e
    println(typeof(e), " ", e.msg)
end
