# The statements of a package's module body (#2355, layer 7): for each FILE, the top-level `module` (or one under a
# docstring) and the statements of its body, each with its byte range, for `stdlib_reach.ts`'s cuts.
# Output: one TSV line a statement: FILE, its index in the body (from 1), its first line, its first byte
# (0-based), the byte just past it, and its first line's text. A file with no module prints one line,
# FILE then `nomodule`.
#
#     tools/shell/probe.sh --mem 1G tools/shell/julia_probe.sh tools/julia/module_stmts.jl FILE...
using Base.JuliaSyntax: JuliaSyntax, SyntaxNode, parseall, children, kind, byte_range, @K_str

module_of(c) = kind(c) == K"module" ? c :
    kind(c) == K"doc" && kind(children(c)[end]) == K"module" ? children(c)[end] : nothing

line_of(bytes, b) = count(==(UInt8('\n')), view(bytes, 1:b-1)) + 1

for file in ARGS
    text = read(file, String)
    bytes = codeunits(text)
    tree = parseall(SyntaxNode, text; filename = file, ignore_errors = true)
    m = nothing
    for c in children(tree)
        m = module_of(c)
        m === nothing || break
    end
    if m === nothing
        println(file, "\tnomodule")
        continue
    end
    for (i, s) in enumerate(children(children(m)[end]))
        r = byte_range(s)
        first_line = split(text[first(r):thisind(text, last(r))], '\n')[1]
        println(join((file, i, line_of(bytes, first(r)), first(r) - 1, last(r), first_line), '\t'))
    end
end
