# Capture the single optimized statement. Reject any additional work.
include("variables.jl")
identity_plan(p::Bool) = p

function read_plan(f)
    info, rt = only(code_typed(f, (Bool,)))
    @assert rt === Bool
    stmt = only(info.code)
    @assert stmt isa Core.ReturnNode && isdefined(stmt, :val)
    x = stmt.val
    if x isa Bool
        return "return (lit (bool $x))"
    end
    @assert x isa Core.Argument && x.n == 2
    "return (slot 2)"
end

println("from std.Bool use true, false")
println("from julia.State use Stmt, return, lit, slot")
println("from julia.Rows use bool")
for f in (branch, opposite, identity_plan)
    println("\nabbrev pub ", nameof(f), " : Stmt")
    println(nameof(f), " = ", read_plan(f))
end
