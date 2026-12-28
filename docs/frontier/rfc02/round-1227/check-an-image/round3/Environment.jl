# Check every declaration against the named rc1 type. The reader records
# opaque runtime fields whose exported type is Any. That is a limitation.
const known = [Core.eval(Main,Meta.parse(s)) for s in readlines(joinpath(Source.def,"tools/known.txt"))]
function declarations()
    modules=[R.module_of(i-1) for i in eachindex(R.IMAGE[:modules])]
    need(allunique(modules),"duplicate module")
    for (i,(_,p)) in enumerate(R.IMAGE[:modules])
        need(parentmodule(modules[i])===modules[p+1],"parent module ",i)
    end
    ds = R.IMAGE[:types]
    names = Base.IdSet{Core.TypeName}()
    for (i,d) in enumerate(ds)
        T=R.declared(i-1)
        i<=length(known) && need(known[i]===T,"wrong known type ",i)
        u=Base.unwrap_unionall(T)
        need(u isa DataType && !(u.name in names),"duplicate or unresolved type ",i," ",T)
        push!(names,u.name)
        R.bind(d[:params],T===Tuple ? [] : collect(TypeVar,u.parameters))
    end
    need(length(ds)>=length(known),"short type table")
    # Vector and similar aliases bind variables of their own. Structural
    # equality of two UnionAlls does not identify their open bodies. Tie
    # each exposed binder to the live constant before decoding a query.
    for e in R.IMAGE[:events]
        e.head=="means" || continue
        k,x,q=e.args
        q.head=="constant" && only(q.args).head=="some" || continue
        literal=R.present(only(q.args))
        literal.head=="typ" && only(literal.args).head=="every" || continue
        actual=getglobal(R.module_of(k),Symbol(R.text(x)))
        expr=only(literal.args)
        vars=R.Term[]
        live=TypeVar[]
        while expr.head=="every"
            need(actual isa UnionAll,"expected a binder for ",R.text(x))
            push!(vars,expr.args[1])
            push!(live,actual.var)
            actual=actual.body
            expr=expr.args[2]
        end
        R.bind(vars,live)
    end
    hidden=0
    for (i,d) in enumerate(ds)
        if d[:home]==2 && R.text(d[:name])=="#t001"
            d=copy(d)
            d[:name]=collect(codeunits("#"*String(R.wrapper[])))
        end
        hidden+=R.check_declaration(i-1,d)
    end
    hidden
end

function obj(r)
    need(r.head=="start","expected a startup reference")
    only(v for (k,v) in R.IMAGE[:heap] if r==k)
end
function output(q)
    # The yardstick's only external resource here is its simulated
    # file. It must be open and attached to standard output.
    r,t=q.args
    cell=obj(r)
    need(R.ty(t)===IO && R.ty(cell[:type])===IO,"stdout cell")
    v=R.present(only(cell[:cells]))
    need(v.head=="ref" && R.ty(v.args[1])===Base.Filesystem.File,"stdout reference")
    file=obj(v.args[2])
    need(R.ty(file[:type])===Base.Filesystem.File && length(file[:cells])==2,"file type")
    open,fd=map(x->R.val(R.present(x)),file[:cells])
    need(open===true && fd===Base.RawFD(1),"file descriptor")
end

# Pin both identity directions for the numeric tables used in printing.
function pin!(seen,r,x)
    k=Int(only(r.args))
    need(get!(seen[1],k,x)===x && get!(seen[2],x,k)==k,"table alias")
    obj(r)
end
function table!(seen,v,x)
    need(v.head=="ref" && R.ty(v.args[1])===typeof(x),"array reference")
    a=pin!(seen,v.args[2],x)
    need(R.ty(a[:type])===typeof(x) && length(a[:cells])==2,"vector type")
    item,shape=map(R.present,a[:cells])
    p=getfield(x,:ref)
    need(R.val(shape)===size(x) && item.head=="item" &&
         R.ty(item.args[1])===typeof(p) && item.args[3]+1==Core.memoryrefoffset(p),"array layout")
    mem=pin!(seen,item.args[2],p.mem)
    need(R.ty(mem[:type])===typeof(p.mem) && length(mem[:cells])==length(p.mem),"memory size")
    for (i,cell) in enumerate(mem[:cells])
        need(R.val(R.present(cell))===p.mem[i],"array element ",i)
    end
end

# Direct globals and exports from Base to Main are the only forms used.
function inference!(seen,literal,queries,c)
    need(literal.head=="ref" && R.ty(literal.args[1])===Proxy.Answers,"inference table")
    table=obj(literal.args[2])
    need(R.ty(table[:type])===Proxy.Answers,"table type")
    v=R.present(only(table[:cells]))
    checked=Set{DataType}()
    while v.head=="ref"
        r=obj(v.args[2])
        need(R.ty(v.args[1])===Proxy.Answer && R.ty(r[:type])===Proxy.Answer && length(r[:cells])==3,"inference entry")
        a,b,v=map(R.present,r[:cells])
        args=R.val(a)
        need(args isa Tuple && length(args)==2 && Base.issingletontype(typeof(args[1])) &&
             args[2] isa DataType && !Base.has_free_typevars(args[2]),"inference arguments")
        tt=Tuple{typeof(Core.Compiler.return_type),map(Core.Typeof,args)...}
        need(tt in queries && !(tt in checked),"extra or repeated inference entry ",tt)
        push!(checked,tt)
        actual=Base.invoke_in_world(c.world,Core.Compiler.return_type,args...)
        need(R.val(b)===actual,"wrong inference answer ",tt," ",actual)
    end
    need(R.val(v)===nothing && checked==queries,"incomplete inference table")
    empty!(queries)
end

function bindings(events,operands,queries,c)
    seen=(Dict{Int,Any}(),IdDict{Any,Int}())
    bindings=Set{GlobalRef}()
    exported=Set{GlobalRef}()
    uses=Int[]
    incomplete=Set{Int}()
    needed=Set{Int}()
    for e in events
        a=e.args
        if e.head=="means"
            mod=R.module_of(a[1])
            name=Symbol(R.text(a[2]))
            real=mod===Main && name===:t001 ? R.wrapper[] : name
            mod===Main || push!(needed,a[1])
            g=GlobalRef(mod,name)
            need(!(g in bindings),"repeated binding ",g)
            push!(bindings,g)
            q=a[3]
            if g===GlobalRef(Base,:stdout)
                need(q.head=="variable" && Core.get_binding_type(mod,name)===IO,"stdout type")
                output(q)
            elseif q.head=="constant" && only(q.args).head=="none"
                need(!isdefinedglobal(mod,real),"expected an absent binding ",g)
            else
                need(q.head=="constant","unknown global kind ",g)
                need(isconst(mod,real),"not constant ",g)
                x=getglobal(mod,real)
                literal=R.present(only(q.args))
                if g===GlobalRef(Proxy,:ANSWERS)
                    inference!(seen,literal,queries,c)
                    continue
                elseif x===im
                    need(literal.head=="struct" && R.ty(literal.args[1])===Complex{Bool} &&
                         Tuple(R.vals(literal.args[2]))===(Base.real(x),imag(x)),"imaginary unit")
                    continue
                end
                if x isa Union{Vector{UInt16},Vector{UInt64}}
                    table!(seen,literal,x)
                    continue
                end
                v=R.val(literal)
                # The definition has one representation for the bare
                # Vararg constructor and Vararg{Any} (DECISIONS.md:37).
                need(v===x || (x===Vararg && v===Vararg{Any}),"different constant ",g)
            end
        elseif e.head=="exports"
            g=GlobalRef(R.module_of(a[1]),Symbol(R.text(a[2])))
            need(Base.isexported(g.mod,g.name),"not exported: ",g)
            push!(exported,g)
        elseif e.head=="uses"
            a[1]==2 && push!(uses,a[2])
            a[2]==1000000 && push!(incomplete,a[1])
            need(a[1]==2 || a[2]==1000000,"unexpected import")
        else
            need(e.head=="adds","unexpected event ",e.head)
        end
    end
    need(uses==[1],"Main imports")
    need(issubset(needed,incomplete),"a partial module looks complete")
    need(isempty(queries),"no table for a compiler request")
    for g in operands
        g in bindings && continue
        b=GlobalRef(Base,g.name)
        need(g.mod===Main && b in bindings && b in exported &&
             getglobal(Main,g.name)===getglobal(Base,g.name),"unresolved reference ",g)
    end
    length(bindings)
end

function note(refs,x)
    x isa GlobalRef && push!(refs,x)
    x isa Expr && foreach(y->note(refs,y),x.args)
    x isa Core.ReturnNode && isdefined(x,:val) && note(refs,x.val)
    x isa Core.GotoIfNot && note(refs,x.cond)
    x isa Core.EnterNode && isdefined(x,:scope) && note(refs,x.scope)
    nothing
end
