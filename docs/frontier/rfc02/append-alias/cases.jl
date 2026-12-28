# A one-element vector starts at the last slot. Only the source header varies.
function trial(c, self)
    m = Memory{Any}(undef, c)
    m[c] = 42
    a = Base.wrap(Array, Core.memoryrefnew(m, c, true), 1)
    b = self ? a : reshape(a, (1,))
    @assert (a === b) == self && a.ref === b.ref
    @assert a[1] == b[1] == 42
    append!(a, b)
    @assert length(a) == 2 && a[1] == 42
    # A small offset forces new storage. A larger one allows a slide.
    @assert (a.ref.mem === m) == (c >= 4)
    @assert isassigned(m, c) == (c < 4)
    @assert isassigned(b, 1) == (self || c < 4)
    @assert isassigned(a, 2) == (self || c < 4)
    if isassigned(a, 2)
        @assert a[2] == 42
    end
    isassigned(a, 2)
end

for c in 1:32
    self, alias = trial(c, true), trial(c, false)
    if c in (3, 4, 8)
        println("capacity $c, slot 2 assigned with self = $self, alias = $alias")
    end
end
println("64 append! cases passed")
