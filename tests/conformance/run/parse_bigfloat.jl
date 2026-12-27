# Julia's parse and tryparse of BigFloat from text (#1450): mpfr.jl strips trailing spaces, then MPFR's
# mpfr_set_str reads in base 0 at 256 bits (leading C spaces, a sign, 0x and 0b prefixes, p and @
# exponents, inf and nan in any case); tryparse's nothing on failure.
x = parse(BigFloat, "1.5")
println(x, " ", typeof(x))
println(parse(BigFloat, "0.1"))
println(parse(BigFloat, " -2.25\t"), " ", parse(BigFloat, "1e10"), " ", parse(BigFloat, "1E-5"))
println(parse(BigFloat, "0x1.8p1"), " ", parse(BigFloat, "0b101"), " ", parse(BigFloat, "1@3"), " ", parse(BigFloat, "0x1@3"))
println(parse(BigFloat, "-inf"), " ", parse(BigFloat, "Infinity"), " ", parse(BigFloat, "nan(123)"), " ", parse(BigFloat, "@nan@"))
println(parse(BigFloat, "-0"), " ", parse(BigFloat, ".5"), " ", parse(BigFloat, "5."), " ", parse(BigFloat, "00012"))
println(parse(BigFloat, "1.5\u00a0"), " ", parse(BigFloat, SubString("x2.5", 2)))
println(tryparse(BigFloat, "1_000"))
println(tryparse(BigFloat, "--1.5"))
println(tryparse(BigFloat, "1 5"))
println(tryparse(BigFloat, "\u00a01.5"))
println(tryparse(BigFloat, ""))
println(tryparse(BigFloat, "0x1p"))
println(tryparse(BigFloat, "2.5") + 1)
