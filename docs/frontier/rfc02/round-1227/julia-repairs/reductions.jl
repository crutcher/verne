# Run with Julia 1.14. With no arguments, check every pair and every triple
# whose exact answer fits, plus all gcd overflows and lcm overflows ending in 2.
# For every overflow too, partition the first operand, e.g.
#   julia reductions.jl --complete Int8 -128:-97
#   julia reductions.jl --complete UInt8 0:31
# Repeat in disjoint ranges through 127 or 255. Append vector or vararg to
# restrict triple overflow checks to that calling convention. Add --baseline
# to print discrepancies without exiting unsuccessfully.

module Reductions

mutable struct Counts
    fit::Int
    overflow::Int
    checked_overflows::Int
    vararg_errors::Int
    vector_errors::Int
end
Counts() = Counts(0, 0, 0, 0, 0)

mutable struct Totals
    calls::Int
    mismatches::Int
    premature::Int
end

# Test the public methods on the narrow inputs. Count only OverflowError as
# an overflow. Other exceptions, including interrupts, stop the check.
function check_call!(totals, op::F, args::Tuple, expected, first_error) where F
    totals.calls += 1
    actual = try
        op(args...)
    catch e
        e isa OverflowError || rethrow()
        expected === OverflowError && return 0
        totals.premature += 1
        totals.mismatches += 1
        first_error && println(op, args, " raised OverflowError, expected ", expected)
        return 1
    end
    expected !== OverflowError && actual === expected && return 0
    totals.mismatches += 1
    first_error && println(op, args, " returned ", repr(actual), " expected ", expected)
    return 1
end

function check!(totals, counts, op::F, xs::NTuple{N,T}, buf, exact, mode) where {F,N,T}
    fits = exact <= typemax(T)
    if fits
        counts.fit += 1
    else
        counts.overflow += 1
        if mode === :fast && op === lcm && N == 3 && xs[3] != 2
            return
        end
        counts.checked_overflows += 1
    end
    expected = fits ? T(exact) : OverflowError
    if fits || mode !== :vector
        counts.vararg_errors += check_call!(totals, op, xs, expected, counts.vararg_errors == 0)
    end
    if fits || mode !== :vararg
        for i in 1:N
            buf[i] = xs[i]
        end
        counts.vector_errors += check_call!(totals, op, (buf,), expected, counts.vector_errors == 0)
    end
end

function report(op, T, n, expected_count, counts)
    @assert counts.fit + counts.overflow == expected_count
    println(op, " ", T, " arity=", n, " fit=", counts.fit,
            " overflow=", counts.overflow, " overflow_inputs_checked=", counts.checked_overflows,
            " vararg_errors=", counts.vararg_errors, " vector_errors=", counts.vector_errors)
end

function sweep(totals, op::F, ::Type{T}, firsts, mode) where {F,T}
    pairs, triples = Counts(), Counts()
    pairbuf, triplebuf = Vector{T}(undef, 2), Vector{T}(undef, 3)
    values = collect(typemin(T):typemax(T))
    wide = BigInt.(values)
    @assert length(values) == 256
    # Binary BigInt methods call GMP. Compute a row once per exact pair
    # result. Even the largest triple result is at most 255^3, so storing
    # the finished answers in Int is exact on either 32 or 64 bits.
    rows = Dict{Int,Vector{Int}}()
    for i in eachindex(values)
        a = values[i]
        a in firsts || continue
        for j in eachindex(values)
            b = values[j]
            pair = op(wide[i], wide[j])
            check!(totals, pairs, op, (a,b), pairbuf, Int(pair), :both)
            row = get!(rows, Int(pair)) do
                Int[op(pair,c) for c in wide]
            end
            for k in eachindex(values)
                check!(totals, triples, op, (a,b,values[k]), triplebuf, row[k], mode)
            end
        end
    end
    report(op, T, 2, length(firsts)*256, pairs)
    report(op, T, 3, length(firsts)*256^2, triples)
end

function main(args)
    baseline = "--baseline" in args
    args = filter(!=("--baseline"), args)
    totals = Totals(0, 0, 0)
    if isempty(args)
        println("All pairs and representable triples. All gcd overflows and lcm triple overflows ending in 2.")
        for T in (Int8, UInt8), op in (gcd, lcm)
            sweep(totals, op, T, Int(typemin(T)):Int(typemax(T)), :fast)
        end
    else
        length(args) in (3,4) && args[1] == "--complete" ||
            error("Expected --complete Int8|UInt8 low:high [both|vector|vararg]")
        T = Dict("Int8"=>Int8, "UInt8"=>UInt8)[args[2]]
        bounds = parse.(Int, split(args[3], ':'))
        length(bounds) == 2 && typemin(T) <= bounds[1] <= bounds[2] <= typemax(T) ||
            error("Expected a nonempty range inside $T")
        firsts = bounds[1]:bounds[2]
        mode = length(args) == 3 ? :both : Symbol(args[4])
        mode in (:both, :vector, :vararg) || error("Expected both, vector or vararg")
        println("First operand in ", firsts, " with triple overflow checks for ", mode)
        for op in (gcd, lcm)
            sweep(totals, op, T, firsts, mode)
        end
        if mode === :both
            @assert totals.calls == 4 * length(firsts) * (256 + 256^2)
        end
    end
    println("Calls ", totals.calls, " mismatches ", totals.mismatches,
            " premature overflows ", totals.premature)
    baseline || iszero(totals.mismatches) || exit(1)
end

main(ARGS)
end
