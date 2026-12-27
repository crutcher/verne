# Does inference also find the whole promise of an unmarked function when an argument is known better
# than by the declared type? Prints each function and argument type for which it doesn't.
const C = Base.Compiler
abstract type Abs end
struct Box{T}; x::T; end
types = Any[DataType, UnionAll, Union, Core.TypeofBottom, Type, Type{Int}, Type{Char}, Type{Vector}, Type{Union{Int,Char}},
    Type{Tuple{Int,Int}}, Type{Tuple}, Type{<:Function}, Type{<:Integer}, Type{<:Tuple}, Type{<:Box}, Type{Box{T}} where T, Type{Union{}},
    Union{DataType,UnionAll}, Union{Int,DataType}, Int, Function, Integer, Abs, Tuple, NTuple{N,Int} where N, Vector{T} where T, Vector, Symbol,
    Union{Int,String}, Base.RefValue{T} where T<:Function, Any, typeof(sin), Core.TypeofVararg, TypeVar]
append!(types, Any[Core.TypeEgal{T} for T in (Int, Char, Vector{Int}, Vector, Tuple{Int,Int}, Tuple, Union{Int,Char}, Union{}, Abs, Function, Any, Box, Box{Int}, DataType, UnionAll)])
cases = Any[]
for (f, bits) in ((ismutable, :total), (ismutabletype, :total), (isstructtype, :total), (isprimitivetype, :total), (isbitstype, :total),
        (isdispatchtuple, :total), (isconcretetype, :total), (isabstracttype, :total), (Base.ispacked, :foldable)), t in types
    push!(cases, (f, Tuple{t}, bits))
end
for (f, bits) in ((supertype, :total), (Base.datatype_hashiddenfields, :total), (Base.datatype_ismutationfree, :total),
        (Base.datatype_isidentityfree, :total), (Base.datatype_pointerfree, :foldable)), t in types
    t <: DataType && push!(cases, (f, Tuple{t}, bits))
end
for f in (isconst, Base.isfieldatomic), t in types; t <: Type && push!(cases, (f, Tuple{t, Symbol}, :foldable)); end
for t in types, u in (Any, Type{Int}, Function); push!(cases, (typejoin, Tuple{t, u, Any}, :foldable)); push!(cases, (typejoin, Tuple{t, u, Any, Type{Char}}, :foldable)); push!(cases, (typejoin, Tuple{t, u, Any, Vararg{Any}}, :foldable)); end
for t in types; t <: Tuple && push!(cases, (Base.__safe_getindex, Tuple{t, Int}, :nothrow_noub)); end
for t in (Tuple{Int,Char}, Tuple{Vararg{Int}}, Tuple{Any,Vararg{Any}}, Tuple{}); push!(cases, (Base.__safe_getindex, Tuple{t, Int}, :nothrow_noub)); end
push!(cases, (Base.unsafe_codepoint, Tuple{Char}, :total), (Base.Partr.rand_uniform_max_int32, Tuple{UInt32, UInt64}, :total), (Base.Math.pow_body, Tuple{Float64, Float64}, :foldable))
lost = Dict{Any, Vector{String}}(); n = 0
for (f, s, bits) in cases
    e = Base.infer_effects(f, s); global n += 1
    miss = String[]
    if bits !== :nothrow_noub
        C.is_consistent(e) || push!(miss, "consistent"); C.is_effect_free(e) || push!(miss, "effect_free"); C.is_terminates(e) || push!(miss, "terminates")
        C.is_noub(e) || push!(miss, "noub"); C.is_nortcall(e) || push!(miss, "nortcall")
    else
        C.is_noub(e) || push!(miss, "noub")
    end
    bits === :foldable || C.is_nothrow(e) || push!(miss, "nothrow")
    bits !== :total || C.is_inaccessiblememonly(e) || push!(miss, "inaccessiblememonly")
    isempty(miss) || push!(get!(lost, f, String[]), string(join(fieldtypes(s), ", "), " (", join(miss, " "), ")"))
end
println("$n cases")
for f in sort!(collect(keys(lost)); by=string); println(f, ": ", length(lost[f]), " lost: ", first(join(lost[f], "; "), 900)); end
