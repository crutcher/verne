# Both are valid Julia searches. They need constructs outside the subset.
# Each one should stop before the program prints anything.
function t001()
    println(occursin(r"(a)\1", "aa"))
    nothing
end

function t002()
    re = Regex(string("[[:", "alpha:]]+"))
    println(occursin(re, "abc"))
    nothing
end
