# Julia's parse and tryparse of BigInt from text (#1450): rc1's preamble (spaces, a sign, a prefix), then
# GMP's mpz_set_str, which takes C's spaces among the digits and a `-` of its own; tryparse's nothing on
# failure, and parse's messages.
x = parse(BigInt, "123456789012345678901234567890")
println(x, " ", typeof(x))
println(x * x)
println(parse(BigInt, " -0x1F "), " ", parse(BigInt, "0o17"), " ", parse(BigInt, "+0b101"))
println(parse(BigInt, "1 2"), " ", parse(BigInt, "1\t2"), " ", parse(BigInt, "12 "))
println(parse(BigInt, "--5"), " ", parse(BigInt, "0x-5"), " ", parse(BigInt, "-0"), " ", parse(BigInt, "0012"))
println(parse(BigInt, '7'), " ", typeof(parse(BigInt, '7')))
println(tryparse(BigInt, "1_000"))
println(tryparse(BigInt, "12a"))
println(tryparse(BigInt, ""))
println(tryparse(BigInt, "99") + 1)
