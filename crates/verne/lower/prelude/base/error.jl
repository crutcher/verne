# The small prelude (#2065): Julia 1.14.0-rc1's own text, each block pinned to its lines by the `#@` line
# above it. Checked by tools/typescript/src/prelude.ts --check; see ../README.md.

#@ base/error.jl:47-57
function error(s::Vararg{Any,N}) where {N}
    @noinline
    exc = if s === ()
        ErrorException("")
    elseif s isa Tuple{AbstractString}
        ErrorException(s...)
    else
        ErrorException(Main.Base.string(s...))
    end
    throw(exc)
end
