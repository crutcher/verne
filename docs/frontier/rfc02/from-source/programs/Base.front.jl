# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0784 is one program asking for Base.front.
# which on the original calls selected tuple.jl:349.

# base/tuple.jl:354-358
_front(v) = ()
function _front(v, t...)
    @inline
    (v, _front(t...)...)
end

# base/tuple.jl:349-352
function front(t::Tuple)
    @inline
    _front(t...)
end

# Calls
println(front((1,2,3)))
println(front((0,0,0)))
println(front((-1,0,1)))
println(front((9,3,2)))
println(front((3,3,-1)))
