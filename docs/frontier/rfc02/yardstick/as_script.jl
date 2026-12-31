# The inputs of a prompt example as a script: julia as_script.jl FILE.in > FILE.jl
# Where the prompt would show a value, the script prints it. So it isn't what the reader of the example sees, but any Julia can run it as a file.
const QUIET = (:function, :struct, :abstract, :primitive, :module, :using, :import, :export, :public, :macro, :for, :while, :const, :global, :toplevel, :error, :incomplete)
is_definition(x) = x isa Expr && (x.head in QUIET || x.head === :(=) && !(x.args[1] isa Symbol) || x.head === :macrocall && is_definition(x.args[end]))
for s in split(read(ARGS[1], String), "\n\x01\n"; keepempty = false)
    text = rstrip(String(s))
    parts = filter(x -> !(x isa LineNumberNode), Meta.parseall(text).args)
    if isempty(parts) || endswith(text, ';') || length(parts) > 1 || is_definition(only(parts))
        println(text)
    elseif Meta.isexpr(only(parts), :(=))
        println(text, "\nprintln(", only(parts).args[1], ")")
    else
        println("println((", text, "\n))")
    end
end
