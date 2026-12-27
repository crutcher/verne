# The first probe sees only the return. The error has two helper calls.
raise_number(x::Int) = throw(x)
check_number(x::Int) = x < 0 ? raise_number(x) : x
guarded(x::Int) = check_number(x)
t001() = guarded(1)

# Exercise a conversion and both signs, with a comparison and arithmetic.
calc(n::Int) = (x = Float64(n); x < 0.0 ? -x : 1.0 + x*x)
t002() = (calc(1); 0)
t003() = (calc(-2); 0)
