# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0092 is one program asking for any.
# which on the original calls selected reducedim.jl:1009.

# base/essentials.jl:1531
struct Missing end

# base/essentials.jl:1540
const missing = Missing()

# base/essentials.jl:1549
ismissing(x) = x === missing

# base/anyall.jl:117-133
# In Main, @_terminates_locally_meta → Base.@_terminates_locally_meta.
for ItrT = (Tuple,Any)
    # define a generic method and a specialized version for `Tuple`,
    # whose method bodies are identical, while giving better effects to the later
    @eval function _any(f, itr::$ItrT, ::Colon)
        $(ItrT === Tuple ? :(Base.@_terminates_locally_meta) : :nothing)
        anymissing = false
        for x in itr
            v = f(x)
            if ismissing(v)
                anymissing = true
            else
                v && return true
            end
        end
        return anymissing ? missing : false
    end
end

# base/reducedim.jl:1009
any(f, a::AbstractArray; dims::D=:) where D = _any(f, a, dims)

# Calls
println(any(x -> x < 1, 1:0))
println(any(x -> x < 1, 1:1))
println(any(x -> x < 1, -2:2))
println(any(x -> x < 1, 0:5))
println(any(x -> x < 1, 4:9))
println(any(x -> x < 1, -5:-2))
