# Two types that are written alike are the same for `===`, but each binds a variable of its own.
const A = Tuple{T,T} where T
const B = Tuple{T,T} where T
const Alias = A
const C = Union{Nothing,A}
const D = Union{Nothing,B}
t001() = (A, B, Alias, C, D) isa Tuple
