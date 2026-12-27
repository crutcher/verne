# Read a small expression language from an untrusted normal form. Only
# numbers, the named inputs, and word arithmetic under a 64-bit modulus
# become Julia expressions. The final check starts over from both images.
function expression(s, xs)
    startswith(s, "Prim.Native.Nat.") && (s = "(" * s * ")")
    tokens = reverse(split(replace(s, "(" => " ( ", ")" => " ) ")))
    function term(depth)
        depth < 64 || error("expression too deep")
        token = pop!(tokens)
        token == "prior" && return :prior
        token in xs && return Symbol(token)
        occursin(r"^[0-9]+$", token) && return reinterpret(Int, parse(UInt, token))
        token == "(" || error("unsupported word: $token")
        pop!(tokens) == "Prim.Native.Nat.◌%◌" || error("unbounded operation")
        pop!(tokens) == "(" || error("expected binary operation")
        op = Dict("Prim.Native.Nat.◌+◌" => :+, "Prim.Native.Nat.◌*◌" => :*)[pop!(tokens)]
        a, b = term(depth + 1), term(depth + 1)
        pop!(tokens) == ")" && pop!(tokens) == "18446744073709551616" &&
            pop!(tokens) == ")" || error("expected 64-bit wrap")
        return Expr(:call, op, a, b)
    end
    expr = term(0)
    isempty(tokens) || error("extra tokens")
    return expr
end

function residual(plan, answers, xs)
    out, cell = [expression(s, xs) for s in first(answers)]
    name = Symbol("replay_", nameof(plan.f))
    body = Expr(:block, :(prior = LAST[]))
    cell === :prior || push!(body.args, :(LAST[] = $cell))
    push!(body.args, :(return $out))
    def = Expr(:function, Expr(:call, name, Symbol.(xs)...), body)
    println("proposed ", def)
    f = Core.eval(Main, def)
    ir = only(Base.invokelatest(Base.code_ircode, f, typeof(plan.args))).first
    code = straight(ir)
    body = Any[E.stmt(statement(s), false) for s in code]
    open("src/Inputs.antt", "a") do io
        E.a_list(io, "pub " * string(name), "S.Stmt",
            [(E.whole(s), string(i, " ", repr(code[i]))) for (i,s) in enumerate(body)])
    end
    return ir
end
