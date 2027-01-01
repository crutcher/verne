# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/bool.jl:6-6
promote_rule(::Type{Bool}, ::Type{T}) where {T<:Number} = T

#@ base/bool.jl:8-8
typemin(::Type{Bool}) = false

#@ base/bool.jl:9-9
typemax(::Type{Bool}) = true

#@ base/bool.jl:13-13
(~)(x::Bool) = !x

#@ base/bool.jl:14-14
(&)(x::Bool, y::Bool) = and_int(x, y)

#@ base/bool.jl:15-15
(|)(x::Bool, y::Bool) = or_int(x, y)

#@ base/bool.jl:49-49
xor(x::Bool, y::Bool) = (x != y)

#@ base/bool.jl:83-83
nand(x...) = ~(&)(x...)

#@ base/bool.jl:121-121
nor(x...) = ~(|)(x...)

#@ base/bool.jl:123-123
>>(x::Bool, c::UInt) = Int(x) >> c

#@ base/bool.jl:124-124
<<(x::Bool, c::UInt) = Int(x) << c

#@ base/bool.jl:125-125
>>>(x::Bool, c::UInt) = Int(x) >>> c

#@ base/bool.jl:127-127
signbit(x::Bool) = false

#@ base/bool.jl:128-128
sign(x::Bool) = x

#@ base/bool.jl:129-129
abs(x::Bool) = x

#@ base/bool.jl:130-130
abs2(x::Bool) = x

#@ base/bool.jl:131-131
iszero(x::Bool) = !x

#@ base/bool.jl:132-132
isone(x::Bool) = x

#@ base/bool.jl:133-133
ispositive(x::Bool) = x # could use fallback once #21712 is resolved

#@ base/bool.jl:135-135
<(x::Bool, y::Bool) = y&!x

#@ base/bool.jl:136-136
<=(x::Bool, y::Bool) = y|!x

#@ base/bool.jl:140-140
+(x::Bool)  =    Int(x)

#@ base/bool.jl:141-141
+%(x::Bool) =    Int(x)

#@ base/bool.jl:142-142
-(x::Bool)  = -%(Int(x))

#@ base/bool.jl:143-143
-%(x::Bool) = -%(Int(x))

#@ base/bool.jl:145-145
+(x::Bool, y::Bool) = Int(x) +% Int(y)

#@ base/bool.jl:146-146
-(x::Bool, y::Bool) = Int(x) -% Int(y)

#@ base/bool.jl:147-147
+%(x::Bool, y::Bool) = Int(x) +% Int(y)

#@ base/bool.jl:148-148
-%(x::Bool, y::Bool) = Int(x) -% Int(y)

#@ base/bool.jl:149-149
*(x::Bool, y::Bool) = x & y

#@ base/bool.jl:150-150
*%(x::Bool, y::Bool) = x & y

#@ base/bool.jl:151-151
^(x::Bool, y::Bool) = x | !y

#@ base/bool.jl:152-152
^(x::Integer, y::Bool) = ifelse(y, x, one(x))

#@ base/bool.jl:155-157
function +(x::Bool, y::T)::promote_type(Bool,T) where T<:AbstractFloat
    return ifelse(x, oneunit(y) + y, y)
end

#@ base/bool.jl:158-158
+(y::AbstractFloat, x::Bool) = x + y

#@ base/bool.jl:161-163
function *(x::Bool, y::T)::promote_type(Bool,T) where T<:AbstractFloat
    return ifelse(x, y, copysign(zero(y), y))
end

#@ base/bool.jl:164-164
*(y::AbstractFloat, x::Bool) = x * y

#@ base/bool.jl:166-166
div(x::Bool, y::Bool) = y ? x : throw(DivideError())

#@ base/bool.jl:167-167
rem(x::Bool, y::Bool) = y ? false : throw(DivideError())

#@ base/bool.jl:168-168
mod(x::Bool, y::Bool) = rem(x,y)

#@ base/bool.jl:170-170
Bool(x::Real) = x==0 ? false : x==1 ? true : throw(InexactError(:Bool, Bool, x))
