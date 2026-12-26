# parse(T, s) of text that rc1 does not read as T (#2612): its exception, and its message.
println(parse(Int, "1"))
println(parse(Int, "12a"))
