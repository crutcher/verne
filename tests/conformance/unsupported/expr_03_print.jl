# Printing preserves precedence and repr wraps the expression in a quote.
# Lifted by: #1446
e = Expr(:call, :*, Expr(:call, :+, :x, 2), 3)
println(e)
println(repr(e))
