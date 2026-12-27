# `throw` of a program's own struct (#2732): reported as `show` writes the instance.
struct S
    x::Int
end
throw(S(2))
