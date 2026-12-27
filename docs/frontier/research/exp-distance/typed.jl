# Probe Julia's actual Float64 specialization. Print the ordinary
# and gradual underflow paths, with raw bits for literals. Fail if the control flow changes.
@assert VERSION in (v"1.14.0-rc1", v"1.14.0-rc2") && Sys.WORD_SIZE == 64
# The source files that were read for this proof. They are the same in rc1 and rc2.
using SHA
digest(name) = bytes2hex(open(sha256, Base.find_source_file(name)))
@assert digest("special/exp.jl") == "cf60d32538d87310a07fede9306ecaf53c62c15faae58f9737c989b8a0a020ff"
@assert digest("math.jl") == "a7a36b222f38e2d4cb20759a811d8bf01a22109d33a54429f71d626c1882672b"
@assert endswith(string(which(Base.exp, (Float64,)).file), "special/exp.jl")
ci, ret = only(code_typed(Base.exp, (Float64,); optimize=true))
@assert ret === Float64 && ci.slottypes[2] === Float64
code = ci.code
@assert length(code) == 56
for (i, dest) in ((27,49), (30,32), (33,35), (36,38), (40,49))
    @assert code[i] isa Core.GotoIfNot
    @assert code[i].cond === Core.SSAValue(i-1) && code[i].dest == dest
end
@assert code[55] isa Core.PhiNode
for (i, expected) in ((31,Core.Argument(2)), (34,Inf), (37,0.0))
    @assert code[i] isa Core.GotoNode && code[i].label == 55
    value = code[55].values[only(findall(==(i), code[55].edges))]
    @assert (value isa Core.BindingPartition ? value.restriction : value) === expected
end
for (i, id) in ((48,47), (54,53))
    @assert code[i] isa Core.GotoNode && code[i].label == 55
    returned = code[55].values[only(findall(==(i), code[55].edges))]
    @assert returned === Core.SSAValue(id)
end
@assert code[56] isa Core.ReturnNode && code[56].val === Core.SSAValue(55)

function operand(x)
    if x isa Core.Argument
        @assert x.n == 2
        return "x"
    elseif x isa Core.SSAValue
        return "v$(x.id)"
    elseif x isa Core.BindingPartition
        return operand(x.restriction)
    elseif x isa GlobalRef
        @assert x.mod === Core && x.name === :Int64
        return operand(Core.Int64)
    elseif x isa NTuple{256, UInt64}
        println("words ", join(string.(x; base=16, pad=16), " "))
        return "table"
    elseif x isa Float64
        return "f" * string(reinterpret(UInt64, x); base=16, pad=16)
    elseif x isa Union{Int64, UInt64}
        x isa Int64 && return "n" * string(reinterpret(UInt64, x))
        return "n$x"
    elseif x === UInt64 || x === Int64 || x === Int32 || x === Float64
        return string(x)
    end
    error("Unexpected operand type ", typeof(x))
end

for i in [1:26; 28:29; 32; 35; 38:39; 41:47; 49:53]
    node = code[i]
    @assert node isa Expr && node.head === :call
    callee = node.args[1]
    @assert callee isa Core.BindingPartition
    op = callee.restriction
    @assert op isa Core.IntrinsicFunction || op === Core.getfield
    args = operand.(node.args[2:end])
    println(i, " ", ci.ssavaluetypes[i], " ", nameof(op), " ", join(args, " "))
end
