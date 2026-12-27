# The example, followed by the identities and positions of both windows.
m = Memory{Any}(undef, 8); m[8] = 42
a = Base.wrap(Array, Core.memoryrefnew(m, 8, true), 1)
b = reshape(a, (1,))
append!(a, b)
println(a[1]); println(isassigned(a, 2)); println(isassigned(b, 1))
println((a === b, a.ref.mem === m, b.ref.mem === m))
println((Core.memoryrefoffset(a.ref), Core.memoryrefoffset(b.ref), isassigned(m, 8)))
