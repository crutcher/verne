# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0291 is one program asking for in.
# which on the original calls selected range.jl:1504.

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# base/number.jl:22
isinteger(x::Integer) = true

# base/range.jl:359
_isemptyrange(start, step, stop) = (start != stop) & ((step > zero(step)) != (stop > start))

# base/range.jl:717-719
isempty(r::StepRange) =
    # steprange_last(r.start, r.step, r.stop) == r.stop
    _isemptyrange(r.start, r.step, r.stop)

# base/range.jl:744
step(r::StepRange) = r.step

# base/range.jl:892-893
minimum(r::AbstractRange)  = isempty(r) ? throw(ArgumentError("range must be non-empty")) : min(first(r), last(r))
maximum(r::AbstractRange)  = isempty(r) ? throw(ArgumentError("range must be non-empty")) : max(first(r), last(r))

# base/range.jl:1504-1507
in(x::Real, r::AbstractRange{T}) where {T<:Integer} =
    isinteger(x) && !isempty(r) &&
    (iszero(step(r)) ? x == first(r) : (x >= minimum(r) && x <= maximum(r) &&
        (mod(convert(T,x),step(r))-mod(first(r),step(r)) == 0)))

# Calls
println(in(0, 1:1:0))
println(in(1, 1:2:1))
println(in(2, -3:2:3))
println(in(3, 4:-1:2))
println(in(4, 1:3:10))
