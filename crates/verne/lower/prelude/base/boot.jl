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
