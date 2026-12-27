# `fieldoffset` converts its index, and the index may be an integer of one's own.
struct S; a::Int; end
struct Index <: Integer; i::Int; end
const COUNT = Ref(0)
Base.convert(::Type{Int32}, x::Index) = (COUNT[] += 1; Int32(x.i))
f() = (fieldoffset(S, Index(1)); nothing)
f(); COUNT[] = 0; f(); println("conversions: ", COUNT[])
