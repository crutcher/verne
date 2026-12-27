# Run the public-name predicates from Julia and the very same C calls with
# a zero of the return type. Do not redefine any method in Base.
module Width
Base.include(Main, joinpath(ENV["EVAL_WORK"],"definition/tools/export.jl"))
const T = Main.Export.K
const z = Cint(0)
same_const(m::Module,s::Symbol) = ccall(:jl_is_const,Cint,(Any,Any),m,s) != z
same_deprecated(m::Module,s::Symbol) = ccall(:jl_is_binding_deprecated,Cint,(Any,Any),m,s) != z
function test(f,g,ns)
    w=Base.get_world_counter()
    before=after=positive=0
    for s in ns
        a,ta,x=T.run(identity,f,Any[Base,s],w)
        b,tb,y=T.run(identity,g,Any[Base,s],w)
        (!ta && !tb && x===y && x===f(Base,s)) || error(s)
        before+=a
        after+=b
        positive+=x
    end
    println(f," ",length(ns)," names, ",positive," true, ",before," and ",after," statements")
end
function main()
    ns=filter(s->isdefinedglobal(Base,s),Base.unsorted_names(Base))
    test(Base.isdeprecated,same_deprecated,ns)
    test(Base.isconst,same_const,filter(s->!Base.isdeprecated(Base,s),ns))
end
end
Width.main()
