# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0092 is one program asking for enumerate.
# which on the original calls selected iterators.jl:207.

# base/iterators.jl:166-168
struct Enumerate{I}
    itr::I
end

# base/iterators.jl:207
enumerate(iter) = Enumerate(iter)

# Calls
println(enumerate("").itr)
println(enumerate("a").itr)
println(enumerate("é").itr)
println(enumerate("ab cd").itr)
println(enumerate("βγ").itr)
println(enumerate("a\nb").itr)
