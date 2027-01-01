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

# Base's methods whose body hands the work to C (`memmove`, `memset`, `memcmp`, `jl_genericmemory_copyto`), and
# the same work over the elements. Each keeps Base's own checks, in Base's order.
const COPY = """
    n == 0 && return dest
    @boundscheck memoryref(dest, n), memoryref(src, n)
    Core._genericmemory_copyto(dest, src, Int(n))
    return dest"""
const FILL = """
    T = eltype(a)
    v = x isa T ? x : convert(T, x)
    i = 0
    while i !== length(a)
        i = i + 1
        a[i] = v
    end
    return a"""
const CMP = """
    n = min(length(a), length(b))
    i = 0
    while i !== n
        i = i + 1
        a[i] === b[i] || return a[i] < b[i] ? -1 : +1
    end
    return cmp(length(a), length(b))"""
const SAME = """
    length(a) === length(b) || return false
    i = 0
    while i !== length(a)
        i = i + 1
        a[i] === b[i] || return false
    end
    return true"""
const IN_C = Dict(
    "unsafe_copyto!(dest::MemoryRef{T}, src::MemoryRef{T}, n) where {T}" => COPY,
    "fill!(a::Union{Memory{UInt8}, Memory{Int8}}, x::Integer)" => FILL,
    "fill!(a::Union{Array{UInt8}, Array{Int8}}, x::Integer)" => FILL,
    "cmp(a::Memory{UInt8}, b::Memory{UInt8})" => CMP,
    "cmp(a::Array{UInt8,1}, b::Array{UInt8,1})" => CMP,
    "==(a::M, b::M) where {M <: BitIntegerMemory}" => SAME,
    "==(a::Arr, b::Arr) where {Arr <: BitIntegerArray}" => "size(a) == size(b) || return false\n" * SAME,
    "==(a::Arr, b::Arr) where Arr <: BitIntegerArray{1}" => SAME,
    # Base reads these of a `DataType`'s `flags`, and of its name's.
    "ismutabletype(@nospecialize t)" => "return Core._type_flag(t, 4)",
    "isstructtype(@nospecialize t)" => "return Core._type_flag(t, 64)",
    "isprimitivetype(@nospecialize t)" => "return Core._type_flag(t, 2)",
    "isbitstype(@nospecialize t)" => "return Core._type_flag(t, 8)",
    "isdispatchtuple(@nospecialize(t))" => "return Core._type_flag(t, 32)",
    "isconcretetype(@nospecialize(t))" => "return Core._type_flag(t, 16)",
    "isabstracttype(@nospecialize(t))" => "return Core._type_flag(t, 1)",
)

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
    haskey(IN_C, sig) && return "function $sig\n$(replace(IN_C[sig], r"^"m => "    "))\nend"
    SIG_JS.has_flags(d, SIG_JS.SHORT_FORM_FUNCTION_FLAG) ? "$sig = $UNHELD" : "function $sig\n    $UNHELD\nend"
end

if abspath(PROGRAM_FILE) == @__FILE__
    for l in eachline(ARGS[1])
        println(bytes2hex(codeunits(signature_of(String(hex2bytes(l))))))
    end
end
