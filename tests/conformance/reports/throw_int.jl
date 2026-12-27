# `throw` of an Int64 (#2732): rc1 reports `show` of a value that is no exception.
println("before")
throw(1)
println("after")
