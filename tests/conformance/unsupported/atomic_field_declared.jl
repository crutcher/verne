# A struct field declared `@atomic` (#3307): rc2 makes it atomic, so `@atomic s.x` reads it. Verne
# doesn't mark fields atomic yet.
# Lifted by: #3307
mutable struct S
    @atomic x::Int
end
println("before")
s = S(1)
println(@atomic s.x)
