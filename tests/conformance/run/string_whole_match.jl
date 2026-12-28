# A string search cannot split a character, even for a malformed pattern (#2854).
println(findnext("a\xce", "aα", 1))
println(findprev("a\xce", "aα", 2))
println(occursin("a\xce", "aα"))
println(findfirst("\xb1b", "αb"))
# Look beyond the partial hit for a whole match in both directions.
println(findnext("a\xce", "aαa\xce", 1))
println(findprev("a\xce", "a\xceaα", 4))
