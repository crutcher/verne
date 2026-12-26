# `findlast` and `findprev` of strings and characters (#2608), the mirror of `findfirst` and `findnext`:
# a string's match is a range, a character's an index; `nothing` when there is none. `findprev` looks back
# from inside a character without a `StringIndexError`, answers `nothing` at 0 and one past the end, and a
# longer needle past the end looks from the end. Then a SubString, and `findprev` past the end of one.
s = "∀ ε > 0, ∃ δ > 0"
println(findlast('l', "hello"), " ", findprev('∃', s, 14), " ", repr(findprev('∀', s, 0)), " ", findlast("l", "hello"))
println(findprev("ab", "xab", 100), " ", repr(findprev('a', "aaa", 4)), " ", findprev("", "abc", 0), " ", findlast("", "abc"))
println(findprev("€€", "€€€", lastindex("€€€")), " ", findprev('é', "aé€z", 3), " ", repr(findlast("∄", s)))
function all_back(c, t)
    i = findlast(c, t)
    while i !== nothing
        print(i, " ")
        i = findprev(c, t, prevind(t, first(i)))
    end
    println()
end
all_back('a', "banana")
all_back("an", "banana")
v = SubString("xaxa", 2, 4)
println(findlast('a', v), " ", findlast("xa", v), " ", findprev('a', v, 2), " ", repr(findprev('a', v, 4)))
println(findprev('a', v, 5))
