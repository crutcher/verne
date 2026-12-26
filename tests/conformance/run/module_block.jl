# A `module` block, and a function called through it (epic #30, M11; run since #2353).
println(1)
module Inner
f() = 2
end
println(Inner.f())
