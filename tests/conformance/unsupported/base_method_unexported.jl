# A method of a Base function that Base neither exports nor declares public, and that Verne holds no
# value for (#3259): `Base.print_to_string(b::B) = …`. Defining it reads `Base.print_to_string`, refused
# (R1586) until Base's source gives it.
# Lifted by: #2065
struct B
    x::Int
end
println(1)
Base.print_to_string(b::B) = "B"
println(Base.print_to_string(B(4)))
