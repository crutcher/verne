# A deliberately small front end for the source fixtures. Julia supplies
# the surface tree. The machine, not the translator, resolves every send.
using Base.Meta: isexpr

const kinds = Dict{Any,String}(
    :Any => "anyK", :Integer => "integral", :Int => "intK", :Bool => "boolK",
    :Type => "types", :(Type{Int}) => "intT", :(Type{Bool}) => "boolT",
    :MethodError => "failure",
)

function formal(a, name)
    a === name && return "anyK"
    @assert isexpr(a, :(::), 2) && a.args[1] === name
    kinds[a.args[2]]
end

function atom(a, slot, quoted)
    a === :x && return "x"
    a === :y && return "y"
    a === :Int && return "tInt"
    a === :Bool && return "tBool"
    a === slot && slot !== nothing && return "localV"
    a isa Bool && return "(truth $a)"
    a isa Int && a >= 0 && return "(lit $a)"
    quoted && isexpr(a, :$, 1) && only(a.args) === :x && return "captured"
    if isexpr(a, :call, 3) && a.args[1] === :+
        return "(plus $(atom(a.args[2], slot, quoted)) $(atom(a.args[3], slot, quoted)))"
    end
    error("unsupported operand $a")
end

function lower(source)
    tree = Base.remove_linenums!(Meta.parseall(source))
    defs = filter(a -> !(a isa LineNumberNode), tree.args)
    ids = Dict(:entry => 0, :f => 1)
    declared = Set{Symbol}()
    for d in defs
        @assert isexpr(d, :(=), 2) && isexpr(d.args[1], :call, 3)
        name = d.args[1].args[1]
        @assert name isa Symbol
        push!(declared, name)
        get!(ids, name, length(ids))
    end
    @assert :entry in declared && :f in declared

    function method(d, quoted)
        @assert isexpr(d, :(=), 2) && isexpr(d.args[1], :call, 3)
        name, a, b = d.args[1].args
        sig = "(key $(ids[name]) $(formal(a, :x)) $(formal(b, :y)))"
        "$sig $(body(d.args[2], nothing, quoted))"
    end

    function body(node, slot, quoted)
        arg(a) = atom(a, slot, quoted)
        if isexpr(node, :block)
            first, tail... = node.args
            isempty(tail) && return body(first, slot, quoted)
            rest = Expr(:block, tail...)
            if isexpr(first, :macrocall, 3) && first.args[1] === Symbol("@eval")
                @assert !quoted
                d = method(first.args[3], true)
                return "(install $d $(body(rest, slot, quoted)))"
            end
            @assert isexpr(first, :(=), 2) && first.args[1] === :z
            return "(on returned $(body(first.args[2], slot, quoted)) $(body(rest, :z, quoted)))"
        elseif isexpr(node, :try, 3)
            action, name, handler = node.args
            @assert name in (:z, :e)
            return "(on raised $(body(action, slot, quoted)) $(body(handler, name, quoted)))"
        elseif isexpr(node, :if, 3)
            guard, l, r = node.args
            @assert isexpr(guard, :call, 2) && guard.args[1] === :iszero
            return "(ifZero $(arg(guard.args[2])) $(body(l, slot, quoted)) $(body(r, slot, quoted)))"
        elseif isexpr(node, :call) && node.args[1] !== :+
            callee = node.args[1]
            if callee === :throw
                @assert length(node.args) == 2
                return "(leave raised $(arg(node.args[2])))"
            end
            latest = callee == :(Base.invokelatest)
            args = latest ? node.args[2:end] : node.args
            @assert length(args) == 3
            name, a, b = args
            mode = latest ? "latest" : "ordinary"
            return "(send $mode $(ids[name]) $(arg(a)) $(arg(b)))"
        end
        "(leave returned $(arg(node)))"
    end

    foldl(defs; init="empty") do w, d
        "(put $(method(d, false)) invalid $w)"
    end
end
