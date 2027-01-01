# Writes src/Unicode.antt: what Julia 1.14.0-rc2 knows of characters and of operators, asked from it, as lists.
#
#     julia -O1 --startup-file=no tools/unicode.jl RC2_SRC > src/Unicode.antt      # RC2_SRC: the `src` folder of its sources
VERSION == v"1.14.0-rc2" || error("this is for Julia 1.14.0-rc2")
const ALL = 0x000000:0x10ffff
asked(f) = @eval [Int(ccall($(QuoteNode(f)), UInt32, (UInt32,), c)) for c in ALL]

"Runs: where each begins, and its value."
runs(v) = [(i - 1, v[i]) for i in eachindex(v) if i == 1 || v[i] != v[i-1]]
"The same for a map of characters to characters: where a stretch that's moved as a whole begins, and where that goes."
moves(v) = [(i - 1, v[i]) for i in eachindex(v) if i == 1 || v[i] - v[i-1] != 1]

function filled(xs, width = 130)
    lines, line = String[], " "
    for (i, x) in enumerate(xs)
        s = string(x, i < length(xs) ? "," : "")
        length(line) + length(s) + 1 > width && (push!(lines, line); line = " ")
        line = string(line, " ", s)
    end
    join(push!(lines, line), "\n")
end
pairs_of(name, what, xs) = println("\n-- ", what, "\nabbrev pub ", name, " : List (ℕ × ℕ)\n", name, " = [\n", filled(string("(", a, ", ", b, ")") for (a, b) in xs), "\n]")
filled(g::Base.Generator) = filled(collect(g))

println("-- What Julia knows of characters and operators: tables that its C libraries hold, written by tools/unicode.jl from Julia 1.14.0-rc2's answers.")
println("from Prim.Native.Nat use ℕ, ◌+◌, ◌-◌")
println("from native.Bool use leb\nfrom std.Bool use Bool, cond, false, true\nfrom std.List use List, [], ◌∷◌")
println("""

-- the last run that begins at or before `c`, in a list of runs in order: where it begins, and its value
abbrev pub run_of : List (ℕ × ℕ) → ℕ → ℕ × ℕ → ℕ × ℕ
run_of [] c found = found
run_of ((a, v) ∷ l) c found = cond (leb a c) (run_of l c (a, v)) found

-- the value of a character, and the character that one becomes
abbrev pub value_at : List (ℕ × ℕ) → ℕ → ℕ
value_at l c = (run_of l c (0, 0)).1
abbrev pub moved_to : List (ℕ × ℕ) → ℕ → ℕ
moved_to l c = let (a, b) = run_of l c (0, 0) in b + (c - a)""")
pairs_of("categories", "Unicode's general categories, by utf8proc's numbers", runs(asked(:utf8proc_category)))
pairs_of("widths", "how many columns a character takes on a terminal", runs(asked(:utf8proc_charwidth)))
pairs_of("uppers", "upper case", moves(asked(:utf8proc_toupper)))
pairs_of("lowers", "lower case", moves(asked(:utf8proc_tolower)))
pairs_of("titles", "title case", moves(asked(:utf8proc_totitle)))
pairs_of("name_starts", "1 for a character that a name may begin with", runs(asked(:jl_id_start_char)))
pairs_of("name_chars", "1 for one that may follow", runs(asked(:jl_id_char)))
cased = asked(:utf8proc_islower) .+ 2 .* asked(:utf8proc_isupper)
pairs_of("cased", "1 for a lower-case character, 2 for an upper-case one", runs(cased))
# utf8proc keeps both in one word of a character's record: which kind of part of a whole it is, and what it does in Indic scripts
record(c) = unsafe_load(Ptr{UInt32}(ccall(:utf8proc_get_property, Ptr{Cvoid}, (Int32,), c)) + 20)
pairs_of("parts", "how a character joins its neighbours: its class, and 64 times its class in Indic scripts", runs([Int((record(c) >> 8) & 0xff) for c in ALL]))
kinds = [unsafe_string(ccall(:utf8proc_category_string, Cstring, (UInt32,), findfirst(c -> ccall(:utf8proc_category, Cint, (UInt32,), c) == k, ALL) - 1)) for k in 0:29]
println("\n-- the categories' names\nabbrev pub category_names : List (List ℕ)\ncategory_names = [\n", filled(string("[ ", join(codeunits(k), ", "), " ]") for k in kinds), "\n]")

# Operators: every word of the parser's lists that Julia says is one, with and without a dot
src = ARGS[1]
scheme = read(joinpath(src, "julia-parser.scm"), String)
lists = first(split(scheme[findfirst("(define prec-assignment", scheme)[1]:end], "(define (operator-precedence"))
# a symbol of Scheme's may stand between bars, with a backslash before a bar or a backslash in it: |\\|\\||
plain(w) = startswith(w, "|") && endswith(w, "|") ? replace(w[2:end-1], r"\\(.)" => s"\1") : w
words = unique(plain(m.match) for m in eachmatch(r"\|(?:\\.|[^|\\])*\||[^\s()'`,|;]+", replace(lists, r";[^\n]*" => "")))
is_operator(s) = ccall(:jl_is_operator, Cint, (Cstring,), s) != 0
precedence(s) = ccall(:jl_operator_precedence, Cint, (Cstring,), s)
is_syntactic(s) = ccall(:jl_is_syntactic_operator, Cint, (Cstring,), s) != 0
known(s) = !occursin('\0', s) && (is_operator(s) || precedence(s) != 0 || is_syntactic(s))
# those without a precedence: found by asking for every character up to U+2FFFF, and for the longer names
append!(words, ["!", "¬", "√", "∛", "∜", "'", "->", "..."])
ops = unique(o for w in words for o in (w, "." * w) if w != "" && known(o))
bytes_of(s) = string("[ ", join(codeunits(s), ", "), " ]")
suffixed(o) = known(o * "₁")
println("\n-- Julia's operators: the name, its precedence, whether the parser calls it an operator, whether it's one that a program can't define,\n-- and whether it may have a suffix, as in `+₁`")
println("abbrev pub operators : List (List ℕ × ℕ × Bool × Bool × Bool)\noperators = [")
println(join((string("  (", bytes_of(o), ", ", precedence(o), ", ", is_operator(o), ", ", is_syntactic(o), ", ", suffixed(o), ")") for o in ops), ",\n"), "\n]")
suffixes = [Int(c) for c in ALL if ccall(:jl_op_suffix_char, Cint, (UInt32,), c) != 0]
println("\n-- the characters of such a suffix\nabbrev pub suffixes : List ℕ\nsuffixes = [\n", filled(suffixes), "\n]")
