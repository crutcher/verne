# Julia 1.14 calls __script_entry_macro for each expansion, even when a
# macro produced the call. Check the selected method before executing it.
# A snapshot of Main cannot see a file write or a mutation through a closure.
const CHECKING = Ref(false)
const REFUSED = Ref(false)
const SYSTEM_WORLD = Base.get_world_counter()

# Resolve only literal callee references. An SSA value may be the preceding
# read of a binding, never the result of an arbitrary computation here.
function binding(code, @nospecialize(x))
    x isa Core.SSAValue && (x = code[x.id])
    x isa GlobalRef && isdefinedglobal(x.mod, x.name) ? getglobal(x.mod, x.name) : nothing
end

function constructor_call(method, code, args)
    f = binding(code, args[1])
    (f === Core._expr || f === Core.tuple) && return true
    if f === QuoteNode || f === Base.esc
        return all(m -> m.primary_world <= SYSTEM_WORLD, methods(f))
    end
    # Quoting $(xs...) in a vararg macro splats a tuple of syntax.
    # An arbitrary iterator could execute program code.
    if f === Core._apply_iterate && length(args) == 5 && method.isva
        prefix, tail = args[4:5]
        return binding(code, args[2]) === Base.iterate && binding(code, args[3]) === Core._expr &&
            prefix isa Core.SSAValue && Meta.isexpr(code[prefix.id], :call) &&
            binding(code, code[prefix.id].args[1]) === Core.tuple &&
            tail isa Core.SlotNumber && tail.id == method.nargs
    end
    # The driver can replay literal output. Do not call a user printer.
    if f === Base.print || f === Base.println
        # print(x) can dispatch again to print(stdout, x).
        all(g -> all(m -> m.primary_world <= SYSTEM_WORLD, methods(g)), (print, println)) || return false
        literals = Any[]
        for x in args[2:end]
            value = x isa Core.SSAValue ? binding(code, x) : x
            (value isa Union{Int,String,Char,Bool} || value === stdout || value === stderr) || return false
            push!(literals, value)
        end
        return which(f, Base.typesof(literals...)).primary_world <= SYSTEM_WORLD
    end
    return false
end

# A straight-line expression builder can read literals, arguments and
# globals. It has no stores, foreign calls, control transfers or helpers
# whose effects would have to be guessed.
function builds_syntax(method)
    isdefined(method, :source) && !isdefined(method, :generator) || return false
    code = Base.uncompressed_ir(method).code
    for x in code
        x isa Union{Nothing,GlobalRef,QuoteNode,Core.SSAValue,Core.SlotNumber} && continue
        x isa Core.ReturnNode && isdefined(x, :val) && !(x.val isa Expr) && continue
        Meta.isexpr(x, :copyast, 1) && x.args[1] isa QuoteNode && continue
        Meta.isexpr(x, :call) && !any(a -> a isa Expr, x.args) && constructor_call(method, code, x.args) && continue
        return false
    end
    true
end

function permitted(f, src, args)
    method = which(f, Base.typesof(src, args...))
    if method.primary_world <= SYSTEM_WORLD
        # These Base forms evaluate parts of their arguments during expansion.
        f === Base.var"@static" && return false
        if f === Base.var"@enum"
            return all(x -> x isa Symbol || (Meta.isexpr(x, :(=), 2) && x.args[2] isa Integer), args[2:end])
        end
        return true
    end
    path = pathof(method.module)
    # A script can add methods to an existing library module. Check
    # the defining file too. Precompilation can change its path prefix.
    if path !== nothing && startswith(path, Sys.STDLIB * "/")
        endswith(string(method.file), relpath(path, Sys.STDLIB)) && return true
    end
    builds_syntax(method)
end

function Base.JuliaLowering.__script_entry_macro(@nospecialize(f),
        @nospecialize(src::Union{LineNumberNode,Base.JuliaLowering.MacroContext}), @nospecialize(args...))
    if CHECKING[] && !permitted(f, src, args)
        REFUSED[] = true
        error("cannot replay this macro")
    end
    f(src, args...)
end
