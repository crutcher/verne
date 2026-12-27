# A plan is a row of quotas, one per tag. Merge grants within a
# signature. Keep alternatives from different signatures separate.
const many = typemax(Int)
grant(x,y) = x == many || y == many ? many : x+y
fits(w,right) = any(q -> all(w .<= q),right)
function separate(left, right)
    d = maximum((k for q in right for k in q if k != many); init=0)
    for p in left
        w = replace(p, many => d+1)
        fits(w,right) || return w
    end
    nothing
end

# Only plain nominal bounds. Use the stored parent links for those.
function under(tag, bound)
    for b in Base.uniontypes(bound)
        @assert b isa DataType && isempty(b.parameters)
        x = tag
        while x !== b && x !== Any
            x = supertype(x)
        end
        x === b && return true
    end
    false
end

# One homogeneous tail. Binders must be independent, covariant and
# local to this tail. Never count the same binder twice.
function plans(sig, tags, prefix=())
    sig isa Union && return vcat([plans(s,tags,prefix) for s in Base.uniontypes(sig)]...)
    vars = TypeVar[]
    while sig isa UnionAll
        push!(vars,sig.var)
        sig = sig.body
    end
    ps = sig.parameters
    @assert Tuple(ps[1:end-1]) === prefix
    v = ps[end]
    @assert v isa Core.TypeofVararg && !isdefined(v,:N)
    terms = Base.uniontypes(v.T)
    @assert all(x -> count(y -> y === x,terms)==1, vars)
    @assert all(x -> x isa DataType || any(y -> y === x,vars), terms)
    rows = [[any(x -> x isa DataType && under(t,x),terms) ? many : 0 for t in tags]]
    for x in vars
        @assert x.lb === Union{} || isconcretetype(x.lb) && under(x.lb,x.ub)
        choices = [zeros(Int,length(tags))] # unused, even for an empty upper bound
        for (i,t) in pairs(tags)
            under(t,x.ub) || continue
            a = zeros(Int,length(tags))
            a[i] = x.lb === Union{} || x.lb === t ? many : 1
            push!(choices,a)
        end
        rows = unique([grant.(r,a) for r in rows for a in choices])
    end
    rows
end

function compare(label,X,Y,tags)
    w = separate(plans(X,tags),plans(Y,tags))
    println(label, "   model ", isnothing(w), "   rc2 ", X <: Y,
            isnothing(w) ? "" : "   counts $w on $tags")
    w
end

@assert VERSION == v"1.14.0-rc2"
suite = readlines(joinpath(Sys.BINDIR,"../share/julia/test/subtype.jl"))
# Clip for membership only. The original tuple still has fixed length.
let test = Meta.parse(join(suite[1587:1597],"\n")).args[end].args[end]
    X,Y = eval.(test.args)
    tags = [Int64,Float64]
    w = [count(==(t),X.parameters) for t in tags]
    r = plans(Y,tags)
    @assert sum(w) == length(X.parameters) && all(k -> k in (0,many),Iterators.flatten(r))
    @assert fits(w,r) == fits(min.(w,1),r) == (X <: Y) == false
    println("subtype.jl:1587   ",w," and ",min.(w,1)," both rejected")
end
# Read both operands of two shipped tests. In the second, overestimate
# each possible left singleton by its entire cone. The right has no
# binders and includes the whole cone, so a yes still settles inclusion.
for line in (3463,3465)
    test = Meta.parse(join(suite[line:line+1],"\n")).args[end]
    @assert test.head === :<:
    X,Y = eval.(test.args)
    @assert isnothing(compare("subtype.jl:$line",X,Y,Base.uniontypes(X.var.ub)))
end

# The correction to #540 and the independent attack on its two-copy rule.
let U=Union{Int,Float64}
    Y = Tuple{Vararg{Union{Int,T}}} where Int<:T<:U
    @assert compare("#540",Tuple{Vararg{U}},Y,[Int,Float64]) == [2,2]
end
let U=Union{Int8,Int16,Int32}, a=Int8(1), b=Int16(1), c=Int32(1)
    O = Tuple{Vararg{Union{T,S}}} where {T<:U,S<:U}
    w = compare("two free choices",Tuple{Vararg{U}},O,[Int8,Int16,Int32])
    @assert w == [1,1,1] && (a,b,c) isa Tuple{Vararg{U}}
    println("X == O, three tags in X/O   ", (Tuple{Vararg{U}} == O, (a,b,c) isa Tuple{Vararg{U}}, (a,b,c) isa O))
    Y = Tuple{Vararg{Union{T,S}}} where {Int8<:T<:U,Int16<:S<:U}
    @assert compare("two lower bounds",Tuple{Vararg{Int32}},Y,[Int32]) == [3]
    # Try to break the original k+1 cutoff. Keep input order fixed.
    tags = [Int8,Int16,Int32]
    word(p) = Tuple(zero(t) for (t,n) in zip(tags,p) for _ in 1:n)
    for (name,s) in (("O",O),("Y",Y))
        r = plans(s,tags)
        rows = vec(collect(Iterators.product(0:4,0:4,0:4)))
        bad = [p for p in rows if fits(collect(p),r) != isa(word(p),s)]
        cuts = [p for p in rows if isa(word(p),s) != isa(word(min.(p,3)),s)]
        println(name, "   ", length(rows), " rows   clipping changes ", length(cuts),
                "   model differences ", length(bad), " ", join(bad," "))
    end
    W = Tuple{Union{T,S},Vararg{Union{T,S}}} where {Int8<:T<:U,Int16<:S<:U}
    Z = Tuple{Union{Nothing,T,S},Vararg{Union{T,S}}} where {Int8<:T<:U,Int16<:S<:U}
    println("W <: Z, double fits W/Z, triple fits Y/W/Z   ",
            (W <: Z, (c,c) isa W, (c,c) isa Z, (c,c,c) isa Y, (c,c,c) isa W, (c,c,c) isa Z))
end

# Only use the type class to supply two actual values. Their different
# runtime tags suffice to refute a universal claim about arguments.
let L=Tuple{T} where T, R=Tuple{Any}
    @assert L == R && L isa Type{R} && R isa Type{R} && typeof(L) !== typeof(R)
    for f in (vcat,hcat)
        K = Tuple{typeof(f),Core.TypeEgal{L},Core.TypeEgal{R}}
        A = Tuple{typeof(f),Vararg{Type{R}}}
        m = which(f,(Type{R},Type{R}))
        exact = which(f,(Core.TypeEgal{L},Core.TypeEgal{R}))
        r = plans(m.sig,[typeof(L),typeof(R)],(typeof(f),))
        @assert separate([[many,many]],r) == [1,1]
        println(f, "   K <: A, A <: method, K <: method   ", (K <: A,A <: m.sig,K <: m.sig),
                "   class/exact lines ", (m.line,exact.line))
    end
    println("vcat RR/LL/LR   ", (typeof(vcat(R,R)),typeof(vcat(L,L)),typeof(vcat(L,R))))
end

# Check the actual intersection primitive named in test/subtype.jl:16.
let A=Tuple{Ref,Vararg{Any}}, B=Tuple{Vararg{Union{Z,Ref,Nothing}}} where Z<:Union{Ref,Nothing}
    I = ccall(:jl_intersect_types, Any, (Any,Any), A,B)
    println("subtype.jl:1089   B <: I, empty tuple in B/I/A   ", (B <: I, () isa B, () isa I, () isa A))
end
