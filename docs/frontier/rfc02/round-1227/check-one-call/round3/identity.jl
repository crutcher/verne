# The two expressions are supplied by the task. Each input selects the
# same binding in both methods. Do not simplify the branches by hand.
const A = Tuple{T,T} where T
const B = Tuple{T,T} where T

direct(p) = (p ? A : B).var === A.var
swapped(p) = ((!p) ? B : A).var === A.var

if abspath(PROGRAM_FILE) == @__FILE__()
    println("Julia ", VERSION, " variables identical ", A.var === B.var)
    for f in (direct,swapped)
        println(f, " on false,true ", (Base.invokelatest(f,false),Base.invokelatest(f,true)))
        println("optimized ", only(code_typed(f,(Bool,))).first.code)
    end
end
