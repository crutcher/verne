# A call expression puts the callee first in args and uses call as its head.
# Also needs indexing the argument vector.
# Lifted by: #1446
e = Expr(:call, :f, :x, 2)
println((e.head, e.args[1], e.args[2], e.args[3]))
