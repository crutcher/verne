# A type with no such field is an error that a `catch` sees, whether the type is Julia's or the program's:
# only a type with fields that Verne doesn't list is refused (#4508, `unsupported/fieldtype_array.jl`).
struct Empty end
mutable struct Cell
    x::Int64
end
asked(t, i) = try
    fieldtype(t, i)
    "a field"
catch
    "no field"
end
for t in (Nothing, String, Symbol, Module, Int64, Char, Val{1}, Ptr{Int64}, Empty)
    println(t, ": ", asked(t, 1), ", ", asked(t, :x))
end
println(asked(Cell, 1), ", ", asked(Cell, 2), ", ", asked(Cell, :x), ", ", asked(Cell, :y))
println(asked(Expr, 1), ", ", asked(Expr, :head), ", ", asked(QuoteNode, 2))
println(fieldtype(DataType === Union ? Empty : Cell, 1))
