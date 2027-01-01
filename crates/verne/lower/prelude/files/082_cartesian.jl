# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/cartesian.jl:42-44
function _nloops(N::Int, itersym::Symbol, esc_rng::Bool, arraysym::Symbol, args::Expr...)
    _nloops(N, itersym, false, :(d->axes($(esc(arraysym)), d)), args...)
end

#@ base/cartesian.jl:46-71
function _nloops(N::Int, itersym::Symbol, esc_rng::Bool, rangeexpr::Expr, args::Expr...)
    if rangeexpr.head !== :->
        throw(ArgumentError("second argument must be an anonymous function expression to compute the range"))
    end
    if !(1 <= length(args) <= 3)
        throw(ArgumentError("number of arguments must be 1 ≤ length(args) ≤ 3, got $(length(args))"))
    end
    body = args[end]
    ex = Expr(:escape, body)
    for dim = 1:N
        itervar = inlineanonymous(itersym, dim)
        itervar = esc(itervar)
        rng = inlineanonymous(rangeexpr, dim)
        esc_rng && (rng = esc(rng))
        preexpr = length(args) > 1 ? esc(inlineanonymous(args[1], dim)) : nothing
        postexpr = length(args) > 2 ? esc(inlineanonymous(args[2], dim)) : nothing
        ex = quote
            for $itervar = $rng
                $preexpr
                $ex
                $postexpr
            end
        end
    end
    ex
end

#@ base/cartesian.jl:264-276
function inlineanonymous(ex::Expr, val)
    if ex.head !== :->
        throw(ArgumentError("not an anonymous function"))
    end
    if !isa(ex.args[1], Symbol)
        throw(ArgumentError("not a single-argument anonymous function"))
    end
    sym = ex.args[1]::Symbol
    ex = ex.args[2]::Expr
    exout = lreplace(ex, sym, val)
    exout = poplinenum(exout)
    exprresolve(exout)
end

#@ base/cartesian.jl:279-279
inlineanonymous(base::Symbol, ext) = Symbol(base,'_',ext)

#@ base/cartesian.jl:287-291
struct LReplace{S<:AbstractString}
    pat_sym::Symbol
    pat_str::S
    val::Int
end

#@ base/cartesian.jl:292-292
LReplace(sym::Symbol, val::Integer) = LReplace(sym, string(sym), val)

#@ base/cartesian.jl:294-294
lreplace(ex::Expr, sym::Symbol, val) = lreplace!(copy(ex), LReplace(sym, val), false, 0)

#@ base/cartesian.jl:296-300
function lreplace!(sym::Symbol, r::LReplace, in_quote_context::Bool, escs::Int)
    escs == 0 || return sym
    sym == r.pat_sym && return r.val
    Symbol(lreplace_string!(string(sym), r))
end

#@ base/cartesian.jl:302-342
function lreplace_string!(str::String, r::LReplace)
    i = firstindex(str)
    pat = r.pat_str
    j = firstindex(pat)
    matching = false
    local istart::Int
    while i <= ncodeunits(str)
        cstr = str[i]
        i = nextind(str, i)
        if !matching
            if cstr != '_' || i > ncodeunits(str)
                continue
            end
            istart = i
            cstr = str[i]
            i = nextind(str, i)
        end
        if j <= lastindex(pat)
            cr = pat[j]
            j = nextind(pat, j)
            if cstr == cr
                matching = true
            else
                matching = false
                j = firstindex(pat)
                i = istart
                continue
            end
        end
        if matching && j > lastindex(pat)
            if i > lastindex(str) || str[i] == '_'
                # We have a match
                return string(str[1:prevind(str, istart)], r.val, lreplace_string!(str[i:end], r))
            end
            matching = false
            j = firstindex(pat)
            i = istart
        end
    end
    str
end

#@ base/cartesian.jl:344-377
function lreplace!(ex::Expr, r::LReplace, in_quote_context::Bool, escs::Int)
    # Curly-brace notation, which acts like parentheses
    if !in_quote_context && ex.head === :curly && length(ex.args) == 2 && isa(ex.args[1], Symbol) && endswith(string(ex.args[1]::Symbol), "_")
        excurly = exprresolve(lreplace!(ex.args[2], r, in_quote_context, escs))
        if isa(excurly, Int)
            return Symbol(ex.args[1]::Symbol, excurly)
        else
            ex.args[2] = excurly
            return ex
        end
    elseif ex.head === :meta || ex.head === :inert
        return ex
    elseif ex.head === :$
        # no longer an executable expression (handle all equivalent forms of :inert, :quote, and QuoteNode the same way)
        in_quote_context = false
    elseif ex.head === :quote
        # executable again
        in_quote_context = true
    elseif ex.head === :var"hygienic-scope"
        # no longer our expression
        escs += 1
    elseif ex.head === :escape
        # our expression again once zero
        escs == 0 && return ex
        escs -= 1
    elseif ex.head === :macrocall
        # n.b. blithely go about altering arguments to macros also, assuming that is at all what the user intended
        # it is probably the user's fault if they put a macro inside here and didn't mean for it to get rewritten
    end
    for i in 1:length(ex.args)
        ex.args[i] = lreplace!(ex.args[i], r, in_quote_context, escs)
    end
    ex
end

#@ base/cartesian.jl:379-379
lreplace!(@nospecialize(arg), r::LReplace, in_quote_context::Bool, escs::Int) = arg

#@ base/cartesian.jl:383-383
poplinenum(arg) = arg

#@ base/cartesian.jl:384-399
function poplinenum(ex::Expr)
    if ex.head === :block
        arg_out = nothing
        for i in 1:length(ex.args)
            a = ex.args[i]
            if !(a isa LineNumberNode || a isa Expr && a.head === :line)
                if arg_out === nothing
                    arg_out = a
                else
                    return ex
                end
            end
        end
    end
    return arg_out === nothing ? ex : arg_out
end

#@ base/cartesian.jl:408-418
function exprresolve_arith(ex::Expr)
    if ex.head === :call
        callee = ex.args[1]
        if isa(callee, Symbol)
            if haskey(exprresolve_arith_dict, callee) && all(Bool[isa(ex.args[i], Number) for i = 2:length(ex.args)])
                return true, exprresolve_arith_dict[callee](ex.args[2:end]...)
            end
        end
    end
    false, 0
end

#@ base/cartesian.jl:419-419
exprresolve_arith(arg) = false, 0

#@ base/cartesian.jl:421-421
exprresolve_conditional(b::Bool) = true, b

#@ base/cartesian.jl:422-434
function exprresolve_conditional(ex::Expr)
    if ex.head === :call
        callee = ex.args[1]
        if isa(callee, Symbol)
            if callee ∈ keys(exprresolve_cond_dict) && isa(ex.args[2], Number) && isa(ex.args[3], Number)
                return true, exprresolve_cond_dict[callee](ex.args[2], ex.args[3])
            end
        end
    elseif Meta.isexpr(ex, :block, 2) && ex.args[1] isa LineNumberNode
        return exprresolve_conditional(ex.args[2])
    end
    false, false
end

#@ base/cartesian.jl:435-435
exprresolve_conditional(arg) = false, false

#@ base/cartesian.jl:437-437
exprresolve(arg) = arg

#@ base/cartesian.jl:438-473
function exprresolve(ex::Expr)
    for i = 1:length(ex.args)
        ex.args[i] = exprresolve(ex.args[i])
    end
    # Handle simple arithmetic
    can_eval, result = exprresolve_arith(ex)
    if can_eval
        return result
    elseif ex.head === :call && (ex.args[1] === :+ || ex.args[1] === :-) && length(ex.args) == 3 && ex.args[3] == 0
        # simplify x+0 and x-0
        return ex.args[2]
    end
    # Resolve array references
    if ex.head === :ref && isa(ex.args[1], Array)
        for i = 2:length(ex.args)
            if !isa(ex.args[i], Real)
                return ex
            end
        end
        return ex.args[1][ex.args[2:end]...]
    end
    # Resolve conditionals
    if ex.head === :if || ex.head === :elseif
        can_eval, tf = exprresolve_conditional(ex.args[1])
        if can_eval
            if tf
                return ex.args[2]
            elseif length(ex.args) == 3
                return ex.args[3]
            else
                return nothing
            end
        end
    end
    ex
end
