# A method of a Base function that Base neither exports nor declares public, and that Verne holds no
# value for (#3259): `Base.print_to_string(b::B) = …`. Defining it reads `Base.print_to_string`, refused
# until Base's source gives it: R4011 (`eval_ir::base_known`, #3222), which answers before #3259's R1586.
# Lifted by: #2065
struct B
    x::Int
end
println(1)
Base.print_to_string(b::B) = "B"
println(Base.print_to_string(B(4)))
