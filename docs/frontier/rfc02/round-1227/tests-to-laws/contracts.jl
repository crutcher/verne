# Two contracts in ordinary Julia. k counts the elements on the left.
# These are tests. The two corresponding AnTT predicates are written separately.
function split_at(a, k, left)
    0 <= k <= length(a) && all(i -> left(a[i]) == (i <= k), eachindex(a))
end

function first_contract(a::Vector{Int64}, x::Int64)
    r = searchsortedfirst(a, x)
    split_at(a, r-1, v -> v < x)
end

function last_contract(a::Vector{Int64}, x::Int64)
    r = searchsortedlast(a, x)
    split_at(a, r, v -> v <= x)
end

# A local law and an independent test of the input alone.
function bracket(a, k, left)
    0 <= k <= length(a) && (k == 0 || left(a[k])) &&
        (k == length(a) || !left(a[k+1]))
end

function first_break(a, left)
    for i in 1:(length(a)-1)
        !left(a[i]) && left(a[i+1]) && return i
    end
    nothing
end

function check(a, x, verbose=false)
    before = copy(a)
    f = searchsortedfirst(a, x)
    l = searchsortedlast(a, x)
    passes = 0
    for (k, left, contract) in ((f-1, v -> v < x, first_contract),
                                (l, v -> v <= x, last_contract))
        @assert bracket(before, k, left)
        i = first_break(before, left)
        ok = contract(a, x)
        @assert ok == split_at(before, k, left) == isnothing(i)
        if !isnothing(i)
            @assert all(j -> !split_at(before, j, left), 0:length(a))
        end
        passes += ok
        if verbose
            println(nameof(contract), " a=", a, " x=", x, " cut=", k,
                " split=", ok, " break=", i)
        end
    end
    @assert a == before
    passes
end

function main()
    println("Julia ", VERSION)
    @assert check([2,0], 1, true) == 0
    @assert check([1,0,3,2], 2, true) == 1
    alphabet = Int64[typemin(Int64), -1, 0, 1, typemax(Int64)]
    vectors = calls = passed = unsorted_passed = 0
    for n in 0:4
        for xs in Iterators.product(ntuple(_ -> alphabet, n)...)
            a = Int64[xs...]
            vectors += 1
            for x in alphabet
                count = check(a, x)
                calls += 2
                passed += count
                unsorted_passed += issorted(a) ? 0 : count
            end
        end
    end
    println("vectors=", vectors, " contracts=", calls,
        " bracket=", calls, " split=", passed, " break=", calls-passed,
        " unsorted_splits=", unsorted_passed)
end

abspath(PROGRAM_FILE) == (@__FILE__) && main()
