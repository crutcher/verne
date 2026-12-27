# Opaque closure replay can fail on an inlined C call even when the
# compiled closure runs. Both versions keep the string live for the load.
function inline_pointer(s::String)
    isempty(s) && return nothing
    GC.@preserve s unsafe_load(pointer(s))
end
function call_pointer(s::String)
    isempty(s) && return nothing
    GC.@preserve s unsafe_load((@noinline pointer(s)))
end

for f in (inline_pointer,call_pointer)
    ir = only(Base.code_ircode(f,(String,))).first
    c = count(x -> Meta.isexpr(x,:foreigncall), ir.stmts.stmt)
    ir.argtypes[1] = Tuple{}
    native = Core.OpaqueClosure(ir)
    interp = Core.OpaqueClosure(ir; do_compile=false)
    @assert getfield(native,:invoke) != getfield(interp,:invoke)
    s = "julia"
    b = Base.invokelatest(native,s)
    @assert b === codeunit(s,1)
    print(VERSION," ",f," foreign calls ",c," compiled ",b," interpreted ")
    try
        v = Base.invokelatest(interp,s)
        @assert v === b
        println(v)
    catch e
        occursin("requires the compiler", sprint(showerror,e)) || rethrow()
        println(sprint(showerror,e))
    end
end
