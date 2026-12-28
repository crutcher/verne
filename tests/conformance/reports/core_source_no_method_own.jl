# The program's own type of that name has the program's place (#2911).
struct ErrorException
    a::Int
    ErrorException(a::Int) = new(a)
end
println(ErrorException(1).a)
ErrorException(1, 2)
