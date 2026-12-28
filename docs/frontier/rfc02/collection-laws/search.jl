@assert VERSION == v"1.14.0-rc1" && Sys.WORD_SIZE == 64
# Test simultaneous recovery by looking up a sorted candidate using the
# first answers alone. No midpoint calculation enters the second test.
function paired()
    firstkey(a) = ntuple(i -> searchsortedfirst(a, i-3), 5)
    lastkey(a) = ntuple(i -> searchsortedlast(a, i-3), 5)
    for n in 0:8
        second = Dict{NTuple{5,Int},NTuple{5,Int}}()
        for minus in 0:n, plus in 0:n-minus
            b = vcat(fill(-1, minus), zeros(Int, n-minus-plus), ones(Int, plus))
            @assert !haskey(second,firstkey(b))
            second[firstkey(b)] = lastkey(b)
        end
        shared = crossed = gaps = 0
        for v in Iterators.product(ntuple(_ -> -1:1, n)...)
            a = Int[v...]
            left, right = firstkey(a), lastkey(a)
            @assert right[5] == n
            shared += second[left] == right
            crossed += any(left[i]-1 > right[i] for i in 1:5)
            gap = any(right[i] != left[i+1]-1 for i in 1:4)
            @assert gap == (second[left] != right)
            gaps += gap
        end
        @assert (shared == 3^n) == ispow2(n+1)
        println("length $n, $(3^n) vectors, $shared shared, $crossed crossed, $gaps inconsistent")
    end
end
paired()
let a = [0, -1]
    answers = [(searchsortedfirst(a, x)-1, searchsortedlast(a, x)) for x in -2:1]
    @assert answers == [(0,0), (0,0), (2,2), (2,2)]
    println("Adjacent words [0,-1], skipped counts at -2 through 1: ", answers)
end

# At a length that is not one less than a power of two, the first
# even subproblem gives different midpoints to the two searches.
for n in 0:1024
    k = n
    while isodd(k)
        k ÷= 2
    end
    @assert (k == 0) == ispow2(n+1)
    if k != 0
        a = fill(9,n)
        a[k÷2+1] = 0
        @assert searchsortedfirst(a,7)-1 > searchsortedlast(a,7)
    end
end
println("Checked a crossed pair at every non-perfect length through 1024")
