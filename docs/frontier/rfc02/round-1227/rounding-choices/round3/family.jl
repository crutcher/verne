using InteractiveUtils
# Keep both operand boundaries available to the compiler.
@noinline pair(z,w) = muladd(z,w,0.0)
@noinline single(z) = muladd(z,conj(z),0.0)
function refuses(z)
    try
        Float64(z)
        false
    catch e
        e isa InexactError || rethrow()
        true
    end
end
println(VERSION, " native FMA available ", Core.Compiler.have_fma(Float64))
for z in (complex(-0.6,-0.8),complex(3.0,4.0))
    a,b = reim(z)
    println("both arguments ",pair(z,conj(z)), " one argument ",single(z))
    println("imaginary part separately ",a*(-b)+b*a," fused ",fma(a,-b,b*a))
end
for f in (z -> pair(z,conj(z)), single)
    failures = Int[]
    for j in 1:52
        a = 1+2.0^(-j)
        z = complex(a,a)
        p = f(z)
        refuses(p) && push!(failures,j)
    end
    println("refused exponents ",failures)
end
for (f,sig) in ((pair,(ComplexF64,ComplexF64)),(single,(ComplexF64,)))
    println(f)
    code = sprint(io -> code_native(io,f,sig; debuginfo=:none,dump_module=false))
    foreach(println, filter(s -> occursin(r"mul|add|sub",s),split(code,'\n')))
end
