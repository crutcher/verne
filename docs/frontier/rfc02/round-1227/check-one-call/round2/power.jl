include("../residual.jl")

# Also check the surface spelling in lot.tsv, which calls literal_pow.
surface(x) = x^30

# Represent identical subexpressions by one Julia local.
function shared(ex, body, names)
    ex === :x && return ex
    @assert Meta.isexpr(ex,:call,3) && ex.args[1] === :*
    get!(names, ex) do
        a, b = [shared(e,body,names) for e in ex.args[2:end]]
        name = Symbol("word",length(names)+1)
        push!(body.args, :($name = $a * $b))
        name
    end
end

function build_power(raw, exponent)
    @assert startswith(raw, "λ x. ")
    ex = expression(chopprefix(raw,"λ x. "),["x"])
    body = Expr(:block, :(p == $exponent || return nothing))
    result = shared(ex,body,Dict{Expr,Symbol}())
    push!(body.args,:(return $result))
    println(body)
    f = Core.eval(Main, :(function proposed_power(x,p); $body; end))
    ir = only(Base.invokelatest(Base.code_ircode, f, (Int,Int))).first
    @assert isempty(ir.new_nodes.stmts)
    code = Any[translate(ir,s) for s in ir.stmts.stmt]
    (; i=16, ir, code)
end

function power_guard(row)
    @assert row.t.args[2] === 30
    cp(joinpath(@__DIR__,"src/Power.antt"),"src/Power.antt")
    open("src/Lib.antt","a") do io
        println(io,"pub mod Power")
    end
    raw = strip(read(`timeout 75 $antt nf -j 2 --process-memory 4GiB --whole src/Power.antt q`,String))
    write("power.nf",raw*"\n")
    offer = build_power(raw,row.t.args[2])
    open("src/Inputs.antt","a") do io
        E.a_list(io, "pub guard16", "S.Stmt",
            [(E.whole(E.stmt(s,false)),string(i," ",repr(s))) for (i,s) in enumerate(offer.code)])
    end
    for name in ("Exponent","Retry")
        cp(joinpath(@__DIR__,"src",name*".antt"),"src/"*name*".antt")
        open("src/Lib.antt","a") do io
            println(io,"pub mod ",name)
        end
    end
    offer
end
