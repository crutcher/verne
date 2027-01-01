module M0
g(::Type{<:Ptr})=1; g(x)=2
try; println(g(Int)); catch; println("error"); end
end
module M1
g(::Type{<:Ptr})=1; g(x)=2
try; println(g(1)); catch; println("error"); end
end
module M2
g(::Type{<:Ptr})=1; g(x)=2
try; println(g(Ptr{Int})); catch; println("error"); end
end
module M3
g(::Type{<:Ptr})=1; g(x)=2
try; println(g((1,))); catch; println("error"); end
end
module M4
g(::Type{<:Ptr},x)=1; g(T::Type,x)=2
try; println(g(Int,1)); catch; println("error"); end
end
module M5
g(::Type{<:AbstractUnitRange})=1; g(x)=2
try; println(g(Int)); catch; println("error"); end
end
module M6
g(::Type{<:AbstractUnitRange})=1; g(x)=2
try; println(g(UnitRange{Int})); catch; println("error"); end
end
module M7
g(::Type{T}) where {T<:AbstractUnitRange}=1; g(x)=2
try; println(g(Int)); catch; println("error"); end
end
module M8
g(::Type{T}) where {T<:AbstractUnitRange}=1; g(x)=2
try; println(g(UnitRange{Int})); catch; println("error"); end
end
module M9
g(::Type{T},::Type{T}) where {T}=1; g(::Type{T},::Type{S}) where {T,S}=2
try; println(g(Int,Int)); catch; println("error"); end
end
module M10
g(::Type{T},::Type{T}) where {T}=1; g(::Type{T},::Type{S}) where {T,S}=2
try; println(g(Int,Float64)); catch; println("error"); end
end
module M11
g(::Type{T},::Type{T}) where {T}=1; g(::Type{T},::Type{S}) where {T,S}=2
try; println(g(Int,String)); catch; println("error"); end
end
module M12
g(::Type{T},::Type{T}) where {T}=1; g(::Type,::Type)=2
try; println(g(Int,Int)); catch; println("error"); end
end
module M13
g(::Type{T},::Type{T}) where {T}=1; g(::Type,::Type)=2
try; println(g(Int,Float64)); catch; println("error"); end
end
module M14
g(::Type{<:Integer},x)=1; g(T::Type,x)=2
try; println(g(Int,1)); catch; println("error"); end
end
module M15
g(::Type{<:Integer},x)=1; g(T::Type,x)=2
try; println(g(Float64,1)); catch; println("error"); end
end
module M16
g(::Type{<:Integer},::Type{<:Integer})=1; g(::Type{T},::Type{T}) where T=3; g(T::Type,S::Type)=2
try; println(g(Int,UInt8)); catch; println("error"); end
end
module M17
g(::Type{<:Integer},::Type{<:Integer})=1; g(::Type{T},::Type{T}) where T=3; g(T::Type,S::Type)=2
try; println(g(Float64,Int)); catch; println("error"); end
end
module M18
g(::Type{<:Integer},::Type{<:Integer})=1; g(::Type{T},::Type{T}) where T=3; g(T::Type,S::Type)=2
try; println(g(Float64,Float64)); catch; println("error"); end
end
module M19
g(::Union{T,Type{T}}) where {T<:AbstractString}=1; g(::Union{T,Type{T}}) where {T<:Number}=2
try; println(g(Int)); catch; println("error"); end
end
module M20
g(::Union{T,Type{T}}) where {T<:AbstractString}=1; g(::Union{T,Type{T}}) where {T<:Number}=2
try; println(g(1)); catch; println("error"); end
end
module M21
g(::Union{T,Type{T}}) where {T<:AbstractString}=1; g(::Union{T,Type{T}}) where {T<:Number}=2
try; println(g(String)); catch; println("error"); end
end
module M22
g(::Union{T,Type{T}}) where {T<:AbstractString}=1; g(::Union{T,Type{T}}) where {T<:Number}=2
try; println(g("a")); catch; println("error"); end
end
module M23
g(x::NamedTuple)=1; g(x)=2
try; println(g((a=1,))); catch; println("error"); end
end
module M24
g(x::NamedTuple)=1; g(x)=2
try; println(g(1)); catch; println("error"); end
end
module M25
g(x::NamedTuple)=1; g(x)=2
try; println(g((1,))); catch; println("error"); end
end
module M26
g(x::NamedTuple)=1; g(x::Tuple)=2; g(x::Number)=3
try; println(g((a=1,))); catch; println("error"); end
end
module M27
g(x::NamedTuple)=1; g(x::Tuple)=2; g(x::Number)=3
try; println(g(1)); catch; println("error"); end
end
module M28
g(x::NamedTuple)=1; g(x::Tuple)=2; g(x::Number)=3
try; println(g((1,))); catch; println("error"); end
end
module M29
g(x::NamedTuple,i::Int)=1; g(x,i)=2
try; println(g((a=1,),1)); catch; println("error"); end
end
module M30
g(x::NamedTuple,i::Int)=1; g(x,i)=2
try; println(g((a=1,),:a)); catch; println("error"); end
end
module M31
g(x::NamedTuple,i::Int)=1; g(x,i)=2
try; println(g(1,1)); catch; println("error"); end
end
module M32
g(x::AbstractArray{<:Any,N}) where N=1; g(x)=2
try; println(g((a=1,))); catch; println("error"); end
end
module M33
g(x::AbstractArray{<:Any,N}) where N=1; g(x)=2
try; println(g(1)); catch; println("error"); end
end
module M34
g(x::AbstractArray{<:Any,N}) where N=1; g(x)=2
try; println(g(1:2)); catch; println("error"); end
end
module M35
g(x::AbstractArray{<:Any,N}) where N=1; g(x)=2
try; println(g((1,))); catch; println("error"); end
end
module M36
g(x::AbstractArray{T}) where T=1; g(x)=2
try; println(g(1)); catch; println("error"); end
end
module M37
g(x::AbstractArray{T}) where T=1; g(x)=2
try; println(g(1:2)); catch; println("error"); end
end
module M38
g(x::AbstractArray{T,1}) where T=1; g(x)=2
try; println(g(1)); catch; println("error"); end
end
module M39
g(x::AbstractArray{T,1}) where T=1; g(x)=2
try; println(g(1:2)); catch; println("error"); end
end
module M40
g(x::AbstractVector{<:Integer})=1; g(x)=2
try; println(g(1)); catch; println("error"); end
end
module M41
g(x::AbstractVector{<:Integer})=1; g(x)=2
try; println(g(1:2)); catch; println("error"); end
end
module M42
g(x::AbstractVector{<:Integer})=1; g(x)=2
try; println(g("a")); catch; println("error"); end
end
module M43
g(x::UnitRange{<:Integer})=1; g(x)=2
try; println(g(1)); catch; println("error"); end
end
module M44
g(x::UnitRange{<:Integer})=1; g(x)=2
try; println(g(1:2)); catch; println("error"); end
end
module M45
g(x::AbstractUnitRange{<:Integer})=1; g(x::AbstractRange)=3; g(x)=2
try; println(g(1)); catch; println("error"); end
end
module M46
g(x::AbstractUnitRange{<:Integer})=1; g(x::AbstractRange)=3; g(x)=2
try; println(g(1:2)); catch; println("error"); end
end
module M47
g(x::T,y::T) where {T<:Real}=1; g(x::Real,y::Real)=2; g(x,y)=3
try; println(g(1,2)); catch; println("error"); end
end
module M48
g(x::T,y::T) where {T<:Real}=1; g(x::Real,y::Real)=2; g(x,y)=3
try; println(g(1,2.0)); catch; println("error"); end
end
module M49
g(x::T,y::T) where {T<:Real}=1; g(x::Real,y::Real)=2; g(x,y)=3
try; println(g(1,"a")); catch; println("error"); end
end
module M50
g(x::Tuple{T,Vararg{T}}) where T=1; g(x)=2
try; println(g((1,2))); catch; println("error"); end
end
module M51
g(x::Tuple{T,Vararg{T}}) where T=1; g(x)=2
try; println(g((1,2.0))); catch; println("error"); end
end
module M52
g(x::Tuple{T,Vararg{T}}) where T=1; g(x)=2
try; println(g(1)); catch; println("error"); end
end
module M53
g(x::Tuple{Any,Vararg{Any}})=1; g(x::Tuple{})=2
try; println(g((1,2))); catch; println("error"); end
end
module M54
g(x::Tuple{Any,Vararg{Any}})=1; g(x::Tuple{})=2
try; println(g(())); catch; println("error"); end
end
module M55
g(f,x::Tuple{Any,Any,Vararg{Any}})=1; g(f,x::Tuple)=2
try; println(g(+,(1,2))); catch; println("error"); end
end
module M56
g(f,x::Tuple{Any,Any,Vararg{Any}})=1; g(f,x::Tuple)=2
try; println(g(+,(1,))); catch; println("error"); end
end
module M57
g(x::Type{T},y::T) where T=1; g(x::Type,y)=2
try; println(g(Int,1)); catch; println("error"); end
end
module M58
g(x::Type{T},y::T) where T=1; g(x::Type,y)=2
try; println(g(Int,2.0)); catch; println("error"); end
end
module M59
g(::Type{T},x::T) where {T<:Number}=1; g(::Type{T},x::Number) where {T<:Number}=2
try; println(g(Int,1)); catch; println("error"); end
end
module M60
g(::Type{T},x::T) where {T<:Number}=1; g(::Type{T},x::Number) where {T<:Number}=2
try; println(g(Int,2.0)); catch; println("error"); end
end
module M61
g(::Type{T},x::T) where {T<:Number}=1; g(::Type{T},x::Number) where {T<:Number}=2
try; println(g(Float64,1)); catch; println("error"); end
end
module M62
g(::Type{Union{}},a...)=0; g(::Type{T},x::T) where {T}=1; g(::Type{T},x) where {T}=2
try; println(g(Int,1)); catch; println("error"); end
end
module M63
g(::Type{Union{}},a...)=0; g(::Type{T},x::T) where {T}=1; g(::Type{T},x) where {T}=2
try; println(g(Int,2.0)); catch; println("error"); end
end
module M64
g(::Type{Union{}},a...)=0; g(::Type{<:Tuple})=1; g(::Type)=2; g(x)=g(typeof(x))
try; println(g(Int)); catch; println("error"); end
end
module M65
g(::Type{Union{}},a...)=0; g(::Type{<:Tuple})=1; g(::Type)=2; g(x)=g(typeof(x))
try; println(g((1,2))); catch; println("error"); end
end
module M66
g(::Type{Union{}},a...)=0; g(::Type{<:Tuple})=1; g(::Type)=2; g(x)=g(typeof(x))
try; println(g(1)); catch; println("error"); end
end
module M67
g(::Type{<:NamedTuple})=1; g(::Type)=2
try; println(g(Int)); catch; println("error"); end
end
module M68
g(::Type{<:NamedTuple})=1; g(::Type)=2
try; println(g(typeof((a=1,)))); catch; println("error"); end
end
module M69
g(::Type{<:NamedTuple})=1; g(::Type{<:Tuple})=2; g(::Type{<:AbstractArray{T}}) where T=3; g(::Type)=4
try; println(g(Int)); catch; println("error"); end
end
module M70
g(::Type{<:NamedTuple})=1; g(::Type{<:Tuple})=2; g(::Type{<:AbstractArray{T}}) where T=3; g(::Type)=4
try; println(g(typeof((a=1,)))); catch; println("error"); end
end
module M71
g(::Type{<:NamedTuple})=1; g(::Type{<:Tuple})=2; g(::Type{<:AbstractArray{T}}) where T=3; g(::Type)=4
try; println(g(Tuple{Int})); catch; println("error"); end
end
module M72
g(::Type{<:NamedTuple})=1; g(::Type{<:Tuple})=2; g(::Type{<:AbstractArray{T}}) where T=3; g(::Type)=4
try; println(g(UnitRange{Int})); catch; println("error"); end
end
module M73
g(::Type{Tuple{A}}) where A=1; g(::Type{<:Tuple})=2; g(::Type)=3
try; println(g(Int)); catch; println("error"); end
end
module M74
g(::Type{Tuple{A}}) where A=1; g(::Type{<:Tuple})=2; g(::Type)=3
try; println(g(Tuple{Int})); catch; println("error"); end
end
module M75
g(::Type{Tuple{A}}) where A=1; g(::Type{<:Tuple})=2; g(::Type)=3
try; println(g(Tuple{Int,Int})); catch; println("error"); end
end
module M76
g(::Type{T},x::AbstractFloat) where {T<:Integer}=1; g(::Type{T},x) where {T}=2; g(::Type{Bool},x::AbstractFloat)=3
try; println(g(Int,1.0)); catch; println("error"); end
end
module M77
g(::Type{T},x::AbstractFloat) where {T<:Integer}=1; g(::Type{T},x) where {T}=2; g(::Type{Bool},x::AbstractFloat)=3
try; println(g(Int,1)); catch; println("error"); end
end
module M78
g(::Type{T},x::AbstractFloat) where {T<:Integer}=1; g(::Type{T},x) where {T}=2; g(::Type{Bool},x::AbstractFloat)=3
try; println(g(Bool,1.0)); catch; println("error"); end
end
module M79
g(::Type{T},x::AbstractFloat) where {T<:Integer}=1; g(::Type{T},x) where {T}=2; g(::Type{Bool},x::AbstractFloat)=3
try; println(g(Float64,1.0)); catch; println("error"); end
end
module M80
g(x::Number,y::T) where {T<:Integer}=1; g(x::T,y::Number) where {T<:AbstractFloat}=2; g(x,y)=3
try; println(g(1,1)); catch; println("error"); end
end
module M81
g(x::Number,y::T) where {T<:Integer}=1; g(x::T,y::Number) where {T<:AbstractFloat}=2; g(x,y)=3
try; println(g(1.0,1.0)); catch; println("error"); end
end
module M82
g(x::Number,y::T) where {T<:Integer}=1; g(x::T,y::Number) where {T<:AbstractFloat}=2; g(x,y)=3
try; println(g(1,1.0)); catch; println("error"); end
end
module M83
g(x::Number,y::T) where {T<:Integer}=1; g(x::T,y::Number) where {T<:AbstractFloat}=2; g(x,y)=3
try; println(g(:a,1)); catch; println("error"); end
end
module M84
g(::Type{Union{T,Nothing}}) where T=1; g(::Type)=2
try; println(g(Int)); catch; println("error"); end
end
module M85
g(::Type{Union{T,Nothing}}) where T=1; g(::Type)=2
try; println(g(Union{Int,Nothing})); catch; println("error"); end
end
module M86
g(x::Some{T}) where T=1; g(x)=2
try; println(g(1)); catch; println("error"); end
end
module M87
g(::Type{Any},x)=1; g(::Type{T},x::T) where T=2; g(::Type{T},x) where T=3
try; println(g(Any,1)); catch; println("error"); end
end
module M88
g(::Type{Any},x)=1; g(::Type{T},x::T) where T=2; g(::Type{T},x) where T=3
try; println(g(Int,1)); catch; println("error"); end
end
module M89
g(::Type{Any},x)=1; g(::Type{T},x::T) where T=2; g(::Type{T},x) where T=3
try; println(g(Int,1.0)); catch; println("error"); end
end
module M90
g(a::AbstractString,b::AbstractString)=1; g(a::T,b::T) where T=2; g(a,b)=3
try; println(g("a","b")); catch; println("error"); end
end
module M91
g(a::AbstractString,b::AbstractString)=1; g(a::T,b::T) where T=2; g(a,b)=3
try; println(g(1,2)); catch; println("error"); end
end
module M92
g(a::AbstractString,b::AbstractString)=1; g(a::T,b::T) where T=2; g(a,b)=3
try; println(g(1,2.0)); catch; println("error"); end
end