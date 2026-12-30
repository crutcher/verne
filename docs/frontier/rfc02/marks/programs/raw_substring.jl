# `in` and `textwidth` on a piece that cuts a character: an error that compiled code drops.
# `Base.raw_substring` is public. Right is "returned" twice: its documentation calls such strings well defined.
s = Base.raw_substring("é", 2, 1)
t = Base.raw_substring("é", 1, 1)
f(s) = try 'a' in s; "returned" catch e; string(typeof(e)) end
g(s) = try textwidth(s); "returned" catch e; string(typeof(e)) end
println(f(s), ", ", g(t))
