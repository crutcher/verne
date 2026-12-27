# parse(T, c) of a Char that is not a base-10 digit (#2612): rc1's ArgumentError, naming repr(c).
println(parse(Int, '4'))
println(parse(Int, 'q'))
