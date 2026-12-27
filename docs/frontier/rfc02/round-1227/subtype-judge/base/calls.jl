# Copy the two heads to separate private generics with harmless bodies.
# A real method call must hit the left and miss the right. Never execute
# the original bodies. They include operations on streams and processes.
include("shape.jl")
function annotation(@nospecialize(t), env)
    t isa TypeVar && return env[t]
    if t isa Core.TypeofVararg
        args = Any[]
        isdefined(t, :T) && push!(args, annotation(t.T, env))
        isdefined(t, :N) && push!(args, annotation(t.N, env))
        return isempty(args) ? :Vararg : Expr(:curly, :Vararg, args...)
    end
    Base.has_free_typevars(t) || return QuoteNode(t)
    if t isa UnionAll
        v = binder(t.var, env)
        return Expr(:where, annotation(t.body, env), v)
    elseif t isa Union
        return Expr(:curly, :Union, annotation(t.a, env), annotation(t.b, env))
    elseif t isa Core.TypeEq
        return Expr(:curly, :Type, annotation(t.T, env))
    elseif t isa DataType
        return Expr(:curly, QuoteNode(t.name.wrapper), (annotation(p, env) for p in t.parameters)...)
    end
    error("unsupported declaration")
end

function binder(v, env)
    @assert v.lb === Union{}
    name = gensym(:variable)
    env[v] = name
    v.ub === Any ? name : Expr(:<:, name, annotation(v.ub, env))
end

function masked(@nospecialize(sig))
    fn = Base.unwrap_unionall(sig).parameters[1]
    replace(tree(sig), tree(fn) => "FUNCTION", count=1)
end

function copy_head(@nospecialize(sig))
    name = gensym(:probe)
    env = IdDict{TypeVar, Symbol}()
    decls = Any[]
    body = sig
    while body isa UnionAll
        push!(decls, binder(body.var, env))
        body = body.body
    end
    head = Expr(:call, name)
    for t in body.parameters[2:end]
        push!(head.args, Expr(:(::), annotation(t, env)))
    end
    isempty(decls) || (head = Expr(:where, head, decls...))
    f = Core.eval(Main, Expr(:(=), head, true))
    copied = only(methods(f)).sig
    # Validate the recompiled tree, including nesting and unused arms.
    @assert masked(copied) == masked(sig) (masked(copied), masked(sig))
    f
end

function hit(@nospecialize(f), values)
    try
        Base.invokelatest(f, values...) === true
    catch e
        e isa MethodError && e.f === f || rethrow()
        false
    end
end

function replay(out, order, list)
    source = readlines(joinpath(out, "pairs.tsv"))
    library = readlines(joinpath(out, "values.tsv"))
    calls = readlines(joinpath(out, list * ".tsv"))
    order == "reverse" && reverse!(calls)
    for row in calls
        idx, dir, indices, expected = split(row, '\t')
        _, name, i, j, a, b = split(source[parse(Int, idx)], '\t')
        l, r = signatures(name, i, j)
        @assert tree(l) == a && tree(r) == b
        if dir == "ba"
            l, r = r, l
        end
        fn = Base.unwrap_unionall(l).parameters[1]
        values = Any[Core.eval(Main, Meta.parse(first(split(library[parse(Int, s)], '\t'))))
                     for s in split(indices, ','; keepempty=false)]
        word = ["\"Core.Tuple\"", tree(fn), map(observation, values)...]
        @assert "[" * join(word, ",") * "]" == expected
        yes, no = copy_head(l), copy_head(r)
        first_hit, second_hit = order == "reverse" ?
            reverse((hit(no, values), hit(yes, values))) : (hit(yes, values), hit(no, values))
        println(idx, "\t", dir, "\t", name, "\t", first_hit, "\t", second_hit)
        for x in values
            x isa Base.SecretBuffer && Base.shred!(x)
        end
    end
end
if abspath(PROGRAM_FILE) == @__FILE__
    replay(ARGS...)
end
