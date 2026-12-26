# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0093 is one program asking for all.
# which on the original calls selected reducedim.jl:1011.

# base/essentials.jl:1531
struct Missing end

# base/essentials.jl:1540
const missing = Missing()

# base/essentials.jl:1549
ismissing(x) = x === missing

# base/anyall.jl:204-220
# In Main, @_terminates_locally_meta → Base.@_terminates_locally_meta.
for ItrT = (Tuple,Any)
    # define a generic method and a specialized version for `Tuple`,
    # whose method bodies are identical, while giving better effects to the later
    @eval function _all(f, itr::$ItrT, ::Colon)
        $(ItrT === Tuple ? :(Base.@_terminates_locally_meta) : :nothing)
        anymissing = false
        for x in itr
            v = f(x)
            if ismissing(v)
                anymissing = true
            else
                v || return false
            end
        end
        return anymissing ? missing : true
    end
end

# base/reducedim.jl:1011
all(f, a::AbstractArray; dims::D=:) where D = _all(f, a, dims)

# Calls
println(all(x -> x < 1, 1:0))
println(all(x -> x < 1, 1:1))
println(all(x -> x < 1, -2:2))
println(all(x -> x < 1, 0:5))
println(all(x -> x < 1, 4:9))
println(all(x -> x < 1, -5:-2))
