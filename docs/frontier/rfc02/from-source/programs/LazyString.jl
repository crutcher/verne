# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0939 is one program asking for LazyString.
# which on the original calls selected strings/lazy.jl:42.

# base/strings/lazy.jl:36-43
mutable struct LazyString <: AbstractString
    const parts::Tuple
    const compact::Bool # compact & limited output
    # Created on first access
    @atomic str::Union{String,Nothing}
    global _LazyString(parts, str) = new(parts, false, str)
    LazyString(args...; compact::Bool=false) = new(args, compact, nothing)
end

# Calls
println(LazyString("", 0).parts)
println(LazyString("a", 1).parts)
println(LazyString("é", 2).parts)
println(LazyString("ab cd", 3).parts)
println(LazyString("βγ", 4).parts)
println(LazyString("a\nb", 5).parts)
