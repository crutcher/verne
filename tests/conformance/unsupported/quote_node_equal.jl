# `==` of QuoteNodes (#1446): rc2 compares them by `isequal_exprarg` (expr.jl:99-115, 137), so
# `QuoteNode(1) == QuoteNode(1.0)` is false; Verne refuses it until the equality layer.
# Lifted by: #1446
println("before")
println(QuoteNode(1) == QuoteNode(1))
