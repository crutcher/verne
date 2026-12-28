# Check the public R1 and R2 rows, in file order. A fits question first
# computes an environment, then uses subtype for the Boolean answer.
@assert VERSION == v"1.14.0-rc1"
include(joinpath(only(ARGS),"tools","questions.jl"))
same(::Type{Tuple{U,U}}) where U = U
realpair(::Type{Tuple{U,U}}) where U<:Real = U
function audit()
    rows = readlines(joinpath(only(ARGS),"tools","flood-pairs.tsv"))
    cases = readlines(joinpath(@__DIR__,"witnesses.tsv"))[2:end]
    marked = findall(r -> occursin(r"\tR[12] ", r),rows)
    @assert length(cases) == length(marked) == 30
    counts = zeros(Int,3)
    for (i, row) in zip(marked,cases)
        n, kind, text = split(row,'\t')
        @assert string(i) == n
        op, answer, other, left, right, tag = split(rows[i],'\t')
        w = eval(Meta.parse(text))
        A = eval(Meta.parse(left))
        C = eval(Meta.parse(right))
        if op == "fits"
            ccall(:jl_type_intersection_with_env, Any, (Any,Any), A,C)
        else
            @assert op == "<:"
        end
        @assert string(A <: C) == answer && string(!(A <: C)) == other
        if startswith(tag,"R1 ")
            @assert A <: C && w isa A && !(w isa C)
            counts[1] += 1
        elseif kind != "argument"
            @assert !(A <: C) && A <: w && w <: C
            counts[2] += 1
        else
            @assert i in (290,297) && op == "fits" && occursin("no value lies outside",tag)
            P = A.parameters[1].T
            @assert P === w
            f = i == 290 ? same : realpair
            @assert Tuple{Core.Typeof(P)} === A
            @assert P isa A.parameters[1] && !((P,) isa A)
            @assert !(A <: C) && !applicable(f,P)
            rejected = try
                f(P)
                false
            catch e
                e isa MethodError && e.f === f || rethrow()
                true
            end
            @assert rejected
            @assert (1,1) isa P && (true,true) isa P && !((1,true) isa P)
            @assert Questions.by_values(A,C,Questions.pieces(A,C)) === false
            println(i," no match, fixed product impossible, sample classification false")
            counts[3] += 1
        end
    end
    @assert counts == [10,18,2]
    println(counts," membership, transitivity, disputed")
end
audit()

# Check a separate family of intersections used when printing aliases.
# A single arm contributes to each nonempty answer.
function aliases()
    for a in (Int8,UInt8,Int16,Int32,Int64,UInt32,UInt64), b in (Float16,Float32,Float64,Bool,Char)
        u = Union{Vector{a},Matrix{b}}
        for (target,ty,t) in ((AbstractMatrix,Matrix{b},b),(AbstractVector,Vector{a},a))
            result, bindings = Base.typeintersect_env(u, Base.unbounded_typealias(target))
            @assert result == ty && length(bindings) == 1 && bindings[1] === t
        end
    end
    println("35 mixed unions, 70 nonempty reference intersections")
end
aliases()
