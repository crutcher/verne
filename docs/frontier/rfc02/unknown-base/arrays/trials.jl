# Ask Julia for the ten drawn functions and the three predicates of `any`, at lengths 0, 1, 2 and 8. Write each answer, and the
# vector after the call, as an equation with the answer of the theorem. AnTT checks them.    julia trials.jl OUT DRAW
const WORDS = Dict(
    0 => [Int64[]],
    1 => [[37], [0], [typemin(Int64)]],
    2 => [[5, 5], [3, -3], [1, typemax(Int64)]],
    8 => [[7, -2, 9, -2, 0, 1, typemax(Int64), 4], [6, 6, 6, 6, 6, 6, 6, 6], [2, 3, typemin(Int64), 5, -1, typemin(Int64), 1, 8]])
const SIZES = [0, 1, 2, 8]
places(n) = unique(Int64[0, 1, 2, n, n + 1, -1, typemin(Int64), typemax(Int64)])

digits_of(x::Int64) = string(reinterpret(UInt64, x))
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

function main(out, draw)
    rows = [split(l, '\t') for l in eachline(draw) if !startswith(l, "#")]
    calls = Any[(getglobal(Base, Symbol(r[2])), r[3], id in (6, 11) ? ("Fill", "Minimum")[1 + (id == 11)] : "Case$id")
        for id in (1, 2, 3, 6, 8, 11, 13, 14, 18, 20) for r in rows if r[1] == string(id)]
    @assert length(calls) == 10
    append!(calls, [(any, "FV", "Any$i") for i in 1:3])
    # The two known differences at length zero, so that a change is noticed.
    empty = Int64[]
    @assert zero(empty) !== empty && zero(empty).ref.mem === empty.ref.mem
    total = 0
    text = IOBuffer()
    for (f, key, name) in calls, n in SIZES
        left, right = String[], String[]
        for words in WORDS[n], rest in (key in ("V", "FV") ? [()] : key == "VI" ? [(i,) for i in places(n)] : [(i, d) for i in places(n) for d in (99, -5)])
            before = key == "FV" ? ((iszero, isone, isnegative)[parse(Int, name[end:end])],) : ()
            data = "(given $(list(words)))"
            push!(left, "after (" * (name == "Fill" ? "Fill.answer $n $data" : name == "Minimum" ? "Minimum.predicted $n $data" :
                key == "FV" ? "$name.predicted $n $data" : "$name.answer $n $data $(join(digits_of.(rest), ' '))") * ")")
            push!(right, row(f, copy(words), rest, before))
        end
        total += length(left)
        lower = "$(lowercase(name))_$n"
        println(text, "\npub $lower : [ ", join(left, ",\n    "), " ] ≡ [\n    ", join(right, ",\n    "), " ]\n$lower = refl")
    end
    open(out, "w") do io
        println(io, "-- What Julia $VERSION answered, written by trials.jl.\nfrom std.Bool use true, false\nfrom std.List use [], ◌∷◌\nfrom std.Path use refl, ◌≡◌")
        println(io, "from julia.State use typ\nfrom julia.Rows use int, bool, unit, tuple_of\nuse julia.Known as K")
        println(io, "from openbase.Told use after, given, shown, value, vector, no_words, bounds, type_error, argument_error")
        for (_, _, name) in calls println(io, "use openbase.$name as $name") end
        write(io, take!(text))
    end
    println("$total calls in Julia, for ", length(calls), " theorems at lengths ", join(SIZES, ", "))
end
main(ARGS...)
