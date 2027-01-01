# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/set.jl:909-932
function _replace!(new::Callable, res::Union{AbstractDict,AbstractSet},
                   A::Union{AbstractDict,AbstractSet}, count::Int)
    @assert (res isa AbstractDict && A isa AbstractDict ||
             res isa AbstractSet && A isa AbstractSet) "type mismatch"
    count == 0 && return res
    c = 0
    # collect replacements first: A may be res, and a new value may equal a later old one
    repl = Pair{eltype(A),eltype(res)}[]
    for x in A
        y = new(x)
        if x !== y
            push!(repl, x => y)
            c += 1
            c == count && break
        end
    end
    for oldnew in repl
        pop!(res, askey(first(oldnew), res))
    end
    for oldnew in repl
        push!(res, last(oldnew))
    end
    res
end

#@ base/set.jl:936-965
function _replace!(new::Callable, res::AbstractArray, A::AbstractArray, count::Int)
    c = 0
    if count >= length(A) # simpler loop allows for SIMD
        if res === A # for optimization only
            for i in eachindex(A)
                @inbounds Ai = A[i]
                y = new(Ai)
                @inbounds A[i] = y
            end
        else
            for i in eachindex(A)
                @inbounds Ai = A[i]
                y = new(Ai)
                @inbounds res[i] = y
            end
        end
    else
        for i in eachindex(A)
            @inbounds Ai = A[i]
            if c < count
                y = new(Ai)
                @inbounds res[i] = y
                c += (Ai !== y)
            else
                @inbounds res[i] = Ai
            end
        end
    end
    res
end

#@ base/set.jl:1012-1019
function _replace(f::Callable, t::Tuple, count::Int)
    if count == 0 || isempty(t)
        t
    else
        x = f(t[1])
        (x, _replace(f, tail(t), count - !==(x, t[1]))...)
    end
end

#@ base/set.jl:1021-1022
replace(f::Callable, t::Tuple; count::Integer=typemax(Int)) =
    _replace(f, t, check_count(count))

#@ base/set.jl:1024-1032
function _replace(t::Tuple, count::Int, old_new::Tuple{Vararg{Pair}})
    _replace(t, count) do x
        @inline
        for o_n in old_new
            isequal(first(o_n), x) && return last(o_n)
        end
        return x
    end
end

#@ base/set.jl:1034-1035
replace(t::Tuple, old_new::Pair...; count::Integer=typemax(Int)) =
    _replace(t, check_count(count), old_new)
