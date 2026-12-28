# Load the trusted wrapper functions, then make one distinct zero-argument
# function per input file. None of these methods runs in the reader.
module Source
const def = normpath(joinpath(@__DIR__, "../../../definition"))
const yard = joinpath(def, "../yardstick")
Base.include_string(Main, read(joinpath(def,"prelude/Prelude.jl"),String), "Prelude.jl")
Base.include_string(Main, first(split(read(joinpath(yard,"wrapped.jl"),String),"let docs =")), "wrapped.jl")
entry(id) = Symbol(:t001_, id)

function program(dir, id)
    infos = Core.CodeInfo[]
    calls = Expr[]
    text = read(joinpath(dir,"inputs","$id.in"),String)
    for s in split(text, "\n\x01\n"; keepempty=false)
        endswith(rstrip(s),';') && error("unexpected suppression")
        forms = filter(x -> !(x isa LineNumberNode), Meta.parseall(s; mod=Main, filename="REPL").args)
        @assert length(forms)==1
        y = Meta.lower(Main,only(forms))
        if y isa Symbol || y isa GlobalRef
            g = y isa Symbol ? GlobalRef(Main, y) : y
            y = Meta.lower(Main, :(Core.getglobal($(g.mod), $(QuoteNode(g.name)))))
        end
        if Meta.isexpr(y,:thunk)
            ci = only(y.args)
            push!(infos,ci)
            step = :(ccall(:jl_eval_thunk, Any, (Any, Any, Cint), Main, $(QuoteNode(ci)), 1))
        else
            y isa Expr && error("not an expression input: ",y.head)
            step = y isa QuoteNode ? y : QuoteNode(y)
        end
        push!(calls, :(try
            x = $(Expr(:block,step))
            x === nothing || Base.invokelatest(yardstick_shows,x)
        catch e
            Base.invokelatest(yardstick_fails,e)
        end))
    end
    body = Expr(:block,LineNumberNode(1,Symbol("program.jl")),calls...,nothing)
    Core.eval(Main,Expr(:function,Expr(:call,entry(id)),body))
    infos
end
end
