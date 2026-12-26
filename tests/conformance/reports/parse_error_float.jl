# parse(Float64, s) of text that rc1 does not read as a Float64 (#2612): an overflow, an underflow and bad
# text all throw the same ArgumentError, naming repr(s).
println(parse(Float64, "1.5"))
println(tryparse(Float64, "1e400"))
println(parse(Float64, "1e400"))
