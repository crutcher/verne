# A program's own string (#2082): rc1's `==` of two `AbstractString`s iterates them, through the methods
# the program gives its type; a builtin would compare it as any struct, so the call is refused (R4609).
# Lifted by: #2082
struct S <: AbstractString end
Base.ncodeunits(::S) = 1
println(ncodeunits(S()))
println(S() == "0")
