# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0475 is one program asking for Base.Meta.parse.
# which on the original calls selected meta.jl:364.

# base/boot.jl:1325
const OLDEST_EDITION = (1, 13)

# base/Base_compiler.jl:297-309
struct VersionedParse
    edition::Tuple{Int, Int}
end

function (vp::VersionedParse)(code, filename::String, lineno::Int, offset::Int, options::Symbol)
    pm = parentmodule(typeof(Core._parse))
    # hack to support old copies of JuliaSyntax
    if !isdefined(pm, :_has_v1_14_version_hooks) && isdefined(pm, :_has_v1_10_hooks)
        invokelatest(Core._parse, code, filename, lineno, offset, options)
    else
        invokelatest(Core._parse, code, filename, lineno, offset, options, vp.edition)
    end
end

# base/runtime_internals.jl:509
parentmodule(t::DataType) = t.name.module

# base/meta.jl:308-314
# In Main, Base.VersionedParse → VersionedParse, Base.OLDEST_EDITION → OLDEST_EDITION.
function parser_for_module(mod::Union{Module, Nothing})
    if mod isa Module
        VersionedParse(Core.get_edition(mod))
    else
        VersionedParse(OLDEST_EDITION)
    end
end

# base/meta.jl:316-327
function _parse_string(text::AbstractString, filename::AbstractString,
                       lineno::Integer, index::Integer, options, type,
                       _parse=parser_for_module(nothing))
    if index < 1 || index > ncodeunits(text) + 1
        throw(BoundsError(text, index))
    end
    ex, offset::Int = _parse(text, filename, lineno, index-1, options)
    if isdefined(Base, :Syntax) && type == Expr && ex isa Base.Syntax
        ex = Base.syntax_to_expr(ex)
    end
    ex, offset+1
end

# base/meta.jl:329-330
_is_parse_error(@nospecialize(ex)) = isexpr(ex, :error) ||
    (isdefined(Base, :Syntax) && ex isa Base.Syntax && Base.head(ex) === :error)

# base/expr.jl:42
isexpr(@nospecialize(ex), head::Symbol) = isa(ex, Expr) && ex.head === head

# base/meta.jl:364-378
function parse(str::AbstractString, pos::Integer;
               filename="none", greedy::Bool=true, raise::Bool=true,
               depwarn::Bool=true, mod::Union{Nothing, Module}=nothing,
               type=Expr, _parse = parser_for_module(mod))
    ex, pos = _parse_string(str, String(filename), 1, pos,
                            greedy ? :statement : :atom, type, _parse)
    if raise && _is_parse_error(ex)
        err = (ex isa Expr ? ex : Base.syntax_to_expr(ex)).args[1]
        if err isa String
            err = ParseError(err) # For flisp parser
        end
        throw(err)
    end
    return ex, pos
end

# base/boot.jl:606
# In Main, String → Core.String.
Core.String(s::String) = s  # no constructor yet

# Calls
println(parse("1", 1))
println(parse("3+4", 1))
println(parse("x", 1))
println(parse("a", 2))
println(parse("1;2", 1))
