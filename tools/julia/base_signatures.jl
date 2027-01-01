# The signature of a definition of Base's whose body Verne can't take yet (#2061): the prelude holds it under a pin
# `#@ base/FILE.jl:A-B signature` (`made L signature`, `made L in M signature`) with a body that refuses, so that dispatch weighs the method as
# the reference does, and only a call that the method itself would answer is refused.
#
#   tools/shell/julia_probe.sh tools/julia/base_signatures.jl FILE   # each line of FILE: a definition's text in hex
#
# Each line of the output: the signature's definition in hex, empty for a text that isn't one method definition.
# The signature is the definition's own text, byte for byte; what stands before the definition (`@inline`, a docstring) is left off.

const SIG_JS = Base.JuliaSyntax
const UNHELD = "Core._unheld_body()"

sig_kind(n) = string(SIG_JS.kind(n))
sig_children(n) = (c = SIG_JS.children(n); c === nothing ? () : c)

# The definition that a statement makes, under its docstring and annotations; nothing for any other.
function definition(n)
    k, cs = sig_kind(n), sig_children(n)
    isempty(cs) && return nothing
    k in ("doc", "toplevel", "macrocall") && return definition(cs[end])
    k == "function" && length(cs) == 2 ? n : nothing
end

function signature_of(text::AbstractString)
    tree = try SIG_JS.parseall(SIG_JS.SyntaxNode, text; ignore_errors = false) catch; return "" end
    length(sig_children(tree)) == 1 || return ""
    d = definition(tree)
    d === nothing && return ""
    sig = SIG_JS.sourcetext(sig_children(d)[1])
    SIG_JS.has_flags(d, SIG_JS.SHORT_FORM_FUNCTION_FLAG) ? "$sig = $UNHELD" : "function $sig\n    $UNHELD\nend"
end

if abspath(PROGRAM_FILE) == @__FILE__
    for l in eachline(ARGS[1])
        println(bytes2hex(codeunits(signature_of(String(hex2bytes(l))))))
    end
end
