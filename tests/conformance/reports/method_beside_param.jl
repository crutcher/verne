# A struct with a parameter, and a callable one, don't hide a function's candidates: a call of `g` never
# reaches their constructors or their instances' methods (#1237).
struct P{T}
    x::T
end
struct C{T}
    c::T
end
(c::C)(x::Int) = x
g(x::Int) = x
g(P(1.5))
