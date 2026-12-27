# Try both witnesses under the same preflight as round two. Export only
# calls that passed it. No new equality or change to Julia's exporter.
include("../../../definition/tools/export.jl")
include("../passes.jl")
include("../round2/guards.jl")
include("identity.jl")
const E = Export
cd(only(ARGS))
E.begin_the_world()
E.begin_with_the_known()
tests = E.Program[]
for f in (direct,swapped), b in (false,true)
    p = E.Program(f, () -> Any[b])
    E.try_out!(p)
    @assert isempty(p.why) && isempty(p.stops_at) && !p.defines && all(isempty,p.wrote)
    println(f, "(", b, ") native ",p.ended[2]," preflight ", isempty(p.note) ? "pass" : p.note)
    if isempty(p.note)
        push!(tests,p)
    end
end
@assert [p.f for p in tests] == [direct,swapped]
fa,fb = E.val(direct),E.val(swapped)
function proposal(p)
    ir = only(Base.code_ircode(p.f,(Bool,))).first
    @assert isempty(ir.new_nodes.stmts)
    println(p.f," raw IR ",ir.stmts.stmt)
    code = Any[translate(ir,s) for s in ir.stmts.stmt]
    @assert last(code) isa Core.ReturnNode && last(code).val === p.ended[2]
    Any[E.stmt(s,false) for s in code]
end
ca,cb = proposal.(tests)
g = E.gather(tests,Any[fa,fb,ca,cb])
E.write_file("src/Inputs.antt",g,io -> println(io,"-- Identity example, ",VERSION), function (io)
    for (name,v) in (("direct",fa),("swapped",fb))
        println(io,"\nabbrev pub $name : Val\n$name = ",E.whole(v))
    end
    for (name,c) in (("one",ca),("two",cb))
        println(io,"\nabbrev pub $name : List S.Stmt\n$name = ",E.whole(c))
    end
end)
println("A === B ",A === B,", A.var === B.var ",A.var === B.var)
println("same export name ", E.ty(A) === E.ty(B))
@assert A === B && A.var !== B.var
@assert E.ty(A) === E.ty(B)
