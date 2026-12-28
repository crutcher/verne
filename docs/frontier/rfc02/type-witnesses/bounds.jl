# One query needs opposite choices of union arm at two positions.
@assert VERSION == v"1.14.0-rc2"
sub(@nospecialize(a), @nospecialize(b)) = ccall(:jl_subtype, Cint, (Any, Any), a, b) != 0
let U = Union{Tuple{},Float64,Int,String}
    L = Pair{U,String}
    X = Tuple{L,L}
    Y = Tuple{Pair{C,B},Pair{D,F}} where {A,B,C<:Union{B,A},E,F,D<:Union{E,F}}
    @assert !sub(X,Y) && sub(X,Y{Any,String,U,Any,String,U})
end
# The lower variable can be bottom. Compare three upper bounds,
# including one written using a binder but equivalent to Int.
let D = Tuple{T,T} where T, W = Union{U,V} where {U<:Int,V<:Int}
    A = Tuple{T,T} where {S<:Int,T>:S}
    @assert (1,"a") isa A && !((1,"a") isa D)
    @assert W == Int
    Q = Tuple{T,T} where {S<:Int,S<:T<:W}
    B = Tuple{T,T} where {S<:Int,S<:T<:Int}
    @assert (sub(A,D),sub(B,D),sub(Q,D)) == (true,true,true)
    println("Stock diagonal answers, unbounded, Int, equivalent upper ", (sub(A,D),sub(B,D),sub(Q,D)))
end
