# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/ordering.jl:29-29
abstract type Ordering end

#@ base/ordering.jl:31-31
struct ForwardOrdering <: Ordering end

#@ base/ordering.jl:42-44
struct ReverseOrdering{Fwd<:Ordering} <: Ordering
    fwd::Fwd
end

#@ base/ordering.jl:46-46
ReverseOrdering(rev::ReverseOrdering) = rev.fwd

#@ base/ordering.jl:47-47
ReverseOrdering(fwd::Fwd) where {Fwd} = ReverseOrdering{Fwd}(fwd)

#@ base/ordering.jl:48-48
ReverseOrdering() = ReverseOrdering(ForwardOrdering())

#@ base/ordering.jl:56-56
reverse(o::Ordering) = ReverseOrdering(o)

#@ base/ordering.jl:58-58
const DirectOrdering = Union{ForwardOrdering,ReverseOrdering{ForwardOrdering}}

#@ base/ordering.jl:65-65
const Forward = ForwardOrdering()

#@ base/ordering.jl:72-72
const Reverse = ReverseOrdering()

#@ base/ordering.jl:80-83
struct By{T, O} <: Ordering
    by::T
    order::O
end

#@ base/ordering.jl:86-86
By(by) = By(by, Forward)

#@ base/ordering.jl:94-96
struct Lt{T} <: Ordering
    lt::T
end

#@ base/ordering.jl:105-108
struct Perm{O<:Ordering,V<:AbstractVector} <: Ordering
    order::O
    data::V
end

#@ base/ordering.jl:110-110
ReverseOrdering(by::By) = By(by.by, ReverseOrdering(by.order))

#@ base/ordering.jl:111-111
ReverseOrdering(perm::Perm) = Perm(ReverseOrdering(perm.order), perm.data)

#@ base/ordering.jl:118-118
lt(o::ForwardOrdering,       a, b) = isless(a,b)

#@ base/ordering.jl:119-119
lt(o::ReverseOrdering,       a, b) = lt(o.fwd,b,a)

#@ base/ordering.jl:120-120
lt(o::By,                    a, b) = lt(o.order,o.by(a),o.by(b))

#@ base/ordering.jl:121-121
lt(o::Lt,                    a, b) = o.lt(a,b)

#@ base/ordering.jl:123-127
@propagate_inbounds function lt(p::Perm, a::Integer, b::Integer)
    da = p.data[a]
    db = p.data[b]
    (lt(p.order, da, db)::Bool) | (!(lt(p.order, db, da)::Bool) & (a < b))
end

#@ base/ordering.jl:130-130
_ord(lt::typeof(isless), by, order::Ordering)                         = _by(by, order)

#@ base/ordering.jl:131-131
_ord(lt::typeof(isless), by, order::ForwardOrdering)                  = _by(by, order)  # disambiguation

#@ base/ordering.jl:132-132
_ord(lt::typeof(isless), by, order::ReverseOrdering{ForwardOrdering}) = _by(by, order)  # disambiguation

#@ base/ordering.jl:133-133
_ord(lt,                 by, order::ForwardOrdering)                  = _by(by, Lt(lt))

#@ base/ordering.jl:134-134
_ord(lt,                 by, order::ReverseOrdering{ForwardOrdering}) = reverse(_by(by, Lt(lt)))

#@ base/ordering.jl:135-135
_ord(lt,                 by, order::Ordering) = error("Passing both lt= and order= arguments is ambiguous; please pass order=Forward or order=Reverse (or leave default)")

#@ base/ordering.jl:136-136
_by(by, order::Ordering) = By(by, order)

#@ base/ordering.jl:137-137
_by(::typeof(identity), order::Ordering) = order

#@ base/ordering.jl:155-155
ord(lt, by, rev::Nothing, order::Ordering=Forward) = _ord(lt, by, order)

#@ base/ordering.jl:157-160
function ord(lt, by, rev::Bool, order::Ordering=Forward)
    o = _ord(lt, by, order)
    return rev ? ReverseOrdering(o) : o
end
