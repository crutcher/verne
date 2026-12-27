# Under two quotes a single dollar waits and a double dollar splices now.
# Also needs evaluation of a quoted expression under #2581.
# Lifted by: #1447
x = 7
q = :(:($x + $$x))
x = 9
println(eval(q))
