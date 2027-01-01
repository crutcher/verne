# An address stays the same cell's through all commands and included files (#4000): the second box's is asked first,
# then the first's in the included file, and each integer still points to its own box afterwards.
mutable struct Numbered
    x::Int64
end
pointer_to(b) = ccall(:jl_value_ptr, Ptr{Int64}, (Any,), b)
box_one = Numbered(1)
box_two = Numbered(2)
word_two = Core.Intrinsics.bitcast(UInt, pointer_to(box_two))
include("other.jl")
p = Core.Intrinsics.bitcast(Ptr{Int64}, word_two)
q = Core.Intrinsics.bitcast(Ptr{Int64}, word_one)
println(unsafe_load(p), " ", p === pointer_to(box_two), " ", unsafe_load(q), " ", q === pointer_to(box_one))
println(word_two == Core.Intrinsics.bitcast(UInt, pointer_to(box_two)), " ", word_one == word_two)
