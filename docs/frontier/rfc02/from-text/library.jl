# Seed a partial library from fixed calls. Nothing here reads the input file.
# The extra names are the ones that lowered code looks up in Main and Core.
include(abspath(ARGS[1]))
# Display is part of the yardstick driver. It is never used for a file.
if "prompts" in ARGS
    function display_prompt(x)
        show(IOContext(stdout, :limit => true, :module => Main), MIME("text/plain"), x)
        println()
    end
end
@eval Export begin
    function seed(path)
        calls = Any[
            (+, 1, 2), (println, 3), (println, 0), (println, -123), (println, 123456),
            (println, "hello"), (println, true), (println, false), (println,),
            (print, 1), (print, "hello"), (-, 4, 1), (-, 3), (*, 2, 3), (%, 5, 2),
            (div, 8, 3), (==, 4, 5), (!=, 4, 5), (<, 1, 2), (>, 3, 2),
            (<=, 3, 2), (>=, 6, 1), (!, true), (gcd, 15, 10), (println, 1, 2),
            (println, "x", 1), (println, nothing), (println, 1, 2, 3), (print, true),
            (print, 1, 2), (println, 'x'), (println, UInt8(15)), (println, :x),
            (isodd, 1), (iseven, 1), (abs, -2), (max, 1, 2), (min, 1, 2),
            (rem, 5, 3), (mod, 5, 3), (fld, 5, 3), (cld, 5, 3), (^, 2, 3),
            (div, 1, 0), (div, true, false), (rem, true, true), (-, true), (+, false),
            (Int, false), (Int, 2.5), (Bool, 2), (UInt, -1), (Unsigned, -1),
            (UInt8, 256), (Int8, 129), (Int8, 1), (Int, UInt8(1)), (Char, 65),
            (Int, 'a'), (convert, Int, true), (convert, UInt, -1), (convert, Bool, 2),
            (getindex, (2,3), 1), (getindex, (2,3), 3), (getindex, 3, 2),
            (getindex, "ab", 0), (getindex, "é", 2), (codeunit, "a", 2),
            (length, "abc"), (length, "α"), (length, (1,2)), (length, 1:2),
            (firstindex, "ab"), (lastindex, "ab"), (nextind, "ab", 1), (prevind, "ab", 2),
            (thisind, "é", 2), (ncodeunits, "ab"), (string, 1), (string, 'a'),
            (repr, 'a'), (repr, "hello"), (*, "ab", "cd"), (==, "ab", "ac"),
            (<, "abc", "xyz"), (isequal, "a", "b"), (==, 'a', 'b'),
            (println, typemin(Int)), (println, (1,2)), (println, (true, 2)),
            (println, true, false), (println, true, true, false, false),
            (println, 1, 2, 3, 4), (println, 1, "x"), (println, 1, " ", 2),
            (println, 1, true), (println, true, " ", false), (println, "a", "b"),
            (println, ":"), (println, 'α'), (print, 'a'), (print, false),
            (print, nothing), (println, -1.0), (println, 1.25), (println, Inf),
            (println, NaN), (println, -0.0), (println, 1.0, 2.0), (println, 1.0, 1),
            (println, 0xffff), (println, 0x12345678), (println, UInt64(3)), (println, Int8(-2)),
            (typemin, Int), (typemax, Int), (typemax, UInt), (typemax, UInt8),
            (abs, typemin(Int)), (sign, -1), (signbit, -2), (isfinite, 5),
            (count_ones, 7), (count_zeros, 2), (leading_zeros, 2), (trailing_zeros, 2),
            (binomial, 5, 3), (factorial, 5), (invmod, 2, 5), (lcm, 2, 3),
            (xor, 12, 4), (<<, 1, 2), (>>, 1, 2), (>>>, -1, 2), (~, 1), (~, false),
            (+, 1, 2, 3, 4), (*, 1, 2, 3), (|, 1, 2, 3), (muladd, 3, 2, 1),
            (/, 1, 2), (/, 0, 0), (div, 4, 3, RoundToZero), (div, 3, -2),
            (rem, -7, 2), (mod, -7, 2), (fld, -7, 2), (cld, -7, 2),
            (identity, 1), (ifelse, true, 1, 2), (isequal, 1, 2), (isless, 1, 2),
            (Colon(), 1, 5), (Colon(), 2, 3, 8), (iterate, 1:3), (iterate, 1:3, 2), (iterate, 1:3, 3),
            (iterate, (1,2)), (iterate, (1,2), 2), (iterate, (1,2), 3),
        ]
        for f in (+, -, *, ==, !=, <, >, <=, >=, &, |, xor)
            push!(calls, (f, false, true), (f, true, 1), (f, 1, true), (f, 1, 2))
        end
        for f in (+, -, *, /, ==, !=, <, >, <=, >=)
            push!(calls, (f, 2.0, 3.0), (f, 2.0, 1), (f, 2, 1.0))
        end
        if "prompts" in ARGS
            for v in (true, 3, -2, 0, 65536, "abc", 'j', 0x03, 1.25, Inf, -0.0, :x, (1, 2))
                push!(calls, (Main.display_prompt, v))
            end
        end
        ps = Program[Program(first(c), () -> Any[c[2:end]...]) for c in calls]
        plain_streams()
        filter!(writable, Base.atexit_hooks)
        begin_the_world()
        begin_with_the_known()
        foreach(try_out!, ps)
        settle!(ps)
        for (p, c) in zip(ps, calls)
            isempty(p.why) || continue
            push!(p.trace.read, (Main, nameof(p.f)))
            push!(p.trace.calls, Tuple{map(Core.Typeof, c)...})
        end
        for sym in [:Any, :declare_global, :declare_const, :setglobal!, :getglobal, :getfield,
                    :tuple, :isa, :typeof, :ifelse, :(===), :apply_type, :fieldtype, :typeassert]
            push!(ps[1].trace.read, (Core, sym))
        end
        for name in [:%, :÷, :≤, :≥, :≠, :⊻, :Int, :Int8, :Int16, :Int32, :Int64, :Int128,
                     :UInt, :UInt8, :UInt16, :UInt32, :UInt64, :UInt128, :Bool, :String, :Any,
                     :Nothing, :nothing, :Base, :Core, :Main, :isa, :typeof, :(===), :(!==),
                     :Tuple, :Union, :Type, :Int, :Signed, :Unsigned, :Integer, :Real, :Float64,
                     :Number, :Char, :Symbol, :AbstractArray, :Function, :getfield, :fieldtype,
                     :nfields, :fieldcount, :sizeof, :typeassert, :tuple, :isdefined, :ifelse,
                     :NaN, :Inf, :pi, :π, :RoundToZero, Symbol(":")]
            isdefined(Main, name) && push!(ps[1].trace.read, (Main, name))
        end
        g = gather(filter(p -> isempty(p.why), ps), Any[])
        write_file(path, g, io -> println(io, "-- Julia library."), io -> nothing)
        report("library", g, "")
    end
end
Export.seed(ARGS[2])
