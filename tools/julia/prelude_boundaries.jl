# For tools/typescript/src/prelude.ts --check (#4030). Compare these files' top-level
# statements with those of their concatenation, including their byte positions.
const JS = Base.JuliaSyntax

function prelude_statements(text, file)
    root = JS.parseall(JS.SyntaxNode, text; filename = file, ignore_warnings = true, keep_parens = true)
    return something(JS.children(root), JS.SyntaxNode[])
end

function check_prelude_boundaries(files)
    texts = map(file -> read(file, String), files)
    joined = prelude_statements(join(texts), "joined prelude")
    index = 1
    start = 0
    for (file, text) in zip(files, texts)
        for statement in prelude_statements(text, file)
            at = Int(JS.first_byte(statement))
            # The green tree includes every descendant's head and byte span.
            if index > length(joined) || Int(JS.first_byte(joined[index])) != start + at ||
                    joined[index].raw != statement.raw
                error("$file: statement at byte $at differs from the joined parse")
            end
            index += 1
        end
        start += ncodeunits(text)
    end
    index > length(joined) || error("joined prelude: extra statement at byte $(JS.first_byte(joined[index]))")
    return nothing
end

check_prelude_boundaries(ARGS)
