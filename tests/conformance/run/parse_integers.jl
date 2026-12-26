# Julia's parse and tryparse of integers and Bool from text (#2612): the types, signs, prefixes and spaces
# rc1 reads, and tryparse's nothing on failure.
println(parse(Int, "42"))
println(parse(Int, " -0x1F "))
println(parse(Int64, "+7"))
println(parse(Int8, "-128"), " ", typeof(parse(Int8, "-128")))
println(parse(UInt8, "0xff"))
println(parse(UInt16, "0b101"), " ", parse(Int32, "0o17"))
println(parse(UInt128, "340282366920938463463374607431768211455"))
println(parse(Int128, "-170141183460469231731687303715884105728"))
println(parse(Bool, "true"), " ", parse(Bool, "false"), " ", parse(Bool, "1"), " ", parse(Bool, "0"))
println(tryparse(Int, "x"))
println(tryparse(Int8, "128"))
println(tryparse(UInt8, "-1"))
println(tryparse(Bool, "yes"))
println(tryparse(Int, "12"))
s = "a123b"
println(parse(Int, SubString(s, 2, 4)) + 1)
n = 0
for t in ("1", "2", "x", "30")
    v = tryparse(Int, t)
    if v !== nothing
        global n += v
    end
end
println(n)
