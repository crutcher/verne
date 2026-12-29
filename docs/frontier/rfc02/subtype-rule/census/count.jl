# Count every syntactic mention as a cross-check. Separately compute an
# upper bound on simultaneous uses, truncated at two. Consecutive slots add,
# alternatives take the maximum. Each bound is a separate count.
struct Uses
    mentions::Int
    slots::Int
    other::Int
    invariant::Bool
end
const ZERO = Uses(0,0,0,false)
combine(a,b; parallel=false) =
    Uses(a.mentions + b.mentions, parallel ? max(a.slots,b.slots) : min(2,a.slots+b.slots),
         max(a.other,b.other), a.invariant || b.invariant)
separate(a) = Uses(a.mentions,0,max(a.slots,a.other),a.invariant)
repeatable(a,n) = Uses(a.mentions, min(2,n*a.slots), a.other, a.invariant)

# Also visit binders nested in bounds and in invariant positions. A nested
# binder starts its own count. The enclosing variable keeps its own scope.
function walk(f, @nospecialize(x), v=nothing, inv=false)
    child(@nospecialize(y), flag=inv) = walk(f,y,v,flag)
    if x isa TypeVar
        return x === v ? Uses(1,inv ? 0 : 1,0,inv) : ZERO
    elseif x isa Union
        return combine(child(x.a),child(x.b); parallel=true)
    elseif x isa UnionAll
        if v === nothing
            f(x.var, walk(f,x.body,x.var))
        end
        bounds = combine(separate(child(x.var.lb)),separate(child(x.var.ub)))
        return x.var === v ? bounds : combine(bounds,child(x.body))
    elseif x isa Core.TypeofVararg
        !isdefined(x,:T) && return ZERO
        elem = child(x.T)
        !isdefined(x,:N) && return repeatable(elem,2)
        n = x.N isa Int ? min(2,x.N) : 2
        return combine(repeatable(elem,n),child(x.N,true))
    elseif x isa Core.TypeEq || x isa Core.TypeEgal
        return child(x.T,true)
    elseif x isa DataType
        result = ZERO
        for p in x.parameters
            result = combine(result,child(p,inv || x.name !== Tuple.name))
        end
        return result
    end
    # Value parameters and bottom have no bound variables.
    ZERO
end

function count_method(@nospecialize(sig))
    counts = zeros(Int,7)
    walk(sig) do v, u
        counts[1] += 1
        many = max(u.slots,u.other) >= 2
        counts[2] += many && !u.invariant
        if v.lb !== Union{}
            counts[3] += 1
            counts[4] += u.mentions >= 2
            counts[5] += many
            counts[6] += many && u.invariant
            counts[7] += many && !u.invariant
        end
    end
    counts
end

# A single written occurrence can be repeated. Two written ones can be
# alternatives. An invariant position still matters on a skipped branch.
@assert count_method(Tuple{Vararg{T}} where T>:Integer)[3:7] == [1,0,1,0,1]
@assert count_method(Tuple{Union{T,Tuple{T}}} where T>:Integer)[7] == 0
@assert count_method(Tuple{T,T,Union{Ref{T},Int}} where T>:Integer)[6:7] == [1,0]
@assert count_method(Tuple{T,T} where {S,T>:S})[7] == 1
