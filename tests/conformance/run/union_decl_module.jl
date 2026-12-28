# A type a program declares sorts in a Union by its declaring module's own name (#3265), as rc1's
# `datatype_name_cmp` reads it: `Base < Core < M < Main`, so Main's types come after Core's and a user
# module's, and Base's own (`IncludeInto`) before them all.
struct A
    x::Any
end
struct Z
    x::Any
end
module M
struct B
    x::Any
end
end
println(Union{A, Module})
println(Union{Z, A, Module, String})
println(Union{M.B, A, Module})
println(Union{A, Base.IncludeInto, Module})
println(Union{M.B, Base.IncludeInto})
