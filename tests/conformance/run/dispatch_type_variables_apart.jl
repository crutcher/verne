# Calls that one of two methods takes, told apart by a type variable: two arguments at one `T`, `Type{T}` beside `T`
# in either order, a lower bound, two variables, and `Union{}` (#4424).
twins(::Type{T}, ::Type{T}) where {T} = "same"
twins(::Type{T}, ::Type{S}) where {T, S} = "two"
println(twins(Int, Int), " ", twins(Int, Float64), " ", twins(Int, String))

pair(::Type{T}, ::Type{T}) where {T} = "same"
pair(::Type, ::Type) = "any"
println(pair(Int, Float64))

three(::Type{T}, ::Type{T}, ::Type{S}) where {T, S} = "first two"
three(::Type, ::Type, ::Type) = "any"
println(three(Int, Bool, Bool))

kinds(::Type{<:Integer}, ::Type{<:Integer}) = "integers"
kinds(::Type{T}, ::Type{T}) where {T} = "same"
kinds(::Type, ::Type) = "any"
println(kinds(Float64, Int))

of(::Type{T}, x::T) where {T<:Number} = "its own"
of(::Type{T}, x::Number) where {T<:Number} = "another's"
println(of(Int, 1), " ", of(Int, 2.0), " ", of(Float64, 1))

bottom(::Type{Union{}}, a...) = "Union{}"
bottom(::Type{T}, x::T) where {T} = "its own"
bottom(::Type{T}, x) where {T} = "another's"
println(bottom(Int, 1), " ", bottom(Int, 2.0))

top(::Type{Any}, x) = "Any"
top(::Type{T}, x::T) where {T} = "its own"
top(::Type{T}, x) where {T} = "another's"
println(top(Any, 1), " ", top(Int, 1), " ", top(Int, 1.0))

back(x::T, ::Type{T}) where {T<:Integer} = "its own"
back(x::Integer, ::Type{T}) where {T<:Integer} = "another's"
println(back(1, Int), " ", back(true, Int), " ", back(1, Integer))

above(::Type{T}) where {T>:Int} = "above Int"
above(::Type) = "not above"
println(above(Float64), " ", above(String))
above_nothing(::Type{T}) where {T>:Nothing} = "above Nothing"
above_nothing(::Type) = "not above"
println(above_nothing(Int))

both(x::T, y::T) where {T<:Union{Int, Float64}} = "one type"
both(x::Union{Int, Float64}, y::Union{Int, Float64}) = "two types"
println(both(1, 2), " ", both(1, 2.0))

nested(x::T, y::T) where {T} = "one type"
nested(x, y) = "two types"
println(nested((1,), (2,)), " ", nested((1,), (2.0,)))

rest(a::T, b::T...) where {T} = "one type"
rest(a, b...) = "more"
println(rest(1), " ", rest(1, 2), " ", rest(1, 2.0), " ", rest(1, 2, 3.0))
