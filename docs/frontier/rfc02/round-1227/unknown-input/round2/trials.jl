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

function trials(path)
    open(path, "w") do io
        println(io, """
        from Prim.Native.Nat use ℕ
        from std.Option use Option, some
        from std.Path use refl, ◌≡◌
        from julia.State use Ty, Ending, bits, returned, struct, uncaught
        use julia.Known as K
        from openbase.Real use actual
        from openbase.Impact use plain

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
            a, b = answer(Base.checked_abs, x), answer(Base.abs, x)
            println("rc1 ", x, "  checked_abs ", a, "  abs ", b)
            for (run, expect) in (("actual", a), ("plain", b))
                println(io, "case_", i, "_", run, " : see (", run, " ", reinterpret(UInt64, x), ") ≡ ", expect)
                println(io, "case_", i, "_", run, " = refl\n")
            end
        end
    end
end
