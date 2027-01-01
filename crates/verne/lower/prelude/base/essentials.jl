# The small prelude (#2065): the reference Julia's own text, each block pinned to its lines by the `#@` line
# above it. Checked by tools/typescript/src/prelude.ts --check; see ../README.md.

#@ base/essentials.jl:7-7
const Bottom = Union{}

#@ base/essentials.jl:523-523
argtail(_, rest...) = rest

#@ base/essentials.jl:541-542
tail(x::Tuple) = argtail(x...)
tail(::Tuple{}) = throw(ArgumentError("Cannot call tail on an empty tuple."))

#@ base/essentials.jl:737-740
function cconvert end

cconvert(::Type{T}, x) where {T} = x isa T ? x : convert(T, x) # do the conversion eagerly in most cases
cconvert(::Type{Union{}}, x...) = convert(Union{}, x...)

#@ base/essentials.jl:742-742
unsafe_convert(::Type{T}, x::T) where {T} = x # unsafe_convert (like convert) defaults to assuming the convert occurred

#@ base/essentials.jl:894-894
ifelse(condition::Bool, x, y) = Core.ifelse(condition, x, y)

#@ base/essentials.jl:1531-1531
struct Missing end

#@ base/essentials.jl:1540-1540
const missing = Missing()

#@ base/essentials.jl:1549-1549
ismissing(x) = x === missing
