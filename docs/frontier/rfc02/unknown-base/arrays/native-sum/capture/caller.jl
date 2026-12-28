# Which machine code sum(A) gets depends on its first caller. A process of its own for each:
#     julia -O2 --startup-file=no --threads=1 -C x86-64 caller.jl plain        and with mixed
# mixed calls a function from a module that asks for level 1, as InteractiveUtils and REPL do.
using InteractiveUtils
module Level1
Base.Experimental.@optlevel 1
@noinline touch() = Base.donotdelete(0)
end
plain(v) = sum(v)
mixed(v) = (Level1.touch(); sum(v))
a = zeros(66)
a[3], a[4], a[35] = 0x1p54, 1.0, -0x1p54
f = Dict("plain" => plain, "mixed" => mixed)[only(ARGS)]
first_answer, later = f(a), Base.invokelatest(sum, a)
types = typeof((identity, Base.add_sum, a, 1, 66, 1024))
listing = sprint(io -> code_native(io, Base.mapreduce_impl, types; dump_module=false, binary=true, debuginfo=:none, syntax=:intel))
println(rpad(only(ARGS), 6), "first call: ", first_answer, "  a later sum(a): ", later, "  the kernel has ",
        match(r"code size: (\d+)", listing)[1], " bytes")
