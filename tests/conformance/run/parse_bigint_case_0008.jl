# Case 0008 rejects a second sign and spaces between digits.
println(tryparse(BigInt, "1 2"), " ", tryparse(BigInt, "1\t2"))
println(tryparse(BigInt, "--5"), " ", tryparse(BigInt, "+-0"), " ", tryparse(BigInt, "0x-5"))
println(tryparse(BigInt, " - 12 "), " ", tryparse(BigInt, "0"))
try
    parse(BigInt, "1 2")
    println("parsed")
catch err
    println(typeof(err))
end
