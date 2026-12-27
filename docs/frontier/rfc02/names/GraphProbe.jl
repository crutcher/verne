# Shared by the generated scripts. All code for old-world calls must exist
# before any world is saved. Run with -L GraphProbe.jl or through graphs.ts.
module GraphProbe
function action(m, expr, probe=false)
    result = try
        v = Core.eval(m, expr)
        probe ? (v::Bool ? 6 : 7) : 0
    catch e
        e isa ErrorException || rethrow()
        t = e.msg
        println(stderr, t)
        if startswith(t, "cannot assign") || startswith(t, "invalid assignment") || startswith(t, "Global ")
            1
        elseif startswith(t, "cannot declare") && occursin(" constant", t)
            2
        elseif startswith(t, "cannot declare") && occursin(" already declared ", t)
            3
        elseif startswith(t, "cannot rename")
            4
        elseif startswith(t, "invalid method definition")
            8
        elseif startswith(t, "invalid ") && occursin(" path", t)
            5
        else
            rethrow()
        end
    end
    println(result)
    print(stderr, '\x1f') # so much came from this action
end

function moduleid(m)
    m === Base && return 1
    m === Core && return 2
    n = String(nameof(m))
    length(n) == 2 && first(n) == 'M' && return parse(Int, n[2:2])
    3
end

function number(v, m, x)
    v isa Int && return v
    v isa Module && return v === Main ? 103 : moduleid(v)
    v === Int && return 114
    v === println && return 115
    v === var"@isdefined" && return 116
    x === :eval && return 117
    x === :include && return 118
    # The only user macro bodies in these tests return an integer token.
    startswith(string(x), "@") && return Base.invokelatest(v, LineNumberNode(1), m)
    error("Unexpected value for ", m, ".", x)
end

function readat(m, x)
    value = try
        getglobal(m, x)
    catch e
        e isa UndefVarError || rethrow()
        nothing
    end
    origin = try
        Base.binding_module(m, x)
    catch e
        e isa ErrorException && e.msg == "Constant binding was imported from multiple modules" || rethrow()
        nothing
    end
    (value, isdefined(m, x), origin, Base.ispublic(m, x), Base.isexported(m, x))
end

function report(w, m, x)
    v, d, o, p, e = Base.invoke_in_world(w, readat, m, x)
    println(v === nothing ? 0 : number(v, m, x))
    println(Int(d))
    println(o === nothing ? 0 : moduleid(o))
    println(Int(p))
    println(Int(e))
    for (a, i, u) in ((false,false,false), (true,false,false), (false,true,false),
                      (false,false,true), (true,true,true))
        println(count(==(x), names(m; all=a, imported=i, usings=u, world=w)))
    end
end
end
