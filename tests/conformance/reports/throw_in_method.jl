# `throw` from inside a method (#2732): the value leaves every call.
f(x) = x > 2 ? throw(x) : f(x + 1)
f(0)
