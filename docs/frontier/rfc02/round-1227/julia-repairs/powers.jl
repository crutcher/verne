# Cover every ordered pair of eight-bit inputs, including mixed signedness,
# invalid arguments and overflows. BigInt powers use only multiplication.
module Powers
function observe(op, a, x)
    try
        return op(a, x)
    catch err
        err isa Union{DomainError, OverflowError, InexactError} || rethrow()
        return typeof(err)
    end
end

function compare(op, ::Type{A}, ::Type{X}) where {A,X}
    n = errors = 0
    for a in typemin(A):typemax(A)
        # The base-two shortcut returns a power in the type of x.
        T = a == 2 ? X : A
        p = big(1)
        for x in typemin(X):typemax(X)
            expected = if op === gcd || op === lcm
                T = promote_type(A, X)
                exact = op(big(a), big(x))
                exact > typemax(T) ? OverflowError : T(exact)
            elseif x <= 0 || a <= 1 || x > typemax(T)
                DomainError
            else
                while p < x
                    p *= a
                end
                exact = op === prevpow && p > x ? div(p, big(a)) : p
                exact > typemax(T) ? OverflowError : T(exact)
            end
            actual = observe(op, a, x)
            n += 1
            if actual !== expected
                errors += 1
                errors == 1 && println("First difference for ", op, "(", a, ", ", x,
                                       ") got ", actual, " expected ", expected)
            end
        end
    end
    @assert n == 65536
    println(op, " ", A, " ", X, " cases=", n, " differences=", errors)
    return errors
end

function main()
    errors = 0
    for op in (nextpow, prevpow, gcd, lcm), A in (Int8, UInt8), X in (Int8, UInt8)
        errors += compare(op, A, X)
    end
    println("Pair differences: ", errors, "/1048576")
    "--baseline" in ARGS || @assert errors == 0
end
main()
end
