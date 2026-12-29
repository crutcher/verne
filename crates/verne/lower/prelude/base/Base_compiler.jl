# The small prelude (#2065): Julia 1.14.0-rc1's own text, each block pinned to its lines by the `#@` line
# above it. Checked by tools/typescript/src/prelude.ts --check; see ../README.md.

#@ base/Base_compiler.jl:32-35
struct IncludeInto <: Function
    m::Module
    IncludeInto(m::Module) = new(m)
end

#@ base/Base_compiler.jl:52-53
getproperty(x::Module, f::Symbol) = (@inline; getglobal(x, f))
getproperty(x::Type, f::Symbol) = (@inline; getfield(x, f))

#@ base/Base_compiler.jl:56-56
getproperty(x::Tuple, f::Int) = (@inline; getfield(x, f))

#@ base/Base_compiler.jl:59-59
getproperty(x, f::Symbol) = (@inline; getfield(x, f))
