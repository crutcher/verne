# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0224 is one program asking for round.
# which on the original calls selected floatfuncs.jl:56.

# base/rounding.jl:48
struct RoundingMode{T} end

# base/rounding.jl:56
const RoundNearest = RoundingMode{:Nearest}()

# base/float.jl:3
const IEEEFloat = Union{Float16, Float32, Float64}

# base/floatfuncs.jl:56-79
function round(x::Real, r::RoundingMode=RoundNearest;
               digits::Union{Nothing,Integer}=nothing, sigdigits::Union{Nothing,Integer}=nothing, base::Union{Nothing,Integer}=nothing)
    if digits === nothing
        if sigdigits === nothing
            if base === nothing
                # avoid recursive calls
                throw(MethodError(round, (x,r)))
            else
                round(x,r)
                # or throw(ArgumentError("`round` cannot use `base` argument without `digits` or `sigdigits` arguments."))
            end
        else
            isfinite(x) || return float(x)
            _round_sigdigits(x, r, sigdigits, base === nothing ? 10 : base)
        end
    else
        if sigdigits === nothing
            isfinite(x) || return float(x)
            _round_digits(x, r, digits, base === nothing ? 10 : base)
        else
            throw(ArgumentError("`round` cannot use both `digits` and `sigdigits` arguments."))
        end
    end
end

# base/float.jl:461
# In Main, rint_llvm → Core.Intrinsics.rint_llvm.
round(x::IEEEFloat, ::RoundingMode{:Nearest}) = Core.Intrinsics.rint_llvm(x)

# Calls
println(round(0.0))
println(round(-0.0))
println(round(1.0))
println(round(-1.0))
println(round(0.5))
println(round(-3.25))
println(round(1.0e20))
