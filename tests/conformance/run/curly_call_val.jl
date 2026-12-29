# `Val{1}()` (#2089): the curly call lowers and runs, constructing Base's `Val{1}` (#2607).
println(0)
v = Val{1}()
println(v)
