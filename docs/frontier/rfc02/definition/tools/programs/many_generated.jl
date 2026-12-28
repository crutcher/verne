# The body that a generator gives, lowered as it is when Julia first needs it. Each prints the shape of the code that comes out. The two modules have
# editions of their own. No program here calls a function that it wrote with `@generated`: its stub runs JuliaLowering, which is Julia code, and the
# run stops in it. The generated functions of Base go this way.
module Earlier
Core.set_edition(@__MODULE__, (1,13))
end
module Later
Core.set_edition(@__MODULE__, (1,14))
end

function inspect_body(m, body, line, va=false)
    loc = LineNumberNode(line, :generated)
    args = Any[Symbol("#self#"), :x]
    lambda = Expr(:lambda, args,
                  Expr(Symbol("scope-block"), Expr(:block, loc, Expr(:return, body))))
    ex = Expr(:toplevel_pure, lambda)
    world = ccall(:jl_get_tls_world_age, UInt, ())
    ci = Base.generated_body_to_codeinfo(ex, m, va, loc, world)
    println(getfield(ci,:nargs), " ", getfield(ci,:isva), " ", length(getfield(ci,:code)))
end

t001() = inspect_body(Earlier, :x, 1)
t002() = inspect_body(Later, :x, 1)
t003() = (inspect_body(Earlier, 1, 2); inspect_body(Later, 2, 2))
t004() = inspect_body(Base, :(x + 1), 3)
t005() = inspect_body(Main, :(x - 1), 4)
t006() = inspect_body(Main, :(x * 3), 5)
t007() = inspect_body(Main, :(x > 0 ? x : -x), 6)
t008() = inspect_body(Later, :(x[1]), 7)
t009() = inspect_body(Earlier, :(x[1]), 7)
t010() = (inspect_body(Main, :(x + x), 8); inspect_body(Main, :(x + x), 9))
t011() = inspect_body(Main, :(x * -3), 10)
t012() = inspect_body(Main, 42, 0)
t013() = inspect_body(Main, QuoteNode(:cat), 12)
t014() = inspect_body(Base, :(let tmp = x + 1; tmp * tmp end), 13)
t015() = inspect_body(Base, :(begin r = 0; for i in 1:x; r += i; end; r end), 14)
t016() = inspect_body(Base, :(ifelse(x, 1, 0)), 15)
t017() = inspect_body(Main, :((x, x)), 16)
t018() = inspect_body(Main, :(getfield(x, :a)), 17)
t019() = inspect_body(Main, :(length(x)), 18, true)
t020() = inspect_body(Main, :(x && !x), 19)

