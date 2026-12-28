# The list of all methods of a function that the program made. Nine stop on purpose, as the order of the answer isn't defined for them:
# t009 to t013 and t018, whose signatures aren't plain, t014 with a limit, t015 with a method that was replaced, and t020 with eight methods.
# Each top-level statement is lowered before the test, and the test runs its thunk, as in many_findings.jl.
macro install(block)
    code = Expr(:block)
    for item in block.args
        item isa LineNumberNode && continue
        thunk = Meta.lower(__module__, item)
        thunk.head === :thunk || error("expected a thunk")
        push!(code.args, :(ccall(:jl_eval_thunk, Any, (Any,Any,Cint), $__module__, $(QuoteNode(thunk.args[1])), 1)))
    end
    esc(code)
end

# Observe the number, the ordering of the signatures, the static parameters
# and coverage. Only the last of these questions is about every possible call.
function inspect_methods(f, t; limit = -1)
    q = Tuple{typeof(f),Vararg{Any}}
    matches = Base._methods_by_ftype(q, limit, Base.get_world_counter())
    if matches === nothing
        println("limit")
    else
        m = matches[1]
        println(length(matches), " ", m.spec_types === Tuple{typeof(f),t},
                " ", length(m.sparams), " ", m.fully_covers)
    end
end

function t001()
    @install begin f01(::Val{true}) = 1; f01(::Val{false}) = 2 end
    Base.invokelatest(() -> inspect_methods(f01, Val{false}))
end
function t002()
    @install begin f02(::Int) = 1; f02(::String) = 2 end
    Base.invokelatest(() -> inspect_methods(f02, String))
end
function t003()
    @install begin f03(::String) = 1; f03(::Int) = 2 end
    Base.invokelatest(() -> inspect_methods(f03, String))
end
function t004()
    @install begin f04(::Bool) = 1; f04(::Int) = 2; f04(::UInt) = 3 end
    Base.invokelatest(() -> inspect_methods(f04, UInt))
end
function t005()
    @install begin f05() = 1; f05(::Float64) = 2 end
    Base.invokelatest(() -> inspect_methods(f05, Float64))
end
function t006()
    @install begin f06(::Int) = 1; f06(::Int, ::Int) = 2 end
    Base.invokelatest(() -> inspect_methods(f06, Int))
end
function t007()
    @install begin f07(::Vector{Int}) = 1; f07(::Vector{Bool}) = 2 end
    Base.invokelatest(() -> inspect_methods(f07, Vector{Bool}))
end
function t008()
    @install begin f08(::Int8) = 1; f08(::Int16) = 2; f08(::Int32) = 3; f08(::Int64) = 4 end
    Base.invokelatest(() -> inspect_methods(f08, Int64))
end
function t009()
    @install begin f09(::Integer) = 1; f09(::Int) = 2 end
    Base.invokelatest(() -> inspect_methods(f09, Int))
end
function t010()
    @install begin f10(::Int) = 1; f10(::Any) = 2 end
    Base.invokelatest(() -> inspect_methods(f10, Int))
end
function t011()
    @install begin f11(x::T) where T = 1; f11(::Int) = 2 end
    Base.invokelatest(() -> inspect_methods(f11, Int))
end
function t012()
    @install begin f12(::Int...) = 1; f12(::Bool) = 2 end
    Base.invokelatest(() -> inspect_methods(f12, Bool))
end
function t013()
    @install begin f13(::Type{Int}) = 1; f13(::Type{Bool}) = 2 end
    Base.invokelatest(() -> inspect_methods(f13, Type{Int}))
end
function t014()
    @install begin f14(::Int) = 1; f14(::Char) = 2 end
    Base.invokelatest(() -> inspect_methods(f14, Char; limit=1))
end
function t015()
    @install begin f15(::Int) = 1; f15(::String) = 2; f15(::Int) = 3 end
    Base.invokelatest(() -> inspect_methods(f15, Int))
end
function t016()
    @install begin f16(::Int) = 1; f16(::Float64) = 2 end
    Base.invokelatest(() -> println(length(methods(f16))))
end
function t017()
    @install begin f17(::Int) = 1 end
    Base.invokelatest(() -> inspect_methods(f17, Int))
end
function t018()
    @install begin f18(::Int,::Any) = 1; f18(::Any,::Int) = 2 end
    Base.invokelatest(() -> inspect_methods(f18, Int))
end
function t019()
    @install begin
        f19(::Int8) = 1; f19(::Int16) = 2; f19(::Int32) = 3; f19(::Int64) = 4
        f19(::UInt8) = 5; f19(::UInt16) = 6; f19(::UInt32) = 7
    end
    Base.invokelatest(() -> inspect_methods(f19, UInt32))
end
function t020()
    @install begin
        f20(::Int8) = 1; f20(::Int16) = 2; f20(::Int32) = 3; f20(::Int64) = 4
        f20(::UInt8) = 5; f20(::UInt16) = 6; f20(::UInt32) = 7; f20(::UInt64) = 8
    end
    Base.invokelatest(() -> inspect_methods(f20, UInt64))
end
