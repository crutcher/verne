# Write observations from this Julia into a separate module. Each line
# is checked against the machine by reduction, without the replay proof.
function answer(f, x)
    try
        y = f(x)::Int64
        "value K.Int64 $(reinterpret(UInt64, y))"
    catch ex
        ex isa OverflowError || rethrow()
        "exception K.OverflowError"
    end
end

"`compared` has, for each function, its name in AnTT, the module that has it, and the function in Julia."
function trials(path, compared...)
    open(path, "w") do io
        println(io, """
        from Prim.Native.Nat use ℕ
        from std.Option use Option, some
        from std.Path use refl, ◌≡◌
        from julia.State use Ty, Ending, bits, returned, struct, uncaught
        use julia.Known as K""")
        for (name, from, _) in compared
            println(io, "use openbase.", from, " as ", from)
        end
        println(io, """

        data View : Type 0 where
          value : Ty → ℕ → View
          exception : Ty → View
          other : View

        abbrev see : Option Ending → View
        see (some (returned (bits t n))) = value t n
        see (some (uncaught (struct t fields))) = exception t
        see _ = other
        """)
        inputs = Int64[typemin(Int64), typemin(Int64)+1, -37, -1, 0, 1, 37, typemax(Int64)]
        for (i, x) in enumerate(inputs)
            println("rc1 ", x, join(("  $f $(answer(f, x))" for (_, _, f) in compared)))
            for (name, from, f) in compared
                println(io, "case_", i, "_", from, "_", name, " : see (", from, ".", name, " ", reinterpret(UInt64, x), ") ≡ ", answer(f, x))
                println(io, "case_", i, "_", from, "_", name, " = refl\n")
            end
        end
    end
end
