# Generate candidate Julia text from parsed prompts. The emitter has no
# access to the reference answers. Each replacement needs its own proof.
module Lower
mutable struct File
    lines::Vector{String}
    serial::Int
    env::Dict{Symbol,Any}
end
File() = File(String[],0,Dict())
emit(f,s) = push!(f.lines,s)
fresh(f) = (f.serial += 1; "v"*string(f.serial))
call(x,n) = Meta.isexpr(x,:call) && x.args[1] == n
args(x) = filter(y->!(y isa LineNumberNode),x.args)
and(xs) = isempty(xs) ? "true" : "("*join(xs," && ")*")"
or(xs) = isempty(xs) ? "false" : "("*join(xs," || ")*")"

# An array has two independent observations. Its handle is fresh, its
# data is a tuple. Copying the pair for an alias preserves the handle.
struct ArrayValue
    name::String
    n::Int
end
function array(f,x)
    vals = x.head == :ref ? x.args[2:end] : x.args
    fields = [string(y) for y in vals]
    x.head == :ref && x.args[1] == :Int8 && (fields=["Int8($y)" for y in fields])
    t = isempty(vals) ? "()" : "("*join(fields,", ")*",)"
    v=fresh(f)
    emit(f,"$v = ($(f.serial), $t)")
    ArrayValue(v,length(vals))
end
items(v) = ["$(v.name)[2][$i]" for i in 1:v.n]
handle(x) = x isa ArrayValue ? "$(x.name)[1]" : "(0, $x)[1]"
function val(f,x)
    x isa Symbol && return get(f.env,x,string(x))
    x isa Expr || return string(x)
    x.head in (:vect,:hcat,:vcat,:ref) && return array(f,x)
    call(x,:convert) && x.args[2]==:(Vector{Int}) && return val(f,x.args[3])
    error("unsupported value ",x)
end
eq(x,y) = "same($x, $y)"
member(x,ys) = or([eq(x,y) for y in ys])
function scan(a,b,k)
    # Short fixed patterns. Let the target decide each comparison.
    r="nothing"
    for i in reverse(k:length(b)-length(a)+1)
        ok=and(["($(a[j]) == $(b[i+j-1]))" for j in eachindex(a)])
        r="($ok ? ($i:$(i+length(a)-1)) : $r)"
    end
    r
end
function imagpart(x)
    call(x,:complex) && return string(x.args[3])
    call(x,:*) && x.args[3]==:im && return string(x.args[2])
    (call(x,:+) || call(x,:-)) && return "("*imagpart(x.args[2])*string(x.args[1])*imagpart(x.args[3])*")"
    x isa Number || x===:Inf || error("unknown real ",x)
    "0"
end
function expression(f,x)
    op=x.args[1]
    a=x.args[2:end]
    if op in (:ismutable,:isimmutable)
        h=handle(val(f,only(a)))
        return op==:ismutable ? "$h != 0" : "$h == 0"
    elseif op==:isreal
        xs=Meta.isexpr(only(a),:vcat) ? only(a).args : a
        return and(["("*imagpart(t)*" == 0)" for t in xs])
    elseif op in (:first,:last)
        t=only(a)
        if call(t,:(:))
            l,s,h=t.args[2:end]
            return op==:first ? "($l, $s, $h)[1]" : "($l + $s * div($h - $l, $s))"
        end
        v=val(f,t)
        return "$(v.name)[2][$(op==:first ? 1 : v.n)]"
    elseif op==:isempty
        return "length($(val(f,only(a)).name)[2]) == 0"
    elseif op in (:(===),:≢)
        call(a[1],:findnext) && return "("*expression(f,a[1])*" === nothing)"
        u,v=val.(Ref(f),a)
        same="("*handle(u)*" === "*handle(v)*")"
        return op==:≢ ? "!$same" : same
    elseif op in (:(==),:isequal)
        u,v=val.(Ref(f),a)
        if u isa ArrayValue
            return and([op==:isequal ? eq(p,q) : "($p == $q)" for (p,q) in zip(items(u),items(v))])
        elseif :missing in a
            # Use nothing as the absent value and a symbol for its display.
            return op==:isequal ? "same(nothing, nothing)" :
                "compare(nothing, nothing)"
        end
        return op==:isequal ? eq(u,v) : string(x)
    elseif op in (:issubset,:⊆,:⊇,:isdisjoint,:isperm)
        u=items(val(f,a[1]))
        v=op==:isperm ? string.(1:length(u)) : items(val(f,a[2]))
        op in (:⊇,:isperm) && ((u,v)=(v,u))
        return and([(op==:isdisjoint ? "!" : "")*member(p,v) for p in u])
    elseif op==:allunique
        xs=items(val(f,last(a)))
        length(a)==2 && (xs=["($p < 0 ? -$p : $p)" for p in xs])
        return and(["!"*eq(xs[i],xs[j]) for i in eachindex(xs) for j in 1:i-1])
    elseif op==:findnext
        return scan(items(val(f,a[1])),items(val(f,a[2])),a[3])
    elseif op==:peek || (op==:sum && only(a) isa Symbol)
        v=val(f,only(a))
        op==:peek && return "$(v.name)[2][cursor]"
        return join(["(cursor <= $i ? $p : 0)" for (i,p) in enumerate(items(v))]," + ")
    elseif op in (:sum,:reduce)
        v=val(f,last(a))
        flag=op==:sum ? "+" : string(a[end-1])
        xs=items(v)
        op==:sum && (xs=["Int($p)" for p in xs])
        if Meta.isexpr(first(a),:parameters)
            pushfirst!(xs,string(only(a[1].args).args[2]))
        end
        isempty(xs) && error("no seed")
        return foldl((l,r)->"($l $flag $r)",xs)
    end
    error("unknown operation ",op)
end

# Handle the few statement shapes that need values carried between inputs.
function statement(f,x)
    if Meta.isexpr(x,:toplevel) || Meta.isexpr(x,:block)
        return last(map(y->statement(f,y),args(x)))
    elseif Meta.isexpr(x,:(=))
        name,r=x.args
        if name isa Expr
            # Pass the dynamic binding explicitly to a one-parameter method.
            b=only(args(r))
            call(b,:+) && Meta.isexpr(b.args[2],:ref) || error("not a scoped addition")
            emit(f,"$(name.args[1])(binding, $(name.args[2])) = binding + $(b.args[3])")
        elseif call(r,:(AtomicMemory{Int}))
            f.env[name]=:storage
        else
            call(r,:(Iterators.Stateful)) && (r=r.args[2])
            v=val(f,r)
            emit(f,"$name = "*(v isa ArrayValue ? v.name : v))
            f.env[name]=v isa ArrayValue ? ArrayValue(string(name),v.n) : string(name)
        end
        return nothing
    elseif Meta.isexpr(x,:for)
        (var,iter)=x.args[1].args
        data=val(f,iter).name
        stop=only(args(x.args[2]))
        Meta.isexpr(stop,:||) && Meta.isexpr(stop.args[2],:break) || error("loop")
        emit(f,"""function consume(t)
    p = 1
    while p <= length(t)
        $var = t[p]
        p = p + 1
        $(stop.args[1]) || break
    end
    p
end
cursor = consume($data[2])""")
        return nothing
    elseif Meta.isexpr(x,:macrocall)
        m=x.args[1]
        lastarg=x.args[end]
        if m==Symbol("@with")
            binding=x.args[end-1].args[3]
            body=Meta.isexpr(lastarg,:block) ? args(lastarg) : Any[lastarg]
            for stmt in body[1:end-1]; statement(f,stmt); end
            fn,arg=last(body).args
            return "$fn($binding, $arg)"
        end
        m in (Symbol("@atomic"),Symbol("@atomicswap")) || error("macro")
        write=Meta.isexpr(lastarg,:(=))
        r=write ? lastarg.args[1] : lastarg
        name,i=r.args
        f.env[name]==:storage || error("not a local allocation")
        slot="$(name)_$i"
        old=slot
        if m==Symbol("@atomicswap")
            old=fresh(f)
            emit(f,"$old = $slot")
        end
        write && emit(f,"$slot = $(lastarg.args[2])")
        return old
    elseif Meta.isexpr(x,:using) || Meta.isexpr(x,:const)
        return nothing
    end
    expression(f,x)
end
function compile(text)
    f=File()
    for prompt in split(text,"\n\x01\n";keepempty=false)
        v=statement(f,Meta.parseall(String(prompt)))
        if !endswith(rstrip(prompt),";") && v!==nothing
            emit(f,"println($v)")
        end
    end
    # For the numeric literals here, equality plus bit identity handles
    # canonical NaNs. Keep negative zero apart even across numeric types.
    any(l->occursin("same(",l),f.lines) && pushfirst!(f.lines,
        "same(x, y) = x === y || (x == y && !(x === -0.0) && !(y === -0.0))")
    any(l->occursin("compare(",l),f.lines) && pushfirst!(f.lines,
        "compare(x, y) = (x === nothing || y === nothing) ? :missing : x == y")
    join(f.lines,"\n")*"\n"
end
end
if abspath(PROGRAM_FILE)==@__FILE__
    for l in eachline(joinpath(ARGS[2],"selected.tsv"))
        id=split(l,'\t')[1]
        text=read(joinpath(ARGS[1],"in",id*".in"),String)
        try
            write(joinpath(ARGS[2],id*".jl"),Lower.compile(text))
        catch e
            println(stderr,id," ",sprint(showerror,e))
        end
    end
end
