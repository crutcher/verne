# The inventory's detectors' cases (#1992, #2541): runs inventory_split.jl over one statement a case, and
# checks the forms it marks: each case lists tokens that must be marked and tokens that must not. Prints
# each failing case, then `ok N` or `FAILED k of N`. `tools/typescript/src/inventory.ts split` runs it first.
#
#     tools/shell/probe.sh --mem 1G tools/shell/julia_probe.sh tools/julia/inventory_split_test.jl
const SPLIT = isempty(ARGS) ? joinpath(@__DIR__, "inventory_split.jl") : abspath(ARGS[1])

const CASES = [
    # destructured parameters (#2079), with a type too (#2522), also under `...` and as a default
    ("f((a, b)) = a", ["sig:pattern"], String[]),
    ("mid(x, (_, len, _)::Tuple{Int,Int,Int}) = len", ["sig:pattern"], String[]),
    ("f((a, b)::Tuple{Int,Int}...) = a", ["sig:pattern"], String[]),
    ("f((a, b)::Tuple{Int,Int} = (1, 2)) = a", ["sig:pattern"], String[]),
    ("f(x::Tuple{Int,Int}) = x", String[], ["sig:pattern"]),
    ("f(::Tuple{Int,Int}) = 1", ["sig:anon"], ["sig:pattern"]),
    # a default under `@nospecialize` parses as `=`: no pattern (#2079); a destructured one still is
    ("f(@nospecialize(x = 1)) = x", String[], ["sig:pattern"]),
    ("f(@nospecialize(x::Int = 1)) = x", String[], ["sig:pattern"]),
    ("f(@nospecialize((a, b) = (1, 2))) = a", ["sig:pattern"], String[]),
    # indexed assignment (#2090): a target, or a `:ref` among a tuple's targets (#2522), nested too
    ("a[i] = x", ["assign:index"], String[]),
    ("a[i] += x", ["assign:index"], String[]),
    ("v[i], v[j] = v[j], v[i]", ["assign:index"], String[]),
    ("@inbounds v[i], v[j] = v[j], v[i]", ["assign:index", "macro:@inbounds"], String[]),
    ("a, (b, c[k]) = x", ["assign:index"], String[]),
    ("function swap!(v, i, j)\n    v[i], v[j] = v[j], v[i]\n    v\nend", ["assign:index"], String[]),
    ("a, b = b, a", String[], ["assign:index"]),
    ("x = a[i]", String[], ["assign:index"]),
    ("x = (a[i], b)", String[], ["assign:index"]),
    # a Vararg of a curly (#1048, #2532), under a macro too; a plain Vararg or a curly without `...` is not one
    ("f(i::Union{Integer, Int}...) = 1", ["sig:vararg-curly"], String[]),
    ("f(a, i::Tuple{Int}...) = a", ["sig:vararg-curly"], String[]),
    ("f(@nospecialize(i::Type{Int}...)) = 1", ["sig:vararg-curly", "macro:@nospecialize"], String[]),
    ("f(i::Int...) = 1", String[], ["sig:vararg-curly"]),
    ("f(i::Union{Int, Bool}) = 1", String[], ["sig:vararg-curly"]),
    # `a >: T` (#2521) is marked by its head
    ("g(a) = a >: Int", ["head:>:"], String[]),
    ("g(a) = a <: Int", String[], ["head:>:"]),
    # a bounded curly or `where` as an expression (#2450, #2532), in a body, at top, nested, as `>:` too
    ("f(v) = isa(v, AbstractArray{<:AbstractDict})", ["expr:curly-bound"], String[]),
    ("const R = Union{Integer, Vector{<:Integer}}", ["expr:curly-bound"], String[]),
    ("f() = Vector{>:Int}", ["expr:curly-bound"], String[]),
    ("U = Vector{T} where T", ["expr:where"], String[]),
    # … but not in a signature, nor a curly's own parameter bound, nor a plain curly
    ("f(x::Vector{<:Integer}) = x", ["sig:ptype-curly"], ["expr:curly-bound"]),
    ("f(x::T) where {T<:Integer} = x", ["sig:where"], ["expr:where", "expr:curly-bound"]),
    ("f(x)::Vector{<:Integer} = x", ["sig:rettype"], ["expr:curly-bound"]),
    ("abstract type A{T<:Integer} end", ["abstract:param"], ["expr:curly-bound"]),
    ("f() = Vector{Int}", String[], ["expr:curly-bound", "expr:where"]),
    # a docstring of a bare signature documents methods: its signature's forms are not marked (#2532);
    # a documented definition's are
    ("\"doc\"\nf(::Type{<:Integer}, x::T...)", ["macro:@doc"], ["expr:curly-bound", "head:::", "head:..."]),
    ("\"doc\"\nf() = Vector{<:Integer}", ["macro:@doc", "expr:curly-bound"], String[]),
]

dir = mktempdir()
root = joinpath(dir, "base")
mkpath(root)
write(joinpath(root, "cases.jl"), join(first.(CASES), "\n\n") * "\n")
out = joinpath(dir, "stmts.tsv")
empty!(ARGS); push!(ARGS, root)
open(out, "w") do io
    redirect_stdout(() -> Base.include(Module(), SPLIT), io)
end
lines = readlines(out)
length(lines) == length(CASES) || error("split.jl gave $(length(lines)) statements for $(length(CASES)) cases")
bad = 0
for ((src, want, not), l) in zip(CASES, lines)
    got = split(split(l, '\t')[7])
    missing = setdiff(want, got)
    extra = intersect(not, got)
    isempty(missing) && isempty(extra) && continue
    global bad += 1
    println("FAIL ", repr(src), ": missing ", missing, ", marked ", extra, "; got ", join(got, " "))
end
# A module under a docstring is a statement, and so is each statement of its body, in its module (#2541).
write(joinpath(root, "cases.jl"), "\"The doc.\"\nmodule M\nf(x) = 1\nconst c = 2\nend\n")
open(out, "w") do io
    redirect_stdout(() -> Base.include(Module(), SPLIT), io)
end
docmod = [split(l, '\t') for l in readlines(out)]
if [(r[2], "head:module" in split(r[7])) for r in docmod] != [("", true), ("M", false), ("M", false)]
    global bad += 1
    println("FAIL a module under a docstring: got ", docmod)
end
println(bad == 0 ? "ok $(length(CASES) + 1)" : "FAILED $bad of $(length(CASES) + 1)")
bad == 0 || exit(1)
