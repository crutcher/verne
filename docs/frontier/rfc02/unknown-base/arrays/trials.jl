# Ask Julia for the functions of the first and second draw that have a theorem, and for the calls outside the draws,
# at lengths 0, 1, 2, 8 and 17. Write each answer, and the vector after the call, as an equation with the answer of the
# theorem. AnTT checks them.    julia trials.jl OUT DRAW FOLDS
const WORDS = Dict(
    0 => [Int64[]],
    1 => [[37], [0], [typemin(Int64)]],
    2 => [[5, 5], [3, -3], [1, typemax(Int64)]],
    8 => [[7, -2, 9, -2, 0, 1, typemax(Int64), 4], [6, 6, 6, 6, 6, 6, 6, 6], [2, 3, typemin(Int64), 5, -1, typemin(Int64), 1, 8]],
    17 => [collect(17:-1:1), [3, 9, -4, 9, -4, 0, 2, 2, 9, 1, -4, 5, 6, 7, 8, typemax(Int64), typemax(Int64)], fill(0, 17)])
const SIZES = [0, 1, 2, 8, 17]
places(n) = unique(Int64[0, 1, 2, n, n + 1, -1, typemin(Int64), typemax(Int64)])
rests(key, n) = key == "V" ? [()] : key == "VI" ? [(i,) for i in places(n)] : key == "VX" ? [(x,) for x in (0, -5, typemax(Int64))] :
    key == "VK" ? [(k,) for k in (3, 0, 6, -4, 1, typemin(Int64), typemax(Int64))] :
    key == "VXI" ? [(x, i) for i in places(n) for x in (99, -5)] : key == "VV" ? [(zeros(Int64, m),) for m in unique((0, 1, n))] :
    [(i, d) for i in places(n) for d in (99, -5)]
same_length(a, b) = length(a) == length(b)
contains_word(a, k) = any(==(k), a)

const TOLD = """
    -- What Julia $VERSION answered, written by trials.jl.
    from std.Bool use true, false
    from std.List use [], ◌∷◌
    from std.Path use refl, ◌≡◌
    from julia.State use typ
    from julia.Rows use int, bool, unit, tuple_of
    use julia.Known as K
    from openbase.Told use after, given, shown, value, vector, no_words, bounds, type_error, argument_error"""
digits_of(x::Int64) = string(reinterpret(UInt64, x))
argument(x::Int64) = digits_of(x)
argument(b::Vector{Int64}) = "$(length(b)) (given $(list(b)))"
value(::Nothing) = "unit"
value(x::Bool) = "bool $x"
value(x::Int64) = "int $(digits_of(x))"
value(x::Type) = x === Bool ? "typ K.Bool" : error("another type")
value(x::Tuple{}) = "tuple_of [] []"
value(x::Tuple{Vararg{Int64}}) = string("tuple_of [ ", join(("K.Int64" for _ in x), ", "), " ] [ ", join(value.(x), ", "), " ]")
list(xs) = isempty(xs) ? "[]" : string("[ ", join(digits_of.(xs), ", "), " ]")

seen(v::Vector{Int64}, a) = isempty(v) ? "no_words $(v === a)" : "vector $(v === a) $(v.ref.mem === a.ref.mem) (shown $(list(v)))"
seen(v, a) = "value ($(value(v)))"
seen(e::BoundsError, a) = "bounds $(e.a === a) ($(value(e.i)))"
seen(e::TypeError, a) = "type_error ($(value(e.expected))) ($(value(e.got)))"
seen(e::ArgumentError, a) = "argument_error"

function row(f, a, rest, before)
    answer = try f(before..., a, rest...) catch e e isa Union{BoundsError, TypeError, ArgumentError} ? e : rethrow() end
    "($(seen(answer, a)), $(seen(a, a)))"
end

table(file) = Dict(parse(Int, r[1]) => r for r in (split(l, '\t') for l in eachline(file) if !startswith(l, "#")))

function main(out, draw, folds)
    drawn, looped = table(draw), table(folds)
    named(r) = getglobal(Base, Symbol(r[2]))
    # The function, what stands before the vector, what comes after it, and where the answer of the theorem is.
    calls = Any[(named(drawn[id]), (), drawn[id][3], id == 6 ? "Zero.answer" : "Case$id.answer") for id in (1, 2, 3, 6, 8, 13, 14, 18, 20)]
    append!(calls, [(named(looped[id]), ((), (iszero,), (+,))[parse(Int, looped[id][3])], "V", "Fold$id.predicted") for id in (1, 3, 5, 7, 9, 10, 11, 12)])
    append!(calls, [(findmin, (), "V", "Fold13.predicted"), (fill!, (), "VX", "Sweep1.answer")])
    append!(calls, [(f, (), key, "Case$id.answer") for (f, key, id) in ((first, "V", 21), (last, "V", 22), (isempty, "V", 23), (getindex, "VI", 24), (setindex!, "VXI", 25), (same_length, "VV", 26), (any, "V", 28))])
    append!(calls, [(any, (p,), "V", "Predicates.$name") for (p, name) in ((iszero, "some_zero"), (isone, "some_one"), (isnegative, "some_negative"))])
    push!(calls, (contains_word, (), "VK", "Predicates.some_equal"))
    # The two known differences at length zero, so that a change is noticed.
    empty = Int64[]
    @assert zero(empty) !== empty && zero(empty).ref.mem === empty.ref.mem
    total = 0
    text = IOBuffer()
    for (f, before, key, name) in calls, n in SIZES
        left, right = String[], String[]
        for words in WORDS[n], rest in rests(key, n)
            push!(left, "after ($name $n (given $(list(words))) $(join(argument.(rest), ' ')))")
            push!(right, row(f, copy(words), rest, before))
        end
        total += length(left)
        lower = "$(replace(lowercase(chopsuffix(chopsuffix(name, ".answer"), ".predicted")), "." => "_"))_$n"
        println(text, "\npub $lower : [ ", join(left, ",\n    "), " ] ≡ [\n    ", join(right, ",\n    "), " ]\n$lower = refl")
    end
    open(out, "w") do io
        println(io, TOLD)
        for part in unique(split(call[4], '.')[1] for call in calls)
            println(io, "use openbase.$part as $part")
        end
        write(io, take!(text))
    end
    println("$total calls in Julia, for ", length(calls), " theorems at lengths ", join(SIZES, ", "))
end
abspath(PROGRAM_FILE) == (@__FILE__) && main(ARGS...)
