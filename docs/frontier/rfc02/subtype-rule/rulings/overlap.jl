include("call.jl")
if only(ARGS) == "types-first"
    f(::Type{A}, ::Type{A}...) where A = :types
    f(::Type{A}, ::A...) where A = :values
    control(::Ref{A}, ::Ref{A}...) where A = :refs
    control(::Ref{A}, ::A...) where A = :values
else
    f(::Type{A}, ::A...) where A = :values
    f(::Type{A}, ::Type{A}...) where A = :types
    control(::Ref{A}, ::A...) where A = :values
    control(::Ref{A}, ::Ref{A}...) where A = :refs
end
# Make the first call before asking for intersections or specificity.
println("2819  ", only(ARGS), "  f(Int)=", f(Int), "  f(Any,Any)=", f(Any, Any),
        "  f(Int,Int)=", f(Int, Int),
        "  f(Int,1)=", f(Int, 1), "  control(Ref(1))=", control(Ref(1)))
T1 = Tuple{Type{A},Vararg{Type{A}}} where A
T2 = Tuple{Type{A},Vararg{A}} where A
I = typeintersect(T1, T2)
J = typeintersect(T2, T1)
println("2819  inclusion=", (T1 <: T2, T2 <: T1),
        "  short=", (Tuple{Type{Int}} <: T1, Tuple{Type{Int}} <: T2),
        "  more specific=", (Base.morespecific(T1, T2), Base.morespecific(T2, T1)),
        "  intersections=", (I, J))
# Any accepts its own type object. The two methods share longer calls too.
types_only(::Type{A}, ::Type{A}...) where A = :types
values_only(::Type{A}, ::A...) where A = :values
K = Tuple{Type{Any},Type{Any}}
println("2819  Any,Any  fits=", (K <: T1, K <: T2), "  in intersections=", (K <: I, K <: J),
        "  calls=", (types_only(Any, Any), values_only(Any, Any)))
for xs in ((Int,), (Int, Int), (Int, 1))
    println("2819  ", xs, "  calls=", (call(types_only, xs...), call(values_only, xs...)))
end
