# For tools/typescript/src/julia_tests.ts: the names a package exports, one a line, so that the extractor
# keeps only the `using` lines whose package exports a name the program reads (#2551).
#
#     julia tools/julia/julia_tests_exports.jl PATH     PATH a module path: `Random`, `Base.MathConstants`
#
# Exits nonzero when the package doesn't load; the extractor then keeps its `using` lines. Exits 3, and
# says nothing, for a path that names no package: a module of the file's own (`Main.MacroCalls`), or a
# name inside a package that isn't a module (`import Base.copy`, `InteractiveUtils.code_warntype`).
let path = ARGS[1]
    occursin(r"^\w+(\.\w+)*$", path) || error("not a module path: $path")
    parts = split(path, ".")
    parts[1] == "Main" && exit(3)
    if length(parts) > 1
        v = try
            parts[1] in ("Base", "Core") || Core.eval(Main, Meta.parse("import $(parts[1])"))
            Core.eval(Main, Meta.parse(path))
        catch
            nothing
        end
        v === nothing || v isa Module || exit(3)
    end
    Core.eval(Main, Meta.parse("using $path"))
    m = Core.eval(Main, Meta.parse(path))
    for n in sort!(names(m))
        Base.isexported(m, n) && println(n)
    end
end
