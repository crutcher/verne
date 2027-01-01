# Julia's answer to "all methods of f", for every function that it has: does each match carry the whole signature, and which of its variables are
# marked as pinned? `marked` is what Listing.antt says: a mark, or `nothing` where the definition stops. Any Julia 1.14:
#   julia --startup-file=no listing.jl
args(x) = x isa DataType ? x.parameters : x isa Union{Core.TypeEq,Core.TypeEgal} ? Any[x.T] : ()
count_of(v, x) = x isa Core.TypeofVararg && isdefined(x, :N) && x.N === v
bare(v, x) = x === v || (x isa UnionAll ? bare(v, x.body) : x isa Core.TypeofVararg ? count_of(v, x) : any(p -> bare(v, p), args(x)))
anywhere(v, x) = x === v || (x isa Union ? anywhere(v, x.a) || anywhere(v, x.b) :
    x isa UnionAll ? anywhere(v, x.body) || anywhere(v, x.var.ub) || anywhere(v, x.var.lb) :
    x isa Core.TypeofVararg ? isdefined(x, :T) && anywhere(v, x.T) || count_of(v, x) : any(p -> anywhere(v, p), args(x)))
hidden(v, x) = x isa Union ? anywhere(v, x) : x isa UnionAll ? hidden(v, x.body) :
    x isa Core.TypeofVararg ? isdefined(x, :T) && hidden(v, x.T) : any(p -> hidden(v, p), args(x))
slot(v, x) = x isa TypeVar && x !== v ? x.ub : x
function marked(v, sig)
    slots = Base.unwrap_unionall(sig).parameters
    any(x -> bare(v, slot(v, x)), slots) ? true : any(x -> hidden(v, slot(v, x)), slots) ? nothing : false
end

function main()
    world, callees, methods = Base.get_world_counter(), Set{Any}(), 0
    Base.visit(Core.methodtable) do m
        methods += 1
        sig = Base.unwrap_unionall(m.sig)
        f = sig isa DataType && !isempty(sig.parameters) ? sig.parameters[1] : Any
        f isa DataType && isconcretetype(f) && !(f <: Core.Builtin) && push!(callees, f)
    end
    right = wrong = undecided = covered = narrowed = 0
    for f in callees, x in Base._methods_by_ftype(Tuple{f,Vararg{Any}}, -1, world)
        # A method for all arguments covers the query. Another rule answers that.
        x.fully_covers && (covered += 1; continue)
        sig = x.method.sig
        # Julia narrows the signature to this callee. The definition stops.
        slots(sig)[1] === f || (narrowed += 1; continue)
        x.spec_types == sig || (wrong += 1; println("another region: ", x.method))
        for (v, pair) in zip(variables(sig), x.sparams)
            said = marked(v, sig)
            said === nothing ? (undecided += 1) : pair[1] === v && pair[2] === said ? (right += 1) : (wrong += 1; println(v, " of ", sig, ": ", pair[2]))
        end
    end
    println(length(callees), " functions, ", methods, " methods: ", right, " variables right, ", wrong, " wrong, ", undecided, " undecided, ", covered, " methods that cover the query, ", narrowed, " with a wider callee")
end
slots(sig) = Base.unwrap_unionall(sig).parameters
variables(sig) = sig isa UnionAll ? Any[sig.var; variables(sig.body)] : Any[]
main()
