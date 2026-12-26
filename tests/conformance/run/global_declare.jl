# Global declarations (#2525), where 1.14 makes them: a `global x` outside any method declares `x` where it
# stands, so `Main.x = v` may assign it; a method's or closure's `global x`, in a nested scope too, is
# declared when it is defined, before any call.
global d
Main.d = 1
println(d)
function f()
    let
        global g
    end
    g
end
Main.g = 5
println(f())
h = y -> (global k = y)
println(h(7))
println(k)
