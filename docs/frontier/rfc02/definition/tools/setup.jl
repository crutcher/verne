# What a script can put in the starting world. Both the lowerer and the exporter
# run this prefix in Main, before either touches the rest of the script.
module ScriptSetup

function builtin_path(x)
    Meta.isexpr(x, (:(:), :as)) && return builtin_path(first(x.args))
    Meta.isexpr(x, :.) && first(x.args) in (:Base, :Core)
end

literal_include(x) = Meta.isexpr(x, :call, 2) && x.args[1] === :include && x.args[2] isa String

"Take only a contiguous prefix. Leave scripts with just Base or Core imports alone."
function take!(xs, directory)
    prefix = Expr[]
    through = 0
    needed = false
    i = 0
    while i < length(xs)
        i += 1
        x = xs[i]
        x isa LineNumberNode && continue
        if Meta.isexpr(x, :toplevel)   # several statements on one line
            splice!(xs, i:i, x.args)
            i -= 1
            continue
        end
        if Meta.isexpr(x, (:using, :import))
            needed |= !all(builtin_path, x.args)
        elseif literal_include(x)
            x = Expr(:call, :include, abspath(directory, x.args[2]))
            needed = true
        elseif Meta.isexpr(x, :module)
            needed = true
        else
            break
        end
        push!(prefix, x)
        through = i
    end
    needed || return Expr[]
    deleteat!(xs, 1:through)
    prefix
end

# The image starts after setup. It cannot account for earlier output or an
# exception, even if the script's last statement would have succeeded.
function quiet(f)
    mktemp() do _, io
        redirect_stdio(stdout = io, stderr = io) do
            f()
            flush(io)
            Base.Libc.flush_cstdio()
        end
        position(io) == 0 || error("the script's setup writes to a stream")
    end
    any(n -> occursin(r"^[tx]\d+$", string(n)), names(Main; all = true)) &&
        error("the script's setup defines a test entry point")
end

load(prefix) = quiet(() -> foreach(x -> Core.eval(Main, x), prefix))

summary_of(x) = literal_include(x) ? "include(" * repr(basename(x.args[2])) * ")" :
    Meta.isexpr(x, :module) ? "module " * string(x.args[2]) : string(x)

end
