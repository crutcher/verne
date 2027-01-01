# A program's own string (#2082): rc1's `==` of two `AbstractString`s iterates them, through the methods
# the program gives its type (here none, so rc1 throws a `MethodError`, caught); a builtin would compare it as
# any struct, so Base's own `==` runs, and a call in it is refused (R1584).
# Lifted by: #2082, #1637
struct S <: AbstractString end
Base.ncodeunits(::S) = 1
println(ncodeunits(S()))
try
    println(S() == "0")
catch e
    println(typeof(e))
end
