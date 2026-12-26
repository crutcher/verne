# Compare executable versions of the statements with Base, including
# exceptions, object identity and effects. Give one method's basename to
# run just its checks. The samples have deterministic seeds per method.
using Random
const edges = [typemin(Int), typemin(Int)+1, -2^53-1, -2^53, -1, 0, 1, 2^53, 2^53+1, typemax(Int)-1, typemax(Int)]
function samples(test, name)
    isempty(ARGS) || name in ARGS || return
    rng = Xoshiro(20261226)
    for k in 1:1000
        test(k, rng)
    end
    haskey(ENV, "ANTT_CASES") || println(name, " 1000/1000")
end

# Tab-separated rows carry values or failure tags for the AnTT check.
# Report storage identity separately, since it isn't part of answer.
word(n::Int) = string(reinterpret(UInt64, n))
function emit(expr, value)
    haskey(ENV, "ANTT_CASES") && println(expr, "\t", value)
end

# Spell out each multiply then add. No call to a trig function here.
function horner(w, coeff)
    s = last(coeff)
    for k in length(coeff)-1:-1:1
        s = w * s + coeff[k]
    end
    s
end
function correction(t)
    z = t*t
    w = z*z
    p = z * horner(w, (3.33333333333329318027e-01, 1.42857142725034663711e-01,
            9.09088713343650656196e-02, 6.66107313738753120669e-02,
            4.97687799461593236017e-02, 1.62858201153657823623e-02))
    q = w * horner(w, (-1.99999999998764832476e-01, -1.11111104054623557880e-01,
            -7.69187620504482999495e-02, -5.83357013379057348645e-02, -3.65315727442169155270e-02))
    t*(p+q)
end
function radians(x)
    a = abs(x)
    if a >= 0x1p66
        return copysign(1.5707963267948966, x)
    elseif a < 7/16
        return a < 0x1p-27 ? x : x - correction(x)
    elseif a < 11/16
        t, hi, lo = (2*a-1)/(2+a), 4.63647609000806093515e-01, 2.26987774529616870924e-17
    elseif a < 19/16
        t, hi, lo = (a-1)/(a+1), 7.85398163397448278999e-01, 3.06161699786838301793e-17
    else
        error("no integer reciprocal reaches this interval")
    end
    copysign(hi - ((correction(t) - lo) - t), x)
end
bits(x::Float64) = reinterpret(UInt64, x)
const trig = unique([edges; -12:12; (2^27-2):(2^27+2); (-2^27-2):(-2^27+2)])
samples("acotd") do k, rng
    n = k <= length(trig) ? trig[k] : k <= 500 ? rand(rng, -2^27:2^27) : rand(rng, Int)
    expected = radians(1.0 / Float64(n)) * (180.0 / Float64(pi))
    @assert bits(acotd(n)) == bits(expected) n
    emit("answer " * word(n), bits(acotd(n)))
end

# One vector can start partway through a larger Memory. Keep an alias so
# the test also observes the cells outside the logical range.
vector_text(a) = isempty(a) ? "[]" : "[ " * join(word.(a), ", ") * " ]"
function window(rng, n, d, e)
    data = rand(rng, Int, d+n+e)
    v = Base.wrap(Array, Core.memoryref(data.ref, d+1), (n,))
    data, v
end
samples("fill") do k, rng
    n = k <= 33 ? k-1 : rand(rng, 0:48)
    d, e = rand(rng, 0:4), rand(rng, 1:4)
    data, a = window(rng, n, d, e)
    old = copy(data)
    x = k <= length(edges) ? edges[k] : rand(rng, Int)
    expr = "answer " * vector_text(a) * " " * word(x)
    @assert fill!(a, x) === a
    @assert length(a) == n
    @assert all(data[i] == (d < i <= d+n ? x : old[i]) for i in eachindex(data))
    emit(expr, vector_text(a))
end

# Include every exponent with a finite nonzero result, and both adjacent
# saturating values. Compare the complete table calculation in AnTT.
const powers = [collect(-324:309); setdiff(edges, -324:309)]
samples("exp10") do k, rng
    n = k <= length(powers) ? powers[k] : rand(rng, Int)
    z = exp10(n)
    @assert n < -323 ? bits(z) == 0 : n > 308 ? z == Inf : isfinite(z) && z > 0
    emit("answer " * word(n), bits(z))
end

samples("isassigned") do k, rng
    n = k <= 33 ? k-1 : k % 4 == 0 ? 1 : rand(rng, 0:50)
    data, a = window(rng, n, rand(rng, 0:4), rand(rng, 1:4))
    k <= length(edges) && n > 0 && (a[1] = edges[k])
    old = copy(data)
    actual = isassigned(a)
    @assert actual === (n == 1) && old == data
    @assert isassigned(Vector{Int}(undef, n)) === actual
    emit("answer " * vector_text(a), actual)
end

# Include shared storage, self-subtraction, both length orders and wrap
# in both directions. The oracle does the subtraction in Int128.
const empty_pairs = Ref(0)
const reused_storage = Ref(0)
samples("minus") do k, rng
    n = k < 5 ? 1 : k < 10 ? 0 : rand(rng, 0:24)
    m = k % 4 == 0 ? n+1 : k % 4 == 1 && k > 5 ? abs(n-1) : n
    data, a = window(rng, n, 1, 3)
    b = if k % 8 == 6
        a
    elseif k % 8 == 7
        Base.wrap(Array, Core.memoryref(data.ref, 3), (n,))
    else
        rand(rng, Int, m)
    end
    if k == 1
        a[1], b[1] = typemin(Int), 1
    elseif k == 2
        a[1], b[1] = typemax(Int), -1
    end
    saved, other = copy(data), copy(b)
    expr = "answer " * vector_text(a) * " " * vector_text(b)
    if length(a) == length(b)
        c = a -% b
        @assert c isa Vector{Int64} && c !== a && c !== b
        @assert c == [(Int128(x)-Int128(y)) % Int64 for (x,y) in zip(a,b)]
        # There is no cell to mutate in the empty case. Compare the
        # Memory objects directly, independently of header identity.
        if isempty(c)
            empty_pairs[] += 1
            if c.ref.mem === a.ref.mem || c.ref.mem === b.ref.mem
                reused_storage[] += 1
            end
        end
        emit(expr, "some " * vector_text(c))
        for i in eachindex(c)
            c[i] = ~c[i]
        end
    else
        e = try
            a -% b
        catch err
            err
        end
        @assert e isa DimensionMismatch
        emit(expr, "none")
    end
    @assert saved == data && other == b
end
if empty_pairs[] > 0
    println("minus reused input storage for ", reused_storage[], " of ", empty_pairs[], " empty pairs")
end

samples("search") do k, rng
    n = k <= 33 ? k-1 : rand(rng, 0:48)
    data, a = window(rng, n, rand(rng, 0:4), rand(rng, 1:4))
    if k % 3 == 0
        for i in eachindex(a)
            a[i] = rand(rng, -2:2)
        end
    end
    if n > 1 && k % 5 == 0
        a[1], a[end] = typemax(Int), typemin(Int)
    end
    iseven(k) && sort!(a)
    x = k <= length(edges) ? edges[k] : isodd(n) ? rand(rng, a) : rand(rng, Int)
    old = copy(data)
    z = searchsortedlast(a, x)
    @assert old == data && 0 <= z <= n
    if issorted(a)
        @assert z == count(y -> y <= x, a)
    end
    emit("answer " * vector_text(a) * " " * word(x), z)
end

samples("reshape") do k, rng
    n = k <= 6 ? (k-1) ÷ 2 : k % 4 == 1 ? 1 : rand(rng, 0:32)
    b = iseven(k) || k > 6 && k % 4 == 1
    data, a = window(rng, n, rand(rng, 0:4), rand(rng, 1:4))
    k <= length(edges) && n > 0 && (a[1] = edges[k])
    old = copy(data)
    expr = "answer " * vector_text(a) * " " * string(b)
    if n == Int(b)
        v = reshape(a, b)
        @assert v isa Vector{Int64} && v !== a && v.ref === a.ref
        @assert size(v) == (n,) && data == old
        emit(expr, "some " * vector_text(v))
        if b
            x = ~a[1]
            v[1] = x
            @assert a[1] == x
        end
    else
        e = try
            reshape(a, b)
        catch err
            err
        end
        @assert e isa DimensionMismatch && old == data
        emit(expr, "none")
    end
end
