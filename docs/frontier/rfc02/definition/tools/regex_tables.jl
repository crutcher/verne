# Compares src/RegexTables.antt with the PCRE2 of the Julia that runs it: each character's class, and for each character all that match it without case.
#
#     julia -O1 --threads=16 regex_tables.jl     about a minute
const SCALARS = [c for c in 0:0x10ffff if !(0xd800 <= c <= 0xdfff)]
const TEXT = join(Char.(SCALARS))
const SOURCE = read(joinpath(@__DIR__, "../src/RegexTables.antt"), String)

# the digits of a table, and the character that four of them write
part(name) = codeunits(join(unescape_string(m[1]) for m in eachmatch(r"\"((?:[^\"\\]|\\.)*)\"", match(Regex("\n$name = \\[\n(.*?)\n\\]\n", "s"), SOURCE)[1])))
key(s, i) = foldl((a, k) -> 40a + s[i+k] - 48, 1:4; init = 0)

function classes()
    s = part("classes")
    from = [key(s, i) for i in 0:5:length(s)-1]
    is_in(c) = s[5 * searchsortedlast(from, c)] - 48
    # ASCII has a rule of its own, RegexClasses.kind
    kind(c) = c >= 128 ? is_in(c) : (c in 48:57) ? 2 : (c in 65:90 || c in 97:122 || c == 95) ? 1 : (c in 9:13 || c == 32) ? 3 : 0
    sum(((r"\d", (2,)), (r"\w", (1, 2)), (r"\s", (3,)))) do (r, kinds)
        found = Set(Int(m.match[1]) for m in eachmatch(r, TEXT))
        wrong = count(c -> (c in found) != (kind(c) in kinds), SCALARS)
        println(r.pattern, ": ", length(found), " characters, ", wrong, " wrong")
        wrong
    end
end

function pairs()
    s = part("aliases")
    mates = Dict(key(s, i) => sort!(unique!([key(s, i + 4j) for j in 0:3])) for i in 0:16:length(s)-1)
    wrong, cased = Threads.Atomic{Int}(0), Threads.Atomic{Int}(0)
    Threads.@threads :dynamic for c in SCALARS
        r = Regex(c < 128 ? "\\x" * string(c; base = 16, pad = 2) : string(Char(c)), "i")
        found = [Int(m.match[1]) for m in eachmatch(r, TEXT)]
        length(found) > 1 && Threads.atomic_add!(cased, 1)
        found == get(mates, c, [c]) || (Threads.atomic_add!(wrong, 1); println("U+", string(c; base = 16), ": ", found))
    end
    println("without case: ", cased[], " characters have others, ", wrong[], " wrong")
    wrong[]
end

exit(classes() + pairs() == 0 ? 0 : 1)
