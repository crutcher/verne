# Follow the constant operands of every checked body, including its other
# branches. Accept only the two forms of resolution used in this sample:
# a direct binding and a name exported by the sole module Main uses.
const operands = Set{GlobalRef}([GlobalRef(Main,:t001)])
function note(x)
    x isa GlobalRef && push!(operands,x)
    x isa Expr && foreach(note,x.args)
    x isa Core.ReturnNode && isdefined(x,:val) && note(x.val)
    x isa Core.GotoIfNot && note(x.cond)
    x isa Core.EnterNode && isdefined(x,:scope) && note(x.scope)
    nothing
end

# Reject a lying declaration or two declaration numbers that decode to
# the same TypeName. The archive's unrelated declarations need no key.
const seen_names = IdDict{Core.TypeName,Int}()
function identity_of(n)
    d=R.IMAGE[:types][n+1]
    u=Base.unwrap_unionall(R.declared(n))
    need(u isa DataType && d[:home]<length(R.IMAGE[:modules]),"unresolved type ",n)
    need(u.name.name===Symbol(R.text(d[:name])) && u.name.module===R.module_of(d[:home]), "type identity ",n)
    need(get!(seen_names,u.name,n)==n,"duplicate type number for ",u.name)
    if d[:builtin].head=="none"
        need(!(u <: Core.Builtin && isdefined(u,:instance)), "missing builtin")
    else
        b=String(nameof(u.instance))
        need(u <: Core.Builtin && R.present(d[:builtin]).head==get(Dict("==="=>"egal","<:"=>"subtype"),b,rstrip(b,'!')), "wrong builtin ",u)
    end
    if isprimitivetype(u)
        need(d[:kind].head=="primitive" && only(d[:kind].args)==8*sizeof(u),"primitive width ",u)
    end
end
function identities(t)
    if t isa R.Term
        t.head=="named" && identity_of(Int(t.args[1]))
        foreach(identities,t.args)
    elseif t isa Vector
        foreach(identities,t)
    end
end

function constants(events,start,live)
    bindings=Dict{GlobalRef,R.Term}()
    exported=Set{GlobalRef}()
    uses=Module[]
    for e in events[1:start]
        a=e.args
        if e.head=="means" || e.head=="exports"
            g=GlobalRef(R.module_of(a[1]),Symbol(R.text(a[2])))
            if e.head=="means"
                need(!haskey(bindings,g),"duplicate initial binding ",g)
                bindings[g]=a[3]
            else
                push!(exported,g)
            end
        elseif e.head=="uses" && a[1]==2
            push!(uses,R.module_of(a[2]))
        end
    end
    need(uses==[Base],"unsupported Main imports")
    dynamic=Set(Symbol(R.text(e.args[2])) for e in events[start+1:end] if e.head=="means")
    for g in operands
        origin=g
        if !haskey(bindings,g)
            origin=GlobalRef(Base,g.name)
            need(g.mod===Main && origin in exported && Base.isexported(Base,g.name), "unresolved global ",g)
        end
        value=bindings[origin]
        if g.mod===Main && g.name in dynamic
            need(value.head=="imported" && value.args[1]==1000001, "expected an initially absent name")
            continue
        end
        need(value.head=="constant","not a constant ",g)
        q=R.present(value.args[1])
        identities(q)
        w=first(live.points)
        need(Base.invoke_in_world(w,isconst,g.mod,g.name),"rc1 variable ",g)
        x=Base.invoke_in_world(w,getglobal,g.mod,g.name)
        need(R.val(q)===x, "different binding ",g)
    end
end
