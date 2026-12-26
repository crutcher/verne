# An empty destructured parameter (#2079, #2671), `f(())`, which takes any argument and destructures nothing.
# Lifted by: #2671
f(()) = 1
println(f(()))
