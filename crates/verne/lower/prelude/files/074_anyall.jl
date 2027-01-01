# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/anyall.jl:41-41
any(itr) = any(identity, itr)

#@ base/anyall.jl:80-80
all(itr) = all(identity, itr)

#@ base/anyall.jl:115-115
any(f, itr) = _any(f, itr, :)

#@ base/anyall.jl:117-133 made 120
function _any(f, itr::Tuple, ::Colon)
    @_terminates_locally_meta
    anymissing = false
    for x = itr
        v = f(x)
        if ismissing(v)
            anymissing = true
        else
            v && return true
        end
    end
    return if anymissing
            missing
        else
            false
        end
end

#@ base/anyall.jl:117-133 made 120
function _any(f, itr::Any, ::Colon)
    nothing
    anymissing = false
    for x = itr
        v = f(x)
        if ismissing(v)
            anymissing = true
        else
            v && return true
        end
    end
    return if anymissing
            missing
        else
            false
        end
end

#@ base/anyall.jl:137-147
function _any(::typeof(identity), itr::Tuple{Vararg{Bool}}, ::Colon)
    @_terminates_locally_meta
    r = false
    for i in eachindex(itr)
        # Avoid bounds checking to help vectorization. Use `getfield` directly,
        # instead of `@inbounds itr[i]`, for better effects.
        v = getfield(itr, i, false)
        r |= v
    end
    r
end

#@ base/anyall.jl:152-157
function any(f, itr::Tuple)
    if itr isa NTuple || length(itr) > 32
        return _any(f, itr, :)
    end
    _any_tuple(f, false, itr...)
end

#@ base/anyall.jl:159-167
@inline function _any_tuple(f, anymissing::Bool, x, rest...)
    v = f(x)
    if ismissing(v)
        anymissing = true
    elseif v
        return true
    end
    return _any_tuple(f, anymissing, rest...)
end

#@ base/anyall.jl:168-168
@inline _any_tuple(_, anymissing::Bool) = anymissing ? missing : false

#@ base/anyall.jl:202-202
all(f, itr) = _all(f, itr, :)

#@ base/anyall.jl:204-220 made 207
function _all(f, itr::Tuple, ::Colon)
    @_terminates_locally_meta
    anymissing = false
    for x = itr
        v = f(x)
        if ismissing(v)
            anymissing = true
        else
            v || return false
        end
    end
    return if anymissing
            missing
        else
            true
        end
end

#@ base/anyall.jl:204-220 made 207
function _all(f, itr::Any, ::Colon)
    nothing
    anymissing = false
    for x = itr
        v = f(x)
        if ismissing(v)
            anymissing = true
        else
            v || return false
        end
    end
    return if anymissing
            missing
        else
            true
        end
end

#@ base/anyall.jl:224-234
function _all(::typeof(identity), itr::Tuple{Vararg{Bool}}, ::Colon)
    @_terminates_locally_meta
    r = true
    for i in eachindex(itr)
        # Avoid bounds checking to help vectorization. Use `getfield` directly,
        # instead of `@inbounds itr[i]`, for better effects.
        v = getfield(itr, i, false)
        r &= v
    end
    r
end

#@ base/anyall.jl:238-243
function all(f, itr::Tuple)
    if itr isa NTuple || length(itr) > 32
        return _all(f, itr, :)
    end
    _all_tuple(f, false, itr...)
end

#@ base/anyall.jl:245-256
@inline function _all_tuple(f, anymissing::Bool, x, rest...)
    v = f(x)
    if ismissing(v)
        anymissing = true
    # this syntax allows throwing a TypeError for non-Bool, for consistency with any
    elseif v
        nothing
    else
        return false
    end
    return _all_tuple(f, anymissing, rest...)
end

#@ base/anyall.jl:257-257
@inline _all_tuple(_, anymissing::Bool) = anymissing ? missing : true
