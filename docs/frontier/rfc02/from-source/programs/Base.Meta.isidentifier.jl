# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0467 is one program asking for Base.Meta.isidentifier.
# which on the original calls selected meta.jl:56.

# base/iterators.jl:669-672
struct Rest{I,S}
    itr::I
    st::S
end

# base/iterators.jl:696
rest(itr,state) = Rest(itr,state)

# base/iterators.jl:725-730
function peel(itr)
    y = iterate(itr)
    y === nothing && return y
    val, s = y
    val, rest(itr, s)
end

# base/iterators.jl:732
# In Main, @propagate_inbounds → Base.@propagate_inbounds, iterate → Base.iterate.
Base.@propagate_inbounds Base.iterate(i::Rest, st=i.st) = iterate(i.itr, st)

# base/some.jl:67
isnothing(x) = x === nothing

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

# base/anyall.jl:202
all(f, itr) = _all(f, itr, :)

# base/ctypes.jl:35
const Cint = Int32

# base/meta.jl:48-56
# In Main, Iterators.peel → peel.
function isidentifier(s::AbstractString)
    x = peel(s)
    isnothing(x) && return false
    (s == "true" || s == "false") && return false
    c, rest = x
    is_id_start_char(c) || return false
    return all(is_id_char, rest)
end
isidentifier(s::Symbol) = isidentifier(string(s))

# base/meta.jl:25-26
is_id_start_char(c::AbstractChar) = isvalid(c) && ccall(:jl_id_start_char, Cint, (UInt32,), c) != 0
is_id_char(c::AbstractChar) = isvalid(c) && ccall(:jl_id_char, Cint, (UInt32,), c) != 0

# Calls
println(isidentifier(:x))
println(isidentifier(:+))
println(isidentifier(:!))
println(isidentifier(:*))
println(isidentifier(:sin))
println(isidentifier(:in))
