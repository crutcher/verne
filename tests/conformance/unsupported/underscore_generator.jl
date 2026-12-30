# A generator whose body is its one variable is rc1's `Generator(identity, it)`, which reads no name, so a
# variable of only underscores is no syntax error here (#3219), as it is in `[_ + 1 for _ in 1:3]`. Verne
# refuses it with every generator until they run.
# Lifted by: #2071
println(1)
println([_ for _ in 1:5])
