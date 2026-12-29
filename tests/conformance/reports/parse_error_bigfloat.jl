# parse(BigFloat, s) of text that MPFR's mpfr_set_str doesn't read (#1450): rc1's ArgumentError, its
# message naming repr(s).
println(parse(BigFloat, "  7  "))
println(parse(BigFloat, "1,5"))
