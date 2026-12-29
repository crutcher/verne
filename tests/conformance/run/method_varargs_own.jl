# A method of Base's function whose rest of the arguments is of the program's own type (#2064, #2915).
struct A
    n::Int
end
Base.length(x::A...) = 7
import Base: getindex
getindex(x::A...) = x[1].n
const last_of = lastindex
last_of(x::A...) = x[2].n
println(length(A(1)))
println(length(A(1), A(2)))
println(A(3)[])
println(getindex(A(4), A(5)))
println(lastindex(A(1), A(6)))
println(length((1, 2, 3)))
