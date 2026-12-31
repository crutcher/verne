using InteractiveUtils
f(n::Int) = n == 0 ? 0 : f(n - 1)
ev(n::Int) = n == 0 ? true : od(n - 1)
od(n::Int) = n == 0 ? false : ev(n - 1)
d(n) = n == 0 ? 0 : d(Base.inferencebarrier(n - 1))
f(1); ev(1); d(1)
for (nm, g, T) in (("f", f, (Int,)), ("ev", ev, (Int,)), ("d", d, (Int,)))
    ir = sprint(io -> code_llvm(io, g, T; debuginfo=:none))
    calls = filter(l -> occursin(r"\bcall\b", l), split(ir, '\n'))
    println("== ", nm, " LLVM call lines:"); foreach(l -> println("   ", strip(l)), calls)
    asm = sprint(io -> code_native(io, g, T; debuginfo=:none, syntax=:intel))
    ins = filter(l -> occursin(r"^\s+(call|jmp)\s", l), split(asm, '\n'))
    println("   native call/jmp:"); foreach(l -> println("   ", strip(l)), ins)
end
