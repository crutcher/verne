# Which marks does inference not need? First each mark is taken away alone; where inference then
# doesn't derive the whole promise for the declared argument types, the mark is needed. All others are
# then taken away together, those whose promise is not derived any more get it back, and again until
# nothing changes. What is left has no need of a mark, also when none of the others has one.
#
#   julia --startup-file=no free.jl [PATTERN]      only marks in files that contain PATTERN (default: Base and Core)
# Prints per marked method: free or needed, the round in which it was given back, file, line, name,
# signature, bits, missing effects.
const C = Base.Compiler
const NAMES = (:consistent, :effect_free, :nothrow, :terminates_globally, :terminates_locally,
    :notaskstate, :inaccessiblememonly, :noub, :noub_if_noinbounds, :consistent_overlay, :nortcall)
covered(e, i) = i == 1 ? C.is_consistent(e) : i == 2 ? C.is_effect_free(e) : i == 3 ? C.is_nothrow(e) :
    i in (4, 5) ? C.is_terminates(e) : i == 6 ? C.is_notaskstate(e) : i == 7 ? C.is_inaccessiblememonly(e) :
    i == 8 ? C.is_noub(e) : i == 9 ? (C.is_noub(e) || C.is_noub_if_noinbounds(e)) : i == 10 ? true : C.is_nortcall(e)

# An interpreter with a cache of its own per round: Julia's cache holds what was found with the marks.
struct Fresh <: C.AbstractInterpreter
    round::Int
    world::UInt
    results::C.InferenceCache
end
Fresh(round) = Fresh(round, Base.get_world_counter(), C.InferenceCache())
C.InferenceParams(::Fresh) = C.InferenceParams()
C.OptimizationParams(::Fresh) = C.OptimizationParams()
C.get_inference_world(i::Fresh) = i.world
C.get_inference_cache(i::Fresh) = i.results
C.cache_owner(i::Fresh) = (:marks, i.round)

const BITS = fieldoffset(Method, Base.fieldindex(Method, :purity))
setbits!(m, b) = GC.@preserve m unsafe_store!(Ptr{UInt16}(pointer_from_objref(m) + BITS), b)

function missing_effects(interp, m::Method, old)
    sp = Core.svec(); s = m.sig
    while s isa UnionAll; sp = Core.svec(sp..., s.var); s = s.body; end
    mi = C.specialize_method(m, m.sig, sp)::Core.MethodInstance
    result = C.InferenceResult(mi)
    frame = C.InferenceState(result, :no, interp)
    frame === nothing && return ["no source"]
    C.typeinf(interp, frame)
    return [string(NAMES[i]) for i in 1:11 if old >> (i-1) & 1 == 1 && !covered(result.ipo_effects, i)]
end

function main(pattern)
    marks = Pair{Method, UInt16}[]
    Base.visit(Core.methodtable) do m
        m.purity == 0 && return
        f = string(m.file)
        inbase = !startswith(f, "/") && !startswith(f, "..") && !startswith(f, "@") && !occursin("Compiler/src", f) &&
            (parentmodule(m) === Core || Base.moduleroot(parentmodule(m)) in (Base, Core))
        (pattern === nothing ? inbase : occursin(pattern, f)) && push!(marks, m => m.purity)
    end
    sort!(marks; by=p -> (string(p[1].file), p[1].line, string(p[1].sig)))
    back = Dict{Method, Tuple{Int, Vector{String}}}()
    for (m, old) in marks
        setbits!(m, 0x0000)
        e = try missing_effects(C.NativeInterpreter(), m, old) catch err; ["error " * first(string(err), 60)] end
        setbits!(m, old)
        isempty(e) || (back[m] = (0, e))
    end
    println(stderr, "alone: ", length(back), " needed")
    foreach(p -> haskey(back, p[1]) || setbits!(p[1], 0x0000), marks)
    for round in 1:50
        interp = Fresh(round); lost = Pair{Method, Any}[]
        for (m, old) in marks
            haskey(back, m) && continue
            e = try missing_effects(interp, m, old) catch err; ["error " * first(string(err), 60)] end
            isempty(e) || push!(lost, m => (round, e))
        end
        println(stderr, "round $round: ", length(lost), " given back")
        isempty(lost) && break
        for (m, r) in lost; back[m] = r; setbits!(m, Dict(marks)[m]); end
    end
    foreach(p -> setbits!(p[1], p[2]), marks)
    for (m, old) in marks
        r = get(back, m, (-1, String[]))
        println(join(replace.(string.((haskey(back, m) ? "needed" : "free", r[1], m.file, m.line, m.name, m.sig, Int(old), join(r[2], " "))), r"[\t\n]" => " "), '\t'))
    end
end
main(isempty(ARGS) ? nothing : ARGS[1])
