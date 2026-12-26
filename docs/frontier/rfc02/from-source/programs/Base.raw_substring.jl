# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0960 is one program asking for Base.raw_substring.
# which on the original calls selected strings/substring.jl:86.

# base/strings/substring.jl:71-106
struct SubString{T<:AbstractString} <: AbstractString
    string::T
    offset::Int
    ncodeunits::Int

    function SubString{T}(s::T, i::Int, j::Int) where T<:AbstractString
        i ≤ j || return new(s, 0, 0)
        @boundscheck begin
            checkbounds(s, i:j)
            @inbounds isvalid(s, i) || string_index_err(s, i)
            @inbounds isvalid(s, j) || string_index_err(s, j)
        end
        return new(s, i-1, nextind(s,j)-i)
    end

    global function raw_substring(s::T, first_index::Int, n_codeunits::Int) where {T <: AbstractString}
        @boundscheck if n_codeunits < 0 || first_index < 1 || (n_codeunits > ncodeunits(s) - first_index + 1)
            throw(BoundsError(s, first_index:(first_index+n_codeunits-1)))
        end
        new{T}(s, first_index - 1, n_codeunits)
    end

    global function raw_substring(s::SubString{T}, first_index::Int, n_codeunits::Int) where {T <: AbstractString}
        @boundscheck if n_codeunits < 0 || first_index < 1 || (n_codeunits > ncodeunits(s) - first_index + 1)
            throw(BoundsError(s, first_index:(first_index+n_codeunits-1)))
        end
        new{T}(s.string, first_index + s.offset - 1, n_codeunits)
    end

    # Unlike the un-parameterized SubString constructor, this function must allow creating
    # e.g. a SubString{SubString{String}}, as this type is what the user may have explicitly
    # requested.
    function SubString{T}(s::T) where {T <: AbstractString}
        new{T}(s, 0, ncodeunits(s))
    end
end

# Calls
v0 = raw_substring("abcd", 1, 2)
println((v0.string, v0.offset, v0.ncodeunits))
v1 = raw_substring("a", 1, 1)
println((v1.string, v1.offset, v1.ncodeunits))
v2 = raw_substring("abc", 2, 2)
println((v2.string, v2.offset, v2.ncodeunits))
v3 = raw_substring("ab", 1, 0)
println((v3.string, v3.offset, v3.ncodeunits))
v4 = raw_substring("π", 1, 2)
println((v4.string, v4.offset, v4.ncodeunits))
