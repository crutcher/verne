# #1446, layer 1: Core's Expr, QuoteNode and LineNumberNode as types, before their values.
println(Expr)
println(QuoteNode)
println(LineNumberNode)
println(typeof(Expr), " ", typeof(QuoteNode), " ", typeof(LineNumberNode))
println(Expr <: Any, " ", QuoteNode <: Any, " ", Expr === Core.Expr, " ", Core.QuoteNode === QuoteNode)
println(fieldtype(Expr, :head), " ", fieldtype(QuoteNode, :value), " ", fieldtype(LineNumberNode, :line))
println(Union{Expr, Symbol}, " ", Union{QuoteNode, Int64, LineNumberNode})
println(Tuple{Expr, QuoteNode, LineNumberNode})
println(1 isa Expr, " ", :x isa Expr, " ", :x isa QuoteNode, " ", nothing isa LineNumberNode)
println(Expr === QuoteNode, " ", Symbol <: Expr)
f(x::Expr) = 1
f(x::QuoteNode) = 2
f(x) = 3
println(f(:x), " ", f(1))
