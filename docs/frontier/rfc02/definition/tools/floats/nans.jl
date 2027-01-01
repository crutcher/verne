# Which NaN does each float intrinsic give, and where do Julia's interpreter and its compiled code give different ones? `rule` is what Floats.antt
# says: the bits of the answer, or `nothing` where the definition stops. It's asked against both for every combination of some special values.
# Run it with two processors, since compiled code depends on them:
#   julia --startup-file=no nans.jl; julia --startup-file=no -C x86-64 nans.jl
const I = Core.Intrinsics
U(::Type{Float64}) = UInt64; U(::Type{Float32}) = UInt32; U(::Type{Float16}) = UInt16
fraction(::Type{Float64}) = 52; fraction(::Type{Float32}) = 23; fraction(::Type{Float16}) = 10
b(x) = I.bitcast(U(typeof(x)), x)
quiet_bit(T) = one(U(T)) << (fraction(T) - 1)
signalling(x) = isnan(x) && b(x) & quiet_bit(typeof(x)) == 0
quieted(x) = b(x) | quiet_bit(typeof(x))
default(T) = b(-T(Inf)) | quiet_bit(T)
negative(x) = b(x) >> (8sizeof(x) - 1) == 1

const WHOLE = (:ceil_llvm, :floor_llvm, :trunc_llvm, :rint_llvm)
const ARITHMETIC = (:add_float, :sub_float, :mul_float, :div_float)
function rule(name, xs, answer)
    T = typeof(xs[1])
    if name in (:neg_float, :abs_float, :copysign_float) # only the sign changes, also of a NaN
        return T === Float16 && signalling(xs[1]) ? nothing : b(answer)
    elseif name in WHOLE
        any(signalling, xs) && return nothing
    elseif name in (:min_float, :max_float)
        any(signalling, xs) && return nothing
        x, y = xs
        !isnan(x) && isnan(y) && negative(x) == (name === :min_float) != negative(y) && return nothing
    elseif name in (:fma_float, :muladd_float)
        x, y, z = xs
        count(isnan, xs) + (isnan(I.mul_float(x, y)) && !isnan(x) && !isnan(y)) > 1 && return nothing
        name === :fma_float && signalling(z) && return nothing
    end
    for x in xs; isnan(x) && return quieted(x); end
    isnan(answer) ? default(T) : b(answer)
end

const STOPPED = Ref(0); const ASKED = Ref(0); const WRONG = Ref(0); const NEEDLESS = Ref(0)
function ask(name, xs)
    f = getfield(I, name); as = [Symbol(:a, k) for k in eachindex(xs)]
    i, c = f(xs...), Base.invokelatest(COMPILED[name, length(xs)], xs...)
    w = rule(name, xs, i); ASKED[] += 1
    if w === nothing
        STOPPED[] += 1; NEEDLESS[] += b(i) == b(c)
    elseif !(b(i) == w == b(c))
        WRONG[] += 1; WRONG[] < 20 && println(name, " ", typeof(xs[1]), " ", b.(xs), ": interpreter ", repr(b(i)), ", compiled ", repr(b(c)), ", the rule ", repr(w))
    end
end
const COMPILED = Dict{Tuple{Symbol,Int},Any}()
names = ((WHOLE..., :sqrt_llvm, :neg_float, :abs_float), (ARITHMETIC..., :min_float, :max_float, :copysign_float), (:fma_float, :muladd_float))
for k in 1:3, n in names[k]; as = [Symbol(:a, j) for j in 1:k]; COMPILED[n, k] = eval(:(($(as...),) -> I.$n($(as...)))); end
for T in (Float64, Float32, Float16)
    nan(sign, quiet, payload) = I.bitcast(T, b(sign ? -T(Inf) : T(Inf)) | (quiet ? quiet_bit(T) : zero(U(T))) | U(T)(payload))
    vs = (T(0), -T(0), T(1), -T(2), T(Inf), -T(Inf), nan(false, true, 0), nan(true, true, 0), nan(false, true, 5), nan(true, true, 9), nan(false, false, 3), nan(true, false, 6))
    for n in names[1], x in vs; ask(n, (x,)); end
    for n in names[2], x in vs, y in vs; ask(n, (x, y)); end
    for n in names[3], x in vs, y in vs, z in vs; ask(n, (x, y, z)); end
end
println(ASKED[], " calls: ", WRONG[], " not as the rule says, ", STOPPED[], " where it stops (", NEEDLESS[], " of them give one answer)")

# With a file name: the same calls as a module for AnTT, which asks Floats.antt itself. `rule` was right for all of them, so it gives the answers.
# The conversions stand here with what both gave, and where the two differ or the number doesn't fit, with a stop.
if !isempty(ARGS)
    WRONG[] == 0 || exit(1)
    size(T) = T === Float64 ? "double" : T === Float32 ? "single" : "half"
    option(w) = w === nothing ? "none" : "(some $(Int128(w)))"
    lists = [String[], String[], String[], String[]]
    for T in (Float64, Float32, Float16)
        nan(sign, quiet, payload) = I.bitcast(T, b(sign ? -T(Inf) : T(Inf)) | (quiet ? quiet_bit(T) : zero(U(T))) | U(T)(payload))
        vs = (T(0), -T(0), T(1), -T(2), T(Inf), -T(Inf), nan(false, true, 0), nan(true, true, 0), nan(false, true, 5), nan(true, true, 9), nan(false, false, 3), nan(true, false, 6))
        row(n, xs) = push!(lists[length(xs)], "($n, $(size(T)), $(join(Int128.(b.(xs)), ", ")), $(option(rule(n, xs, getfield(I, n)(xs...)))))")
        for n in names[1], x in vs; row(n, (x,)); end
        for n in names[2], x in vs, y in vs; row(n, (x, y)); end
        for n in names[3], x in vs, y in vs, z in vs; row(n, (x, y, z)); end
        for S in (Float64, Float32, Float16), x in vs
            sizeof(S) == sizeof(T) && continue
            n = sizeof(S) < sizeof(T) ? :fptrunc : :fpext; f = getfield(I, n)
            i, c = f(S, x), Base.invokelatest(eval(:(a -> I.$n($S, a))), x)
            b(i) == b(c) || error("$n $S $(b(x))")
            push!(lists[4], "($n, some $(size(S)), some $(size(T)), 0, $(Int128(b(x))), some $(Int128(b(i))))")
        end
        edges = (T(0.5), T(-0.5), T(-1), T(127.9), T(128), T(-128.9), T(-129), T(255.9), T(256), T(32767), T(-32768), T(65504), T(2.0^31), T(-2.0^31), T(2.0^63), T(-2.0^63), prevfloat(T(2.0^63)), T(2.0^64), prevfloat(T(2.0^64)), T(NaN), T(Inf))
        for S in (Int8, Int16, Int32, Int64), n in (:fptosi, :fptoui), x in edges
            f = getfield(I, n); i, c = f(S, x), Base.invokelatest(eval(:(a -> I.$n($S, a))), x)
            R = n === :fptosi ? S : unsigned(S)
            fits = isfinite(x) && typemin(R) <= trunc(BigInt, big(x)) <= typemax(R)
            fits && i != c && error("$n $S $x")
            push!(lists[4], "($n, none, some $(size(T)), $(8sizeof(S)), $(Int128(b(x))), $(fits ? "some $(Int128(reinterpret(unsigned(S), i)))" : "none"))")
        end
    end
    open(ARGS[1], "w") do io
        kinds = ("Intrinsic × Size × ℕ × Option ℕ", "Intrinsic × Size × ℕ × ℕ × Option ℕ", "Intrinsic × Size × ℕ × ℕ × ℕ × Option ℕ", "Intrinsic × Option Size × Option Size × ℕ × ℕ × Option ℕ")
        println(io, read(joinpath(@__DIR__, "Nans.antt"), String))
        for (k, l) in enumerate(lists), (j, part) in enumerate(Iterators.partition(l, 400))
            println(io, "\nabbrev pub rows_$(k)_$j : List ($(kinds[k]))\nrows_$(k)_$j =\n  ", join(part, " ∷\n  "), " ∷ []\n\npub right_$(k)_$j : every right_$k rows_$(k)_$j ≡ true\nright_$(k)_$j = refl")
        end
    end
    println(sum(length, lists), " rows")
end
