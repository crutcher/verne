# Prints the green tree that Julia's own parser (JuliaSyntax) gives for a file: the lossless tree,
# in which every byte of the source belongs to exactly one leaf, trivia included. One node on each
# line, indented two spaces more than its parent:
#
#   HEAD <tab> SPAN <tab> CHILDREN     an inner node
#   HEAD <tab> SPAN                    a leaf
#
# HEAD is the node's kind with the suffixes of its flags, as JuliaSyntax writes them: `call-i` is
# an infix call, `(-t` a `(` that is trivia. SPAN is its length in bytes, and CHILDREN the number of
# children. The tree records no values, so it checks the parser apart from how literals are read.
#
#   ../../tools/shell/julia_probe.sh tools/green.jl FILE      (from tests/conformance)

const JuliaSyntax = Base.JuliaSyntax

function print_node(io, node, indent)
    print(io, "  "^indent, JuliaSyntax.untokenize(JuliaSyntax.head(node); unique=false), '\t', JuliaSyntax.span(node))
    if JuliaSyntax.is_leaf(node)
        println(io)
        return
    end
    println(io, '\t', length(JuliaSyntax.children(node)))
    for child in JuliaSyntax.children(node)
        print_node(io, child, indent + 1)
    end
end

function main(io, path)
    stream = JuliaSyntax.ParseStream(read(path, String))
    JuliaSyntax.parse!(stream; rule=:all)
    print_node(io, JuliaSyntax.build_tree(JuliaSyntax.GreenNode, stream), 0)
end

include("reader.jl")
reader(main, ARGS)
