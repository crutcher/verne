# A quote block holds a line number node before the unevaluated call.
# Also needs indexing the argument vector.
# Lifted by: #1447
q = quote
    x + 2
end
println((q.head, typeof(q.args[1]), q.args[2].head))
