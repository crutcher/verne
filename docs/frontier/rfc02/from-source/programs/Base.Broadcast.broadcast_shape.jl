# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0182 is one program asking for Base.Broadcast.broadcast_shape.
# which on the original calls selected broadcast.jl:522.

# base/essentials.jl:523
argtail(_, rest...) = rest

# base/essentials.jl:541
tail(x::Tuple) = argtail(x...)

# base/broadcast.jl:524-529
_bcs(::Tuple{}, ::Tuple{}) = ()
_bcs(::Tuple{}, newshape::Tuple) = (newshape[1], _bcs((), tail(newshape))...)
_bcs(shape::Tuple, ::Tuple{}) = (shape[1], _bcs(tail(shape), ())...)
function _bcs(shape::Tuple, newshape::Tuple)
    return (_bcs1(shape[1], newshape[1]), _bcs(tail(shape), tail(newshape))...)
end

# base/broadcast.jl:531
_bcs1(a::Integer, b::Integer) = a == 1 ? b : (b == 1 ? a : (a == b ? a : throw(DimensionMismatch(LazyString("arrays could not be broadcast to a common size; got a dimension with lengths ", a, " and ", b)))))

# base/broadcast.jl:521-522
broadcast_shape(shape::Tuple) = shape
broadcast_shape(shape::Tuple, shape1::Tuple, shapes::Tuple...) = broadcast_shape(_bcs(shape, shape1), shapes...)

# Calls
println(broadcast_shape((1,1), (2,2)))
println(broadcast_shape((0,1), (0,2)))
println(broadcast_shape((3,2), (1,1)))
println(broadcast_shape((1,5), (2,1)))
println(broadcast_shape((2,3), (2,3)))
