# Work out the tree of additions behind sum(A) for one length, from its answers alone. This assumes that there is one tree for each
# length, with every position once. Predictions on other numbers test that, and can't prove it.

@noinline observed(a::Vector{Float64}) = sum(a)

# After deleting zeros, the pair i,j meets first iff the unit survives.
function pairfirst!(a, i, j, k)
    a[i], a[j], a[k] = 0x1p54, -0x1p54, 1.0
    y = observed(a)
    a[i] = a[j] = a[k] = 0.0
    y == 1.0 && return true
    y == 0.0 && return false
    error("not a tree answer at length $(length(a)), indices $i,$j,$k")
end

# Node numbers 1:n are the leaves. The insertion of k creates node n+k-1.
# At each old fork, sample one leaf per child. If they meet before k,
# attach k above that fork. Otherwise descend into the child paired with k.
function recover!(a)
    n = length(a)
    left, right = zeros(Int, 2n-1), zeros(Int, 2n-1)
    rep = collect(1:2n-1)
    root, probes = 1, 0
    fill!(a, 0.0)
    for k in 2:n
        parent, node = 0, root
        while node > n
            l, r = left[node], right[node]
            i, j = rep[l], rep[r]
            probes += 1
            pairfirst!(a, i, j, k) && break
            parent = node
            probes += 1
            if pairfirst!(a, i, k, j)
                node = l
            else
                probes += 1
                @assert pairfirst!(a, j, k, i)
                node = r
            end
        end
        newnode = n+k-1
        left[newnode], right[newnode] = node, k
        rep[newnode] = rep[node]
        if parent == 0
            root = newnode
        elseif left[parent] == node
            left[parent] = newnode
        else
            @assert right[parent] == node
            right[parent] = newnode
        end
    end
    (; left, right, rep, root, probes)
end

# Produce a children-first order without recursion even for a long spine.
# Check every leaf, the outer splits, the fixed seed and short-vector order.
function validate(t, n)
    order = [t.root]
    for p in order
        if p > n
            push!(order, t.left[p], t.right[p])
        end
    end
    reverse!(order)
    @assert sort(order) == 1:2n-1
    lo, hi = collect(1:2n-1), collect(1:2n-1)
    height = zeros(Int, 2n-1)
    parent = zeros(Int, 2n-1)
    for p in order
        p <= n && continue
        l, r = t.left[p], t.right[p]
        parent[l] = parent[r] = p
        lo[p], hi[p] = min(lo[l], lo[r]), max(hi[l], hi[r])
        height[p] = 1 + max(height[l], height[r])
    end
    pending = [t.root]
    while !isempty(pending)
        p = pop!(pending)
        i, j = lo[p], hi[p]
        if j - i >= 1024
            l, r = t.left[p], t.right[p]
            m = (i + j) ÷ 2
            @assert (lo[l], hi[l], lo[r], hi[r]) == (i, m, m+1, j)
            push!(pending, l, r)
        elseif j > i
            @assert parent[i] == parent[i+1]
            if n < 16
                for k in j:-1:i+1
                    @assert t.right[p] == k
                    p = t.left[p]
                end
            end
        end
    end
    order, height
end

function replay(t, order, a)
    n = length(a)
    v = zeros(2n-1)
    copyto!(v, a)
    for p in order
        p > n && (v[p] = v[t.left[p]] + v[t.right[p]])
    end
    v[t.root]
end

# The pivot is 2^53. Each sibling supplies exactly one. Every addition
# on the path is a tie back to the pivot, losing h units in total.
function witness!(a, t, height)
    fill!(a, 0.0)
    p = t.root
    while p > length(a)
        l, r = t.left[p], t.right[p]
        if height[l] < height[r]
            l, r = r, l
        end
        a[t.rep[r]] = 1.0
        p = l
    end
    a[p] = 0x1p53
    @assert count(==(1.0), a) == height[t.root]
    @assert observed(a) == 0x1p53
end

function trial(n)
    a = zeros(n)
    t = recover!(a)
    order, height = validate(t, n)
    witness!(a, t, height)
    # Held-out inputs mix signs, magnitudes and noninteger significands.
    for seed in (13, 57, 107)
        for i in 1:n
            mantissa = ((seed*i*i + 11i) % 103 - 51) / 37
            a[i] = ldexp(mantissa, ((seed*i + 3i*i) % 83) - 41)
        end
        @assert isequal(observed(a), replay(t, order, a))
    end
    height[t.root], t.probes
end

function survey()
    @assert VERSION == v"1.14.0-rc1" && !get_zero_subnormals()
    @assert rounding(Float64) == RoundNearest
    heights, calls = Int[], 0
    sizes = [1:1024; 1025; 2048; 2049; 4097]
    for n in sizes
        h, probes = trial(n)
        calls += probes
        push!(heights, h)
    end
    m, size = findmax(heights[1:1024])
    println("lengths=", length(sizes), " triples=", calls, " replays=", 3 * length(sizes),
            " witnesses=", length(sizes), " max block height=", m, " first at n=", size)
    println(join(["$n=>$(heights[i])" for (i,n) in enumerate(sizes)
                  if n in (15,16,17,18,66,1023,1024,1025,2048,2049,4097)], " "))
end
