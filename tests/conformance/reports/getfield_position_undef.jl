# #3352: a field that new left unset is UndefRefError, by position as by name.
struct P; a; b::Int; end
mutable struct M; a; b::Int; end
mutable struct U; a; U() = new(); end
getfield(U(), 1)
