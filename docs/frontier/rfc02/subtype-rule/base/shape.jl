# Serialize the stored tree. Name variables by binding depth, never by
# spelling. Julia's abbreviated display can hide where the binder sits.
const heads = Dict{String,DataType}()
function key(t::DataType)
    name = string(t.name.module, ".", t.name.name)
    if haskey(heads, name)
        @assert heads[name].name === t.name
    else
        heads[name] = t
    end
    name
end

quote_atom(s) = "\"" * replace(string(s), "\\"=>"\\\\", "\""=>"\\\"", "\n"=>"\\n", "\t"=>"\\t") * "\""
function tree(@nospecialize(t), env::Vector{TypeVar}=TypeVar[])
    if t === Union{}
        return "[\"bottom\"]"
    elseif t isa TypeVar
        for k in reverse(eachindex(env))
            t === env[k] && return "[\"v$k\"]"
        end
        error("free variable in stored signature")
    elseif t isa UnionAll
        v = t.var
        lo, hi = tree(v.lb, env), tree(v.ub, env)
        k = length(env) + 1
        push!(env, v)
        body = tree(t.body, env)
        pop!(env)
        return "[\"w$k\",$lo,$hi,$body]"
    elseif t isa Union
        return "[\"union\"," * tree(t.a, env) * "," * tree(t.b, env) * "]"
    elseif t isa Core.TypeEq || t isa Core.TypeEgal
        op = t isa Core.TypeEq ? "type" : "exact"
        return "[\"$op\"," * tree(t.T, env) * "]"
    elseif t isa Core.TypeofVararg
        el = tree(isdefined(t, :T) ? t.T : Any, env)
        len = isdefined(t, :N) ? "," * tree(t.N, env) : ""
        return "[\"tail\",$el$len]"
    elseif t isa DataType
        a = String[quote_atom(key(t))]
        for p in t.parameters
            push!(a, tree(p, env))
        end
        return "[" * join(a, ",") * "]"
    else
        # Admit only literal kinds for which this spelling is unambiguous.
        safe = t isa Union{Bool, Int, Symbol, Tuple{Vararg{Symbol}}, Core.AddrSpace{Core}}
        marker = safe ? "=" : "opaque:"
        return "[" * quote_atom(string(marker, typeof(t), ":", repr(t))) * "]"
    end
end

const fresh_draw = get(ENV,"FRESH","") == "1"
fresh_draw && include("libraries.jl")

function signatures(name, i, j)
    owner, f = if fresh_draw
        mod, function_name = split(name, '/'; limit=2)
        getglobal(Main, Symbol(mod)), function_name
    else
        Base, name
    end
    methods_here = collect(methods(getglobal(owner, Symbol(f))))
    a = methods_here[parse(Int, i)]
    b = methods_here[parse(Int, j)]
    @assert a.module === owner && b.module === owner
    a.sig, b.sig
end

function observation(@nospecialize(x))
    x isa Type ? "[\"object\"," * tree(x) * "," * tree(typeof(x)) * "]" : tree(typeof(x))
end
