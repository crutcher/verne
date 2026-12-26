# Julia's parse(T, c) of a Char (#2612): the digit in base 10, as the integer type or Bool. (A letter or
# any other character throws: reports/parse_error_char.jl and parse_error_char_bool.jl.)
println(parse(Int, '7'), " ", typeof(parse(Int, '7')))
println(parse(Int8, '0'), " ", typeof(parse(Int8, '0')))
println(parse(UInt8, '9'), " ", parse(UInt128, '3'))
println(parse(Bool, '1'), " ", parse(Bool, '0'))
total = 0
for c in "4029"
    global total += parse(Int, c)
end
println(total)
s = "2026"
println(parse(Int, s[1]) * 1000 + parse(Int, s[4]))
