# Read Julia syntax without executing the test file. Interpret only the signed
# machine integer branches of the first test set and replay its binary rows.
function term(T, x, localx)
    x isa Integer && return x
    x === :x && !isnothing(localx) && return localx
    x == :(typemin(T)) && return typemin(T)
    x == :(typemax(T)) && return typemax(T)
    Meta.isexpr(x, :call) || error("unexpected term $x")
    op, args... = x.args
    vs = map(a -> term(T, a, localx), args)
    op === :T && return T(only(vs))
    op === :isqrt && return isqrt(only(vs))
    op === :- && return -(vs...)
    op === :+ && return +(vs...)
    error("unexpected operation $op")
end

function collectrows(T, node, localx=nothing)
    node isa LineNumberNode && return
    if Meta.isexpr(node, :block)
        for child in node.args
            collectrows(T, child, localx)
        end
    elseif Meta.isexpr(node, :if)
        @assert node.args[1] in (:(T <: Signed), :(T != BigInt), :(T <: Signed && T != BigInt))
        collectrows(T, node.args[2], localx)
    elseif Meta.isexpr(node, :let)
        b, body = node.args
        @assert Meta.isexpr(b, :(=)) && b.args[1] === :x
        collectrows(T, body, term(T, b.args[2], localx))
    elseif Meta.isexpr(node, :macrocall)
        name, site, args... = node.args
        throws = name === Symbol("@test_throws")
        if throws
            @assert length(args) == 2 && args[1] === :OverflowError
            call = args[2]
        else
            @assert name === Symbol("@test")
            test = only(args)
            @assert Meta.isexpr(test, :call, 3) && test.args[1] in (:⟷, :(===))
            call = test.args[2]
        end
        @assert Meta.isexpr(call, :call) && call.args[1] in (:gcd, :lcm)
        length(call.args) == 3 || return
        f = call.args[1] === :gcd ? gcd : lcm
        a, b = map(x -> term(T, x, localx), call.args[2:end])
        @assert a isa T && b isa T
        expected = throws ? :OverflowError : term(T, test.args[3], localx)
        actual = try
            f(a, b)
        catch e
            e isa OverflowError || rethrow()
            :OverflowError
        end
        @assert actual === expected (site, T, actual, expected)
        println(join((site.line, sizeof(T)*8, f, a, b, expected), '\t'))
    else
        error("unexpected statement $node")
    end
end

@assert VERSION == v"1.14.0-rc1"
tree = Meta.parseall(read(only(ARGS), String))
group = first(x for x in tree.args if Meta.isexpr(x, :macrocall) && x.args[1] === Symbol("@testset"))
@assert group.args[3] == "gcd/lcm"
suite = only(x for x in group.args[end].args if Meta.isexpr(x, :for))
@assert suite.args[1].args[1] === :T
for T in (Int8, Int16, Int32, Int64, Int128)
    @assert nameof(T) in suite.args[1].args[2].args
    collectrows(T, suite.args[2])
end
