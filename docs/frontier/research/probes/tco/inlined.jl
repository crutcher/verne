# Julia reconstructs an inlined call's frame from debug info: `grab` is inlined into its callers (no
# machine frame of its own), yet `stacktrace()` lists it, marked `inlined=true`, at its caller's pointer.
const SEEN = Ref{Any}(nothing)
grab() = (SEEN[] = stacktrace(); nothing)
ev(n::Int) = n == 0 ? grab() : od(n - 1)
od(n::Int) = n == 0 ? grab() : ev(n - 1)
ev(4)
for fr in SEEN[]
    fr.func in (:ev, :od, :grab) && println(rpad(string(fr.func), 5), " inlined=", rpad(fr.inlined, 6), " pointer=0x", string(fr.pointer; base=16))
end
println("StackFrame fields: ", fieldnames(Base.StackTraces.StackFrame))
