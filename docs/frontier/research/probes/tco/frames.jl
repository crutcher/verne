# Frames shown at the base case of a depth-10 tail recursion, by shape.
const SEEN = Ref{Any}(nothing)
grab() = (SEEN[] = stacktrace(); nothing)
f(n::Int) = n == 0 ? grab() : f(n - 1)
ev(n::Int) = n == 0 ? grab() : od(n - 1)
od(n::Int) = n == 0 ? grab() : ev(n - 1)
d(n) = n == 0 ? grab() : d(Base.inferencebarrier(n - 1))
fe(n::Int) = n == 0 ? error("boom") : fe(n - 1)
eve(n::Int) = n == 0 ? error("boom") : ode(n - 1)
ode(n::Int) = n == 0 ? error("boom") : eve(n - 1)
tfe(n::Int) = try; n == 0 ? error("boom") : tfe(n - 1); finally; end

count_named(st, names) = count(fr -> fr.func in names, st)
function show_st(label, names)
    st = SEEN[]
    println(label, ": stacktrace() frames named ", names, " = ", count_named(st, names), " of ", length(st))
end
function show_bt(label, g, names)
    try
        g(10)
    catch
        st = stacktrace(catch_backtrace())
        println(label, ": catch_backtrace frames named ", names, " = ", count_named(st, names), " of ", length(st))
    end
end
function main()
    println("opt=", Base.JLOptions().opt_level)
    f(10); show_st("self", (:f,))
    ev(10); show_st("mutual", (:ev, :od))
    d(10); show_st("dispatch", (:d,))
    show_bt("self-error", fe, (:fe,))
    show_bt("mutual-error", eve, (:eve, :ode))
    show_bt("tryfinally-error", tfe, (:tfe,))
end
main()
if get(ENV, "SHOWTRACE", "") == "1"
    try fe(10) catch e; showerror(stdout, e, catch_backtrace()); println() end
end
