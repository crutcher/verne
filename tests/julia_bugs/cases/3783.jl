lines() = eachline(IOBuffer("a\nb\nc\n"))
println(issetequal(setdiff(collect(lines()), ["b"]), ["a", "c"]))
println(issetequal(setdiff(lines(), ["b"]), ["a", "c"]))
