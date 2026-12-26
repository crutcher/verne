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

# Short circuiting includes both calls at the signed minimum.
samples("lcm") do k, rng
    b = iseven(k)
    n = k <= 2length(edges) ? edges[cld(k, 2)] : rand(rng, Int)
    v = try
        lcm(b, n)
    catch e
        e
    end
    if b && n == typemin(Int)
        @assert v isa OverflowError
    else
        @assert v isa Int64 && v == (b ? abs(Int128(n)) : 0)
    end
    emit("answer $b " * word(n), v isa Int64 ? "some " * word(v) : "none")
end

# Use the sum of the monomials, so the independent check runs forwards.
samples("evalpoly") do k, rng
    n = k <= 33 ? k-1 : rand(rng, 0:20)
    data, a = window(rng, n, rand(rng, 0:4), rand(rng, 1:4))
    x = k <= 2length(edges) ? edges[mod1(k, length(edges))] : rand(rng, Int)
    old = copy(data)
    v = try
        evalpoly(x, a)
    catch e
        e
    end
    @assert old == data
    if isempty(a)
        @assert v isa BoundsError && v.a === a && v.i == (0,)
    else
        @assert v isa Int64 && v == sum(a[i] * x^(i-1) for i in eachindex(a))
    end
    emit("answer " * vector_text(a) * " " * word(x), v isa Int64 ? "some " * word(v) : "none")
end

# Include the cutovers in the array reducer and lengths on either side.
const sizes = [0:17; 31; 32; 1023; 1024; 1025; 1026]
samples("minimum") do k, rng
    n = k <= length(sizes) ? sizes[k] : rand(rng, 0:35)
    data, a = window(rng, n, rand(rng, 0:4), rand(rng, 1:4))
    n > 0 && (a[end] = edges[mod1(k, length(edges))])
    n > 1 && k % 3 == 0 && (a[1] = a[end])
    old = copy(data)
    v = try
        minimum(a)
    catch e
        e
    end
    @assert old == data
    if isempty(a)
        @assert v isa ArgumentError
    else
        @assert v isa Int64 && v in a && all(x -> x >= v, a)
    end
    emit("answer " * vector_text(a), v isa Int64 ? "some " * word(v) : "none")
end

# Raw Char storage includes overlong encodings, surrogates, stray low
# bytes, missing continuations and runs of more than four leading ones.
const patterns = UInt32[0, 0x41000000, 0x41000001, 0x7f000000, 0x80000000,
    0xc0800000, 0xc2000000, 0xc2800000, 0xdfbf0000, 0xe0808000, 0xeda08000,
    0xf0808080, 0xf48fbfbf, 0xf4908080, 0xf7bfbfbf, 0xf8000000, 0xffffffff]
function character(k, rng)
    k <= length(patterns) && return reinterpret(Char, patterns[k])
    iseven(k) ? Char(rand(rng, 0:0x1fffff)) : reinterpret(Char, rand(rng, UInt32))
end
raw(c) = string(reinterpret(UInt32, c))

samples("chardiff") do k, rng
    a = character(k, rng)
    b = k <= length(patterns) ? 'a' : character(1001-k, rng)
    v = try
        a - b
    catch e
        e
    end
    @assert v isa Int64 || v isa Base.InvalidCharError{Char}
    emit("answer " * raw(a) * " " * raw(b), v isa Int64 ? "some " * word(v) : "none")
end

samples("argmax") do k, rng
    n = k <= 48 ? k-1 : rand(rng, 0:40)
    data, a = window(rng, n, rand(rng, 0:4), rand(rng, 1:4))
    if n > 1 && k % 3 == 0
        a[rand(rng, 1:n-1)] = a[end] = typemax(Int)
    elseif n > 0 && k % 5 == 0
        fill!(a, typemin(Int))
    end
    old = copy(data)
    v = try
        argmax(a)
    catch e
        e
    end
    @assert old == data
    if isempty(a)
        @assert v isa ArgumentError
    else
        @assert v isa Int64 && v == findfirst(==(maximum(a)), a)
    end
    emit("answer " * vector_text(a), v isa Int64 ? "some " * word(v) : "none")
end

const targets = [-1, 0, 1, 127, 128, 2047, 2048, 0xd800, 65535, 65536,
    0x10ffff, 0x110000, 2^21-1, 2^21, 2^31-1, 2^31, 2^32-1, 2^32]
const offsets = [edges; -2^31-1; -2^31; 2^31-1; 2^31]
samples("charadd") do k, rng
    c = character(k, rng)
    n = if k <= 2length(targets)
        c = isodd(k) ? 'A' : 'λ'
        Int(targets[cld(k, 2)]) - Int(c)
    elseif k <= 2(length(targets) + length(offsets))
        c = isodd(k) ? 'A' : 'λ'
        offsets[cld(k, 2)-length(targets)]
    elseif k <= 2(length(targets) + length(offsets)) + length(patterns)
        c = character(k - 2(length(targets) + length(offsets)), rng)
        1
    elseif k % 4 == 0
        rand(rng, -2097152:2097152) % Int
    else
        rand(rng, Int)
    end
    v = try
        n +% c
    catch e
        e
    end
    tag = v isa Char ? "character " * raw(v) :
        v isa Base.InvalidCharError{Char} ? "malformed" :
        v isa InexactError ? "inexact" :
        v isa Base.CodePointError ? "outside" : error(typeof(v))
    emit("answer " * word(n) * " " * raw(c), tag)
end

samples("malformed") do k, rng
    c = character(k, rng)
    v = Base.ismalformed(c)
    @assert v isa Bool
    emit("answer " * raw(c), string(v))
end

# The scalar copy fails at the first destination index.
# Keep the failed destinations alive. Compare header and Memory
# identity separately, since every vector here has the same contents.
let headers = Base.IdSet{Vector{Int64}}(), stores = Base.IdSet{Memory{Int64}}()
    samples("stack") do k, rng
        n = k <= length(edges) ? edges[k] : rand(rng, Int)
        err = try
            stack(n)
        catch e
            e
        end
        @assert err isa BoundsError && err.a isa Vector{Int64} && isempty(err.a)
        @assert err.i === (1,)
        @assert !(err.a in headers)
        push!(headers, err.a)
        push!(stores, err.a.ref.mem)
        emit("answer " * word(n), only(err.i))
    end
    isempty(headers) || println("stack distinct headers ", length(headers), ", distinct stores ", length(stores))
end

# Use repeated members to reach the end as well as mismatches at either end.
samples("issubset") do k, rng
    b = k <= length(edges) ? edges[k] : rand(rng, Int)
    n = k <= 3 ? k-1 : k % 97 == 0 ? 71 : rand(rng, 1:55)
    data, a = window(rng, n, rand(rng, 0:4), rand(rng, 1:4))
    if k % 5 != 0
        fill!(a, b)
        if n > 0 && k % 4 != 0
            a[k % 4 == 1 ? 1 : k % 4 == 2 ? n : rand(rng, 1:n)] = ~b
        end
    end
    old = copy(data)
    v = issubset(a, b)
    @assert v === (count(==(b), a) == n) && data == old
    emit("answer " * vector_text(a) * " " * word(b), v)
end

# Pair every signed edge with every other edge. On each side of the
# early-return and correction thresholds also take adjacent integers.
const legs = [(x, y) for x in edges for y in edges]
for x in (1, 2^26, 2^27, 2^52, 2^62, typemax(Int))
    for y in (round(Int, x * sqrt(eps()/2)), round(Int, x / sqrt(3.0)))
        for d in -2:2
            push!(legs, (x, y+d), (y+d, -x))
        end
    end
end
# The edge grid and neighbouring thresholds overlap at small legs.
unique!(legs)
samples("hypot") do k, rng
    x, y = k <= length(legs) ? legs[k] :
        k <= 500 ? (rand(rng, Int), rand(rng, -2^37:2^37)) : (rand(rng, Int), rand(rng, Int))
    v = hypot(x, y)
    @assert v isa Float64 && isfinite(v) && !signbit(v)
    emit("answer " * word(x) * " " * word(y), bits(v))
end

samples("extrema") do k, rng
    n = k <= length(sizes) ? sizes[k] : rand(rng, 2:50)
    data, a = window(rng, n, rand(rng, 0:4), rand(rng, 1:4))
    if n > 0
        a[1] = edges[mod1(k, length(edges))]
        k % 5 == 0 && fill!(a, k <= length(sizes) ? a[1] : rand(rng, Int))
        if n > 1000
            a[1] = typemax(Int)
            a[end] = typemin(Int)
        end
    end
    old = copy(data)
    v = try
        extrema(a)
    catch err
        err
    end
    @assert old == data
    if isempty(a)
        @assert v isa ArgumentError
        emit("answer []", "none")
    else
        ordered = sort(a)
        @assert v === (first(ordered), last(ordered))
        emit("answer " * vector_text(a), "some (" * word(v[1]) * ", " * word(v[2]) * ")")
    end
end

samples("all") do k, rng
    n = k <= length(edges) ? edges[k] : rand(rng, Int)
    size = k % 11 == 0 ? 0 : k % 5 == 0 ? 1 : rand(rng, 2:40)
    data, a = window(rng, size, rand(rng, 0:4), rand(rng, 1:4))
    isempty(a) || (a[1] = k <= 2 * length(edges) ? edges[mod1(k, length(edges))] : rand(rng, Int))
    old = copy(data)
    value = try
        all(n, a)
    catch err
        err
    end
    @assert old == data
    expr = "answer " * word(n) * " " * vector_text(a)
    if isempty(a)
        @assert value === true
        emit(expr, "none")
    else
        @assert value isa MethodError && value.f === n && value.args === (a[1],)
        emit(expr, "some (" * word(value.f) * ", " * word(only(value.args)) * ")")
    end
end

samples("maximum") do k, rng
    c = character(k, rng)
    v = maximum(c)
    @assert v isa Char && v === c
    emit("answer " * raw(c), raw(v))
end

samples("issorted") do k, rng
    n = k <= 4 ? k - 1 : k % 100 == 0 ? 128 : rand(rng, 4:48)
    data, a = window(rng, n, rand(rng, 0:4), rand(rng, 1:4))
    if n > 0
        a[1] = edges[mod1(k, length(edges))]
        if k % 8 == 0
            fill!(a, rand(rng, Int))
        elseif k % 5 != 0
            sort!(a)
            if n >= 2 && k % 4 < 2
                j = k % 2 == 0 ? 1 : n-1
                a[j], a[j+1] = typemax(Int), typemin(Int)
            end
        end
    end
    old = copy(data)
    reference = sort(a)
    v = issorted(a)
    @assert data == old && v === (a == reference)
    emit("answer " * vector_text(a), v)
end
