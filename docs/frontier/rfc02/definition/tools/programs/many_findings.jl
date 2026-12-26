macro top(block)
    steps = Any[]
    function step(x)
        x isa LineNumberNode && return
        x isa Expr && x.head in (:toplevel, :block) && return foreach(step, x.args)
        x isa Expr && x.head === :macrocall && (x = macroexpand(__module__, x))
        x isa Expr && x.head in (:toplevel, :block) && return foreach(step, x.args)
        y = Meta.lower(__module__, x)
        y isa Expr && y.head === :toplevel && return foreach(step, y.args)
        y isa Symbol && (y = Meta.lower(__module__, :(Core.getglobal($__module__, $(QuoteNode(y))))))
        push!(steps, :(ccall(:jl_eval_thunk, Any, (Any, Any, Cint), $__module__, $(QuoteNode(y.args[1])), 1)))
    end
    step(block)
    esc(Expr(:block, steps...))
end

# F75. Uses of a variable count along each choice of a union's members.
const OneOrInt = Tuple{A,Union{Int64,A}} where A>:Int64
const Pair2 = Tuple{A,A} where A
@noinline below(a, b) = Base.inferencebarrier(<:)(a, b)
t001() = (below(OneOrInt, Pair2), below(Tuple{A,Union{Nothing,A},B} where {A,B<:A}, Tuple{T,Any,T} where T))
t002() = (below(Tuple{A,A} where A, Pair2), below(Tuple{A,Union{A,A}} where A, Pair2), below(Tuple{Union{Int,A},A} where A, Pair2))
t003() = (below(Tuple{A,Vector{A}} where A, Tuple{Any,Any}), below(Tuple{A,Union{Nothing,A},A} where A, Tuple{T,Any,T} where T))
which_one(::Type{<:Pair2}) = 1
which_one(::Type) = 2
t004() = (which_one(OneOrInt), which_one(Tuple{A,A} where A), which_one(Tuple{Int,Int}))

# F68. A field whose type can't be made is Union{}.
struct Holder{N}; x::NTuple{N,Int}; end
struct Direct{T}; x::T; end
struct Either{T}; x::Union{T,Int}; end
struct Counted{N}; x::Tuple{Vararg{Int,N}}; end
struct OfReal{T<:Real}; x::T; end
struct Bounded{T}; x::OfReal{T}; end
struct Two{T,N}; a::Int8; x::Vector{T}; y::NTuple{N,Int8}; end
kind(f) = try; Base.inferencebarrier(f)(); :none; catch e; nameof(typeof(e)); end
t005() = (Holder{:x}.types[1], fieldtype(Holder{:x}, 1))
t006() = (Direct{1}.types[1], Direct{:a}.types[1], Direct{Int}.types[1])
t007() = (Either{1}.types[1], Either{Bool}.types[1])
t008() = (Counted{0x02}.types[1], Counted{2}.types[1], Counted{-1}.types[1])
t009() = Bounded{String}.types[1]
t010() = (Two{Int,:x}.types[3], Two{Int,2}.types[3], Two{1,2}.types[2])
t011() = (sizeof(Holder{:x}), isbitstype(Holder{:x}), sizeof(Holder{2}), isbitstype(Holder{2}))
t012() = (sizeof(Direct{1}), isbitstype(Direct{1}), sizeof(Either{1}), isbitstype(Either{1}))
t013() = (sizeof(Counted{0x02}), isbitstype(Counted{0x02}), sizeof(Counted{2}))
t014() = (sizeof(Bounded{String}), isbitstype(Bounded{String}), sizeof(Bounded{Int8}))
t015() = (sizeof(Two{Int,:x}), fieldoffset(Two{Int,:x}, 3), sizeof(Two{Int,2}))
t016() = (kind(() -> Holder{:x}((1, 2))), kind(() -> Counted{0x02}((1, 2))), kind(() -> Direct{1}(1)))
function t017()
    @top mutable struct Knot{T}; x::Knot{"a"}; end
    Base.invokelatest(() -> fieldtype(getglobal(Main, :Knot), 1) isa Type)
end

# F73. A struct can have a generic function's name without being one.
function t018()
    @top struct var"#q#3" <: Function end
    @top const var"q#3" = var"#q#3"()
    Base.invokelatest(() -> nameof(getglobal(Main, Symbol("q#3"))))
end
function t019()
    @top begin
        struct var"#r#3" <: Function end
        const var"r#3" = var"#r#3"()
        (::var"#r#3")(x) = x
    end
    Base.invokelatest(() -> first(methods(getglobal(Main, Symbol("r#3")))).name)
end
function t020()
    @top var"s#3"(x) = x
    Base.invokelatest(() -> (nameof(getglobal(Main, Symbol("s#3"))), first(methods(getglobal(Main, Symbol("s#3")))).name))
end
t021() = (z = Ref(1)[]; f = x -> x + z; first(string(nameof(f))) == '#')
# F70. A constant that is read in a world older than itself: rc1 gives it, with a warning.
older() = LATE_ONE + 1
function t022()
    @top const LATE_ONE = 777
    older()
end
function t023()
    @top const LATE_TWO = 5
    (isdefinedglobal(Main, :LATE_TWO), Base.invokelatest(getglobal, Main, :LATE_TWO))
end
function t024()
    try LATE_FOUR; catch e; e isa UndefVarError end
end

# F76. The unions inside a tuple are taken apart, also against a union.
const OneOf = Tuple{Union{Int,Float64}}
const Either2 = Union{Tuple{Int},Tuple{Float64}}
narrow(::OneOf) = 1
narrow(::Union{Tuple{Int},Tuple{Float64},Tuple{String}}) = 2
same_as(::Type{Either2}) = 1
same_as(::Type) = 2
t025() = (below(OneOf, Either2), below(Either2, OneOf), below(OneOf, Union{Tuple{Int},Tuple{String}}))
t026() = (narrow((1,)), narrow((1.0,)), narrow(("",)))
t027() = (same_as(OneOf), same_as(Either2), same_as(Tuple{Int}))
t028() = (below(NTuple{2,Union{Int,Nothing}}, Union{Tuple{Int,Int},Tuple{Int,Nothing},Tuple{Nothing,Int},Tuple{Nothing,Nothing}}), below(NTuple{2,Union{Int,Nothing}}, Union{Tuple{Int,Int},Tuple{Int,Nothing},Tuple{Nothing,Int}}))
t029() = (below(Tuple{Tuple{Union{Int,Nothing}}}, Tuple{Union{Tuple{Int},Tuple{Nothing}}}), Tuple{Union{Int,Nothing}}[(1,)] isa Vector{<:Union{Tuple{Int},Tuple{Nothing}}})
t030() = (below(NTuple{9,Union{Int,Nothing}}, Union{Tuple{Int,Vararg{Any}},Tuple{Nothing,Vararg{Any}}}), below(NTuple{5,Union{Int,Nothing}}, Union{NTuple{5,Int},NTuple{5,Nothing}}))

# F77. The members of a union have an order of their own.
struct Held{T}; u::Union{T,Int}; v::Vector{Union{T,Nothing,Int}}; end
parts(T) = T isa Union ? (T.a, parts(T.b)...) : (T,)
@noinline two(a, b) = Union{Base.inferencebarrier(a),Base.inferencebarrier(b)}
first_of(a, b) = parts(two(a, b))[1]
t031() = (two(Matrix{Int}, Vector{Int}) === two(Vector{Int}, Matrix{Int}), first_of(Matrix{Int}, Vector{Int}))
t032() = (first_of(Val{2}, Val{-1}), first_of(Val{:b}, Val{:a}), first_of(Val{0x02}, Val{0x01}), first_of(Val{true}, Val{0x01}), first_of(Val{(2,1)}, Val{(1,2)}), first_of(Val{:a}, Val{1}))
t033() = (first_of(NTuple{3,Int}, NTuple{2,Int}), first_of(Ref{Ref{Int}}, Ref{Ref{Char}}), first_of(Ref{Union{Int,Nothing}}, Ref{Int}), first_of(Ref{Int}, Ref{Union{Int,Nothing}}))
t034() = (Held{Bool}.types[1], Held{Bool}.types[2], fieldtype(Held{Bool}, 1), fieldtype(Held{Bool}, :v))
t035() = parts(two(Int, Union{Vector{T},Nothing,T} where T<:Real))
function t036()
    @top both(x::Union{Tuple{Any,T},Tuple{T,Any}}) where T = T
    Base.invokelatest(() -> getglobal(Main, :both)((1, 2.0)))
end

# F78. A variable that stands for one concrete type inside its own `where` isn't any other variable.
const Same = Tuple{T,T} where T
of_one(v::Vector{Tuple{T,T}}) where T = :all_of_one_type
of_one(v::Vector) = :something_else
t037() = (of_one([(1, 2)]), of_one(Same[(1, 2), ("a", "b")]))
t038() = (below(Vector{Tuple{T,T} where T}, Vector{Tuple{S,S}} where S), below(Ref{Tuple{T,T} where T}, Ref{Tuple{S,S}} where S), below(Vector{Tuple{T,T} where T}, Vector{Tuple{S,S} where S}))
t039() = (below(Vector{Tuple{T,T} where T<:Int}, Vector{Tuple{S,S}} where S), below(Vector{Tuple{T,T} where T}, Vector{<:Tuple{S,S}} where S), below(Vector{Tuple{T,Int} where T<:Real}, Vector{Tuple{S,Int}} where S))
t040() = (below(Tuple{Vector{Tuple{T,T} where T},Int}, Tuple{Vector{X},S} where {S,X>:Tuple{S,S}}), below(Tuple{Vector{Tuple{T,T} where T},Vector{Real}}, Tuple{Vector{X},Vector{S}} where {S,X>:Tuple{S,S}}))
t041() = (below(Tuple{Tuple{A,A} where A<:Union{Nothing,Int}}, Tuple{Tuple{A,A}} where A), below(Tuple{Union{Int,Nothing},Vector{Union{Int,Nothing}}}, Tuple{A,Vector{B}} where {A,B>:A}))
t042() = (below(Tuple{Vararg{Union{Int,Nothing}}}, Union{Tuple{Vararg{Int}},Tuple{Vararg{Nothing}}}), below(Tuple{Vararg{Tuple{Union{Int,Nothing}}}}, Tuple{Vararg{Union{Tuple{Int},Tuple{Nothing}}}}))

# F81. A type that is a parameter has rc1's normal form.
struct Two{T,S}; end
t044() = (Vector{Tuple{T} where T<:Real} === Vector{Tuple{Real}}, Vector{Tuple{T,T} where T<:Real}, Vector{Tuple{T,T} where T<:Int})
t045() = (Vector{Tuple{Vararg{T}} where T<:Real}, Two{Tuple{T} where T<:Real,Vector{T} where T<:Real}, Vector{Union{Tuple{T} where T<:Real,Nothing}})
t046() = (Vector{Vector{T} where Int<:T<:Int}, Vector{Tuple{T,Vector{T}} where T<:Real}, Vector{Tuple{T,S} where {T<:Real,S<:Integer}}, Vector{Tuple{Union{T,Int}} where T<:Real})
t047() = (Tuple{Tuple{T} where T<:Real,Int}, Tuple{Vararg{Tuple{T} where T<:Real,2}}, Vector{Tuple{NTuple{N,Int}} where N})
t048() = IdDict{Any,Any}(Vector{Tuple{T} where T<:Real} => 1)[Vector{Tuple{Real}}]
t049() = (Union{DataType,Ref{Ref{Real}},Ref{Type{Int64}},Ref{Any}}, Union{Vector{Nothing},Vector{Union{Nothing,Real}},Vector{Int64}}, Union{Int,T,Real} where T>:Real, Union{T,Real} where T<:Int)
t050() = Union{Val{256},Val{1},Val{0x0100},Val{0x00ff},Val{'b'},Val{'a'},Val{Int},Val{1.0},Val{nothing}}

# F80, F82, F83 and F84.
struct Rec2; a; b; Rec2(x...) = new(x...); end
struct Rec3; a::Int; b::Int; Rec3(x...) = new(x...); end
struct Par{T}; a::T; b::T; Par{T}(x...) where T = new{T}(x...); end
thrown(f) = try f(); :fine catch e; (typeof(e), e isa ArgumentError || e isa ErrorException ? e.msg : "") end
own(T) = Tuple{T,Int}
t051() = (thrown(() -> Rec2(1)), thrown(() -> Rec2(1, 2, 3)), thrown(() -> Rec2(1, 2)))
t052() = (thrown(() -> Rec3(1)), thrown(() -> Rec3(1, "a")), thrown(() -> Par{Int}(1)))
t053() = (thrown(() -> own(Union{})), thrown(() -> (Tuple{T} where T){Union{}}), thrown(() -> Tuple{Vararg{Union{},2}}))
t054() = (Tuple{Vararg{Union{},0}}, Tuple{Int,Vararg{Union{}}}, NTuple{N,Union{}} where N)
t055() = (fieldtype(NamedTuple, 1), fieldtype(NamedTuple, 7), fieldtype(NamedTuple{names,T} where {names,T<:Tuple{Int,Char}}, 2), thrown(() -> fieldtype(NamedTuple, :a)))
t056() = thrown(() -> (@top begin; vararg_first(x::Vararg{Int}, y) = 1; end))
t057() = thrown(() -> (@top begin; bottom_only(x::Union{}) = 1; end))
t058() = thrown(() -> (@top begin; (x::Vararg{Int,2})(y) = 1; end))
t059() = thrown(() -> (@top begin; two_ints(x::Vararg{Int,2}) = 1; end))
