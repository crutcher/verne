# The small prelude (#2065): the reference Julia's own text, each block pinned to its lines by the `#@` line
# above it. Checked by tools/typescript/src/prelude.ts --check; see ../README.md.

#@ base/boot.jl:464-468
abstract type Exception end
struct ErrorException <: Exception
    msg::AbstractString
    ErrorException(msg::AbstractString) = new(msg)
end

#@ base/boot.jl:477-479
struct DivideError         <: Exception
    DivideError() = new()
end

#@ base/boot.jl:502-505
struct ConcurrencyViolationError <: Exception
    msg::AbstractString
    ConcurrencyViolationError(msg::AbstractString) = new(msg)
end

#@ base/boot.jl:513-518
struct DomainError <: Exception
    val
    msg::AbstractString
    DomainError(@nospecialize(val)) = (@noinline; new(val, ""))
    DomainError(@nospecialize(val), @nospecialize(msg)) = (@noinline; new(val, msg))
end

#@ base/boot.jl:539-542
struct OverflowError <: Exception
    msg::AbstractString
    OverflowError(msg::AbstractString) = new(msg)
end

#@ base/boot.jl:544-547
struct ArgumentError <: Exception
    msg::AbstractString
    ArgumentError(msg::AbstractString) = new(msg)
end

#@ base/boot.jl:608-608
const Cvoid = Nothing

#@ base/boot.jl:1314-1314
(>:)(@nospecialize(a), @nospecialize(b)) = (b <: a)

# ---- arrays (#2061)

#@ base/boot.jl:751-754
struct UndefInitializer
    UndefInitializer() = new()
end
const undef = UndefInitializer()

#@ base/boot.jl:757-757
(self::Type{GenericMemory{kind,T,addrspace}})(::UndefInitializer, m::Int) where {T,addrspace,kind} = memorynew(self, m)

#@ base/boot.jl:760-760
(self::Type{GenericMemory{kind,T,addrspace}})() where {T,kind,addrspace} = self(undef, 0)

#@ base/boot.jl:763-764
memoryref(mem::GenericMemory) = memoryrefnew(mem)
memoryref(mem::GenericMemory, i::Integer) = memoryrefnew(mem, Int(i), @_boundscheck)

#@ base/boot.jl:816-819
eval(Core, :(function (self::Type{Array{T,1}})(::UndefInitializer, m::Int) where {T}
    mem = fieldtype(fieldtype(self, :ref), :mem)(undef, m)
    return $(Expr(:new, :self, :(memoryref(mem)), :((m,))))
end))

#@ base/boot.jl:835-835
Array{T}(::UndefInitializer, m::Int) where {T} = Array{T, 1}(undef, m)

#@ base/boot.jl:842-842
(self::Type{Array{T, 1}})() where {T} = self(undef, 0)
