# #1446, layer 2: QuoteNode and LineNumberNode values, read by their fields; their printing and `==` are refused (unsupported/quote_node_print, quote_node_equal).
q = QuoteNode(1)
println(typeof(q), " ", q.value, " ", getfield(q, :value))
println(q isa QuoteNode, " ", q isa Expr, " ", isa(q, Any))
println(q === QuoteNode(1), " ", q === QuoteNode(2), " ", q !== QuoteNode(1.0))
println(QuoteNode(:x).value === :x, " ", QuoteNode(QuoteNode(:y)).value.value)
println(QuoteNode(QuoteNode(1)) === QuoteNode(QuoteNode(1)), " ", QuoteNode((1, :a)) === QuoteNode((1, :a)))
t = (q, 2)
println(t[2], " ", t[1].value, " ", length(t), " ", typeof(t))
println(isdefined(q, :value), " ", isdefined(q, :other))
s = QuoteNode("text")
println(s.value, " ", typeof(s.value))
l = LineNumberNode(3)
println(typeof(l), " ", l.line, " ", l.file === nothing)
m = LineNumberNode(7, :file)
println(m.line, " ", m.file, " ", typeof(m.file))
n = LineNumberNode(8, "name.jl")
println(n.file === Symbol("name.jl"), " ", n.line)
println(LineNumberNode(1, nothing) === LineNumberNode(1), " ", m === LineNumberNode(7, :file), " ", m === n)
g(x::QuoteNode) = x.value
g(x::LineNumberNode) = x.line
g(x) = 0
println(g(q), " ", g(m), " ", g(:z))
