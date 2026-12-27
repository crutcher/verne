# parse(BigInt, s) of text that GMP's mpz_set_str doesn't read (#1450): rc1's ArgumentError, its message
# naming repr(s).
println(parse(BigInt, "1 2"))
println(parse(BigInt, "1_000"))
