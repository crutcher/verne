# Seed a partial library from fixed calls. Nothing here reads the input file.
# The extra names are the ones that lowered code looks up in Main and Core.
include(abspath(ARGS[1]))
if "rules" in ARGS
    include(joinpath(@__DIR__, "../rules/source/nearest.jl"))
end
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
        # Exercise Base operations without observing any file under test.
        if "views" in ARGS
            # Reads through a vector index and writes through a view are
            # separate operations. Include both aliased and distinct operands.
            a = [9, 6, 3]
            b = view(a,[3,1])
            append!(calls, Any[
                (view, a, [2,3]), (Base.dotview, a, [3,1]), (getindex, a, [1,2]),
                (println, ([3,4],[5,6])), (Base.broadcasted, +, b, 4),
                (Base.broadcasted, *, b, 3),
                (Base.materialize!, a, Base.broadcasted(+, a, 6)),
                (Base.materialize!, b, Base.broadcasted(+, [4,3], 7)),
                (Base.materialize!, b, Base.broadcasted(+, b, 5)),
                (Base.materialize!, b, Base.broadcasted(*, b, 4)),
            ])
        end
        if "rules" in ARGS
            append!(calls, Any[
                (print, "a", "b"), (Int16, 3), (Int32, 4), (convert, Int, 3.0),
                (Base.indexed_iterate, (2,4), 1), (Base.indexed_iterate, (2,4), 2, 2),
                (getproperty, Ref(1), :x), (setproperty!, Ref(2), :x, 4),
                (setproperty!, Ref(2), :x, 4.0), (getproperty, (a=3,), :a),
                (println, ("x", "y")), (println, ("x",false)), (println, (2.0,3)),
                (Base.vect,), (Base.vect, 4), (Base.vect, 4, 8), (Base.vect, 5, 8, 9),
                (Base.vect, 2, 3.5), (length, Any[]), (length, [2]),
                (iterate, [3,8]), (iterate, [3,8], 2), (iterate, [3,8], 3),
                (max, 1, 3, 5), (error, "example"),
                # Include the iterable constructor. Otherwise the omitted
                # rival needs a point for every new tuple of field names.
                (NamedTuple, ((:p => 2),)),
                (NamedTuple{(:a,)}, (3,)), (NamedTuple{(:a,:b)}, (3,4)),
                (NamedTuple{(:b,)}, (true,)), (NamedTuple{(:c,)}, ("a",)),
                (NamedTuple{(:a,:b)}, (3,true)), (NamedTuple{(:g,)}, (identity,)),
                (getproperty, (x=2,y=3), :y), (getproperty, (g=identity,), :g),
                (getindex, [3,4], 2), (setindex!, [4,6], 7, 1),
                (Base.indexed_iterate, [3,4], 1), (Base.indexed_iterate, [3,4], 2, 2),
                (println, [4]), (println, [5,6,7]), (println, [1.25,4.5]),
                (println, (9,)), (println, (4,5,6)), (println, (true,true,false)),
                (println, (1.5,)), (println, (2.5,3.0)), (println, (4.0,0.0,NaN)),
                (println, (1.5,4)), (println, (false,4.0)), (println, ("x",true)),
                (*, false, 2.0), (*, 2, 1.5), (-, 1.0), (div, 8.5, 2.0),
                (fill, 2.0, 5), (sum, fill(1.5, 34)),
                (//, 3, 7), (Float64, 7//9),
                (Base.broadcasted,+,1,2), (Base.materialize, Base.broadcasted(+,1,2)),
                (Base.broadcasted,*,2,3), (Base.broadcasted,+,1,Base.broadcasted(*,2,3)),
                (Base.materialize, Base.broadcasted(+,1,Base.broadcasted(*,2,3))),
                (Base.broadcasted,identity,2), (Base.materialize, Base.broadcasted(identity,2)),
                (Base.broadcasted,identity,Int[]), (Base.materialize,Base.broadcasted(identity,Int[])),
                (getindex,Int), (eltype,Int[]), (println,DataType),
                (Core.kwcall, (base=3,), string, 20), (Core.kwcall, (base=16,), string, 31),
                (Core.kwcall, (base=2,), string, 947), (Core.kwcall, (base=8,), string, 319),
                (println,(true,false)), (println,(3,true)),
                (Base.broadcasted,+,[4,5],[7,8]), (Base.materialize,Base.broadcasted(+,[4,5],[7,8])),
                (Base.broadcasted,*,3,[4,5]), (Base.materialize,Base.broadcasted(*,3,[4,5])),
                (iterate,(a=4,b=3.5),0), (NamedTuple{(:a,:b), Tuple{Int,Float64}},(3,5.0)),
                (println,isa), (println,typeof), (println,<:),
                (println,'x','y'), (getindex,"aπz",3), (println,(4,3,2,7,8)),
                (Bool,UInt8(1)), (Int64,Int128(typemax(Int64))+2),
                (println,true," ",false), (println,2," ",true),
                (getproperty,(f=string,),:f), (NamedTuple{(:f,)}, (string,)),
                (NamedTuple{(:f,)}, (repr,)), (getproperty,(f=repr,),:f),
                (NamedTuple{(:fn,)}, (string,)), (NamedTuple{(:fn,)}, (repr,)),
                (getproperty, (fn=string,), :fn), (getproperty, (fn=repr,), :fn),
                (println, true, " ", (4,:word)), (println,true," ",nothing),
                (println, true, " ", "word"), (println,true," ",false),
                (println, ErrorException("test")), (println,ArgumentError("test")),
                (getproperty,ArgumentError("test"),:msg), (getproperty,ErrorException("test"),:msg),
                (ErrorException,"message"), (ArgumentError,"message"), (div,5.0,0.3),
                (Base.broadcasted, +, [3,4], 5), (Base.materialize, Base.broadcasted(+, [3,4], 5)),
                (Base.broadcasted,identity,[4,5]), (Base.materialize,Base.broadcasted(identity,[4,5])),
                (Base.broadcasted,identity,(4,5)), (Base.materialize,Base.broadcasted(identity,(4,5))),
                (getindex,Any), (getindex,Any[1],1), (push!,Any[],1), (push!,Any[1],2),
                (iterate,1:2), (iterate,1:2,1), (iterate,1:2,2), (Colon(),1,2),
                (Float64, 1//0), (Float64, -7//3), (Float64, 0//1), (Float64, 1//10),
                (Float64, typemax(Int)//3), (Float64, typemin(Int)//3),
                (TypeVar, :Q), (UnionAll, TypeVar(:R), Tuple{Int}),
                (println, Tuple{Tuple{},Bool}), (println, Tuple{Int,String}),
                (println, 1/3), (println, 9.99e18), (println, 3.14e-12),
            ])
        end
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
        # A second, smaller snapshot for measuring dispatch cost. The same
        # calls seed every file, even those that need none of these methods.
        if "compact" in ARGS
            calls = Any[
                (+,1,4), (println,(true,false)),
                (println, 2), (println, true), (println, "word"), (println, -3.25),
                (println, ("x", "y")), (println, ("x",false)), (println, (2.0,3)),
                (println, (9,)), (println, (4,5,6)), (println, (true,true,false)),
                (println, (1.5,)), (println, (2.5,3.0)), (println, (4.0,0.0,NaN)),
                (println, (1.5,4)), (println, (false,4.0)), (println, ("x",true)),
                (println,1/3), (println,9.99e18), (println,3.14e-12),
                (*,false,2.0), (*,2,1.5), (-,1.0), (div,8.5,2.0),
                (div,5.0,0.3), (/,7.5,2.0), (/,0.0,0.0),
                (fill,2.0,5), (sum,fill(1.5,34)),
                (TypeVar,:Q), (UnionAll,TypeVar(:R),Tuple{Int}),
            ]
        end
        ps = Program[Program(first(c), () -> Any[c[2:end]...]) for c in calls]
        plain_streams()
        filter!(writable, Base.atexit_hooks)
        begin_the_world()
        begin_with_the_known()
        foreach(try_out!, ps)
        settle!(ps)
        # Ask for residual method checks at fresh ordinary types. A name
        # created after the snapshot is deliberately absent from the image.
        # No code of this type supplies a method or a result to the file.
        if "rules" in ARGS
            fresh = Core.eval(Main, :(begin
                mutable struct LibraryProbe
                    x::Int
                end
                LibraryProbe
            end))
            is_new(fresh) || error("probe escaped into the snapshot")
            for ts in ((), (Int,), (Float64,), (Int,Int), (Bool,), (String,))
                push!(ps[1].trace.calls, Tuple{Core.Typeof(fresh),ts...})
            end
            for ts in ((typeof(iterate),fresh), (typeof(getproperty),fresh,Symbol),
                       (typeof(setproperty!),fresh,Symbol,Int),
                       (typeof(setproperty!),fresh,Symbol,Float64))
                push!(ps[1].trace.calls, Tuple{ts...})
            end
        end
        for (p, c) in zip(ps, calls)
            isempty(p.why) || continue
            push!(p.trace.read, (Main, nameof(p.f)))
            push!(p.trace.calls, Tuple{map(Core.Typeof, c)...})
        end
        if "rules" in ARGS
            if "views" in ARGS
                push!(ps[1].trace.read, (Base, :materialize!))
                push!(ps[1].trace.read, (Base, :dotview))
            end
            for name in [:broadcasted, :materialize, :TypeVar, :UnionAll, :NamedTuple, :vect, :indexed_iterate, :getindex, :setindex!, :getproperty, :setproperty!, :convert, :iterate, :length, :firstindex, :lastindex]
                push!(ps[1].trace.read, (Base, name))
            end
            for name in [:throw, :Exception, :ErrorException, :ArgumentError, :f, :g, :h, :Vararg, :DataType, :NamedTuple, :(<:), :NTuple, :fieldtype, :convert]
                push!(ps[1].trace.read, (Main, name))
            end
            for name in [:Tuple, :kwcall, :Box, :Function, :setfield!, :(<:), :NamedTuple, :Vararg, :_apply_iterate]
                push!(ps[1].trace.read, (Core, name))
            end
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
