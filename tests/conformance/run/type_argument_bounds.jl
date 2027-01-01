# A parameter `::Type{<:T}` takes the types below `T`, and its bound belongs to that parameter alone (#4424).
pointer(::Type{<:Ptr}) = "a pointer"
pointer(x) = "something else"
println(pointer(Ptr{Int}), ", ", pointer(Ptr{Nothing}), ", ", pointer(Int), ", ", pointer(1))

unit(::Type{<:AbstractUnitRange}) = "a unit range"
unit(::Type) = "another type"
println(unit(Int), ", ", unit(String))

named(::Type{<:NamedTuple}) = "named"
named(::Type) = "another type"
println(named(Int), ", ", named(Ptr{Int}))

second(::Type{<:Ptr}, x) = "a pointer"
second(T::Type, x) = "another type"
println(second(Int, 1), ", ", second(Bool, "x"))

# Two parameters with bounds of their own.
both(::Type{<:Integer}, ::Type{<:Integer}) = "two integers"
both(::Type, ::Type) = "others"
println(both(Int, Float64), ", ", both(String, Bool))

# A type's own methods, told apart by the type that they are given.
struct Box
    n::Int
end
Box(::Type{<:Ptr}) = Box(0)
Box(::Type{T}) where {T<:Integer} = Box(1)
println(Box(Ptr{Int}).n, " ", Box(Int8).n, " ", Box(7).n)
