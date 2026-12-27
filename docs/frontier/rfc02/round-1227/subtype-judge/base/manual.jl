# Two words proposed by hand for the two open negative directions.
# Only call the freshly copied declarations. In particular, no memory
# is wrapped or accessed and no list is modified.
include("calls.jl")
function separate(id, expected, values)
    _, name, i, j = split(readlines(joinpath(@__DIR__, "second.tsv"))[id], '\t')
    @assert name == expected
    a, b = signatures(name, i, j)
    @assert hit(copy_head(b), values)
    @assert !hit(copy_head(a), values)
    println(name, " reverse separates")
end
separate(35, "list_deletefirst!", (Base.IntrusiveLinkedList{Base.LinkedListItem{Int}}(),
    Base.LinkedListItem{Int}(0)))
separate(47, "unsafe_wrap", (Vector{Int}, Ptr{Int}(0), (1,)))
