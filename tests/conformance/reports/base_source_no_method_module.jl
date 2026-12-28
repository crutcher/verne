# One called in a module of the program: the method is still Base's (#2911).
module M
f(x) = isnothing(x, x)
end
M.f(3)
