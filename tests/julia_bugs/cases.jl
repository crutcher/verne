# Each program prints the control first. History covers the five stock builds in README.md.
const RC = "1.14.0-rc2"
const OLD = "1.10.11 or earlier"

struct Source
    file::String
    line::Int
    text::String
end

Base.@kwdef struct Case
    id::Int
    area::String
    title::String
    want::Vector{String}
    why::String
    sources::Vector{Source}
    bits64::Bool = false
    open::Bool = false
    variant::String = ""
end

program(c) = joinpath(@__DIR__, c.open ? "open" : "cases", "$(c.id).jl")
issue(c) = "https://github.com/crutcher/verne/issues/$(c.id)"
# These two libraries ship with Julia but have their own repositories.
# The tag pins both commits in stdlib/NAME.version. The audit checks those pins.
const LIBRARIES = Dict(
    "LinearAlgebra" => ("JuliaLang/LinearAlgebra.jl", "bd21c6f10ff3454c2d3c610f94e40ab97e923c76"),
    "Statistics" => ("JuliaStats/Statistics.jl", "59c5fece0f641364caf14f91e7d18afc3b33403d"),
)

function link(s)
    root, rest = split(s.file, '/'; limit=2)
    if haskey(LIBRARIES, root)
        repo, commit = LIBRARIES[root]
        return "https://github.com/$repo/blob/$commit/$rest#L$(s.line)"
    end
    "https://github.com/JuliaLang/julia/blob/v$RC/$(s.file)#L$(s.line)"
end

const SUBSET = Source("base/operators.jl", 11,
    "For any type `L` and any type `R`, `L <: R` implies that any value `v` of type `L` is also of type `R`.")
const TRANSITIVE = Source("base/operators.jl", 22,
    "`(A <: B) && (B <: C)` implies `A <: C`")
const WHERE = Source("doc/src/manual/types.md", 1117,
    "Such a type expresses the *iterated union* of types for all values of some parameter.")
const VARARG = Source("doc/src/manual/types.md", 1035,
    "The special value `Vararg{T,N}` (when used as the last parameter of a tuple type) corresponds to exactly `N` elements of type `T`.")
const CAPTURE = Source("doc/src/manual/variables-and-scoping.md", 339,
    "if a variable is already a local outside of an inner function and you assign to it in the inner function, the outer local variable is updated.")
const INBOUNDS = Source("base/essentials.jl", 1126,
    "Return `false` if the index is out of bounds, or has an undefined reference.")
const BROADCAST = Source("doc/src/manual/arrays.md", 1133,
    "[`broadcast`](@ref), which expands singleton dimensions in array arguments to match the corresponding dimension in the other array without using extra memory, and applies the given function elementwise")


const CASES = [
    Case(id=47, area="Strings and parsing", title="An adjoint after a string literal",
        variant="0002-prime-after-closing-delimiter.md",
        want=["1", "1"],
        why="""Only the parentheses around a complete string literal change.
        The postfix operator ends the first expression. The next line still
        assigns to x. This asks the parser to count assignments without ever
        calling an adjoint method on a string.""",
        sources=[Source("doc/src/manual/mathematical-operations.md", 476,
            "Postfix unary | `'` | Left")]),

    Case(id=370, area="Strings and parsing", title="An adjoint after a suffixed adjoint",
        variant="0003-prime-after-suffixed-prime.md",
        want=["true", "true"],
        why="""Julia's own parser test recognizes the first two marks as a single
        postfix operator. Postfix operators associate to the left. Parentheses
        around that first application leave the addition and assignment intact.""",
        sources=[Source("test/syntax.jl", 2869,
            "@test Meta.parse(\"a'ᵀ\") == Expr(:call, Symbol(\"'ᵀ\"), :a)"),
            Source("doc/src/manual/mathematical-operations.md", 476,
            "Postfix unary | `'` | Left")]),

    Case(id=537, area="Strings and parsing", title="A closing parenthesis at byte one",
        variant="0007-closer-at-first-byte.md",
        want=["ParseError", "ParseError"],
        why="""Both sources contain an unmatched closing parenthesis. Neither can
        be parsed. Removing the prefix moves the error to byte one. After peeling
        off a possible LoadError, the parser should report invalid syntax there
        too. The four earlier builds returned ParseError in both cases.
        An internal assertion instead diagnoses the parser itself.""",
        sources=[Source("base/loading.jl", 3677,
            "s = Meta.parseall(code; filename, mod, type=Syntax)"),
            Source("base/meta.jl", 296,
            "ParseError(msg) The expression passed to the [`parse`](@ref) function could not be interpreted as a valid Julia expression.")]),

    Case(id=540, area="Types and dispatch", title="A tuple outside the proposed supertype",
        variant="0004-unsound-tuples-of-unions.md",
        want=["(true, false)", "false"],
        why="""The witness v has all three integer types. L allows it. Each alternative
        in R omits one of those types. Julia confirms both membership tests, so L
        cannot be a subset of R.""",
        sources=[SUBSET]),

    Case(id=598, area="Types and dispatch", title="Two accepted subtype steps",
        variant="0006-kind-cover-over-tuples.md",
        want=["(true, true)", "true"],
        why="""Julia accepts A below B and B below C. Those two checks alone
        force the third answer by transitivity. No choice about the internal
        representation of a type object can make all three rc2 answers true.""",
        sources=[TRANSITIVE]),

    Case(id=915, area="Types and dispatch", title="A witness for a lower bound",
        want=["true", "true"],
        why="""Choose S = Int. The control checks exactly this instance of B.
        Int is allowed by the outer union bound. Every W above Real is also
        above Int, so all of A already fits that one member of the family.""",
        sources=[WHERE, Source("doc/src/manual/types.md", 1145,
            "Since `where` expressions nest, type variable bounds can refer to outer type variables.")]),

    Case(id=930, area="Types and dispatch", title="One constructor argument by two routes",
        want=["true", "true"],
        why="""The vector returns the identical value Int. Its element type gives
        the compiler more information, but Box receives the same argument both
        times. We compare the resulting types without prescribing which type
        Julia chooses for the field.""",
        sources=[Source("doc/src/manual/constructors.md", 284,
            "type parameters implied by the types of the arguments given to the constructor.")]),

    Case(id=936, area="Scope and evaluation", title="A shared local captured inside a loop",
        want=["[1, 2, 3]", "[3, 3, 3]"],
        why="""In the control each closure captures a distinct iteration variable.
        In readers the local x is declared before the loop. Every iteration
        updates that one variable. All three calls happen after its last write.""",
        sources=[Source("doc/src/manual/variables-and-scoping.md", 671,
            "A `for` loop or comprehension iteration variable is always a new variable:"),
            Source("doc/src/manual/variables-and-scoping.md", 157,
            "If you assign to an existing local, it _always_ updates that existing local")]),

    Case(id=939, area="Scope and evaluation", title="A global assignment inside a macro",
        want=["1", "1"],
        why="""Both functions declare a global and set it to 1. The macro and the
        caller share a module. Resetting a to 0 between calls makes the second
        assignment observable. No local a is needed in either function.""",
        sources=[Source("doc/src/manual/metaprogramming.md", 824,
            "A variable is considered local if it is assigned to (and not declared global), declared local, or used as a function argument name. Otherwise, it is considered global.")]),

    Case(id=944, area="Types and dispatch", title="A method tests its own type bound",
        want=["true", "true"],
        why="""The signature restricts S to subtypes of T. Inside the method
        the check just repeats that restriction. Whether the argument is 1
        or Int, every admissible choice of parameters must satisfy it.""",
        sources=[Source("doc/src/manual/types.md", 1135,
            "Type variables can be restricted with subtype relations."),
            Source("doc/src/manual/methods.md", 607,
            "the bound of one type parameter depends on another type parameter")]),

    Case(id=1012, area="Numbers", title="Ordering π and NaN in both directions",
        want=["(true, false)", "(-1, 1)"],
        why="""The control asks isless both ways. It puts π before NaN, as it
        does for other real values. The two calls to cmp use that same order,
        so the first must be negative and the second positive.""",
        sources=[Source("base/operators.jl", 495,
            "Return -1, 0, or 1 depending on whether `x` is less than, equal to, or greater than `y`, respectively. Uses the total order implemented by `isless`.")]),

    Case(id=1138, area="Types and dispatch", title="Two tuple lengths one apart",
        want=["(true, false)", "false"],
        why="""Take N = 0. The first tuple has its required Int and the second
        is empty. R demands equal lengths. The two membership tests therefore
        exhibit a value of L outside R.""",
        sources=[VARARG, SUBSET]),

    Case(id=1147, area="Types and dispatch", title="One more alternative in a union",
        want=["(true, true)", "true"],
        why="""The larger union keeps every alternative of the smaller union
        and adds Val{31}. Both intermediate steps succeed, so crossing the
        boundary from 32 to 33 alternatives must preserve this subtype.""",
        sources=[TRANSITIVE]),

    Case(id=2206, area="Numbers", title="The sign of a product of positive zeros",
        want=["false", "false"],
        why="""In the default rounding mode positive zero minus itself gives
        positive zero. Taking the minimum with one keeps it. Multiplying two
        positive zeros gives positive zero. The second spelling passes the
        same input through a function. signbit observes the difference exactly.""",
        sources=[Source("base/number.jl", 124,
            "Return `true` if the value of the sign of `x` is negative, otherwise `false`.")]),

    Case(id=2742, area="Types and dispatch", title="A union of a type with itself",
        want=["true", "true"],
        why="""For every T in A, take S = T in C. That choice gives exactly
        the family B checked by the control, since Union{T,T} is T. Allowing
        the two parameters to differ cannot remove a member of this family.""",
        sources=[WHERE]),

    Case(id=2753, area="Types and dispatch", title="An asymmetric pair in a vector",
        want=["(true, false)", "2"],
        why="""For any fixed A, swapping the two elements preserves membership
        in Tuple{A,A}. The control shows that swapping changes membership in L.
        Hence L cannot equal any such pair type. Vector is invariant, so only
        the general vector method applies.""",
        sources=[Source("doc/src/manual/types.md", 710,
            "Julia's type parameters are *invariant*")]),

    Case(id=2848, area="Types and dispatch", title="A mixed pair outside a diagonal type",
        want=["(true, false)", "false"],
        why="""Julia accepts the pair (1, 2.0) in A and rejects it in B. Even
        without reconstructing how Julia chooses the bounded parameters,
        that pair witnesses the failure of the proposed inclusion.""",
        sources=[SUBSET]),

    Case(id=2849, area="Ranges", title="Intersection of unsigned ranges",
        want=["[7, 10]", "[7, 10]"],
        why="""The second range starts 1, 4, 7, 10, 13. Only 7 and 10 lie between
        5 and 10. Collecting before intersection preserves both input sequences.
        Converting these small results to Int only makes them print in decimal.""",
        sources=[Source("base/abstractset.jl", 122,
            "Construct the set containing those elements which appear in all of the arguments.")]),

    Case(id=2850, area="Ranges", title="Reading an unsigned range backwards",
        want=fill("[12, 11, 10]", 2),
        why="""The signed index visits positions 3, 2 and 1. At those positions
        the unsigned range stores 12, 11 and 10. The index direction does
        not change when the range is collected before indexing.""",
        sources=[Source("doc/src/manual/arrays.md", 551,
            "with location `i_1, i_2, ..., i_n` of `X` containing the value `A[I_1[i_1], I_2[i_2], ..., I_n[i_n]]`.")]),

    Case(id=2857, area="Ranges", title="Inserting negative zero before integer zero",
        want=["2:1", "2:1"],
        why="""The default ordering puts -1 before -0.0 and puts -0.0 before
        integer zero. There is no equivalent element. The empty interval
        starting at position 2 is the insertion point in either representation.""",
        sources=[Source("base/sort.jl", 314,
            "searchsorted(v, x; by=identity, lt=isless, rev=false)"),
            Source("base/sort.jl", 316,
            "Return the range of indices in `v` where values are equivalent to `x`, or an empty range located at the insertion point"),
            Source("base/operators.jl", 227,
            "isless(x::AbstractFloat, y::Real ) = (!isnan(x) & (isnan(y) | signless(x, y))) | (x < y)"),
            Source("base/operators.jl", 184, "signless(x, y) = signbit(x)::Bool & !signbit(y)::Bool")]),

    Case(id=2861, area="Collections", title="Sorting three empty columns",
        want=["(0, 3)", "(0, 3)"],
        why="""The control sorts along the rows. Sorting down the columns
        instead gives three empty sequences, each already sorted. Either way
        the result has zero rows and three columns.""",
        sources=[Source("base/sort.jl", 2087,
            "Sort a multidimensional array `A` along the given dimension.")]),

    Case(id=2888, area="Scope and evaluation", title="A closure writes before a tuple is built",
        want=["5", "5"],
        why="""Both closures set n to 5 before call returns. The first function
        reads n directly. The other reads the first of two copies made after
        that same write. Neither copy can contain the initial zero.""",
        sources=[CAPTURE]),

    Case(id=2932, area="Types and dispatch", title="Membership in the empty type",
        want=["false", "false"],
        why="""The false branch chooses Union{}. It has no members. Asking
        whether 1 belongs to it must give the same answer as naming the
        empty type directly.""",
        sources=[Source("base/docs/basedocs.jl", 3644,
            "`Union{}` is also an *empty*/*uninhabited* type, meaning that it has no values.")]),

    Case(id=3035, area="Scope and evaluation", title="Value of a chained assignment",
        variant="0010-unpacking-value.md",
        want=["(1, 2)", "(1, 2)"],
        why="""The right side is the tuple (1, 2) both times. In the second assignment
        x receives its first element, but z still receives the value of the whole
        assignment. Changing the destination name cannot turn that tuple into 1.""",
        sources=[Source("doc/src/manual/functions.md", 401,
            "julia> (a, b, c) = 1:3 1:3"),
            Source("doc/src/manual/variables.md", 170,
            "the whole assignment is treated by Julia as an expression equal to the right-hand-side `value`.")]),

    Case(id=3039, area="Numbers", title="Dividing by the smallest positive float",
        want=["true", "true"],
        why="""nextfloat(0.0) is nonzero. Converting this exact power of two
        to complex keeps its real part and adds an imaginary zero. Both
        quotients are exactly one. Taking a reciprocal first can overflow
        even though the final answer is representable.""",
        sources=[Source("base/float.jl", 859,
            "Return the smallest floating point number `y` of the same type as `x` such that `x < y`."),
            Source("base/complex.jl", 160,
            "Convert real numbers or arrays to complex. `i` defaults to zero.")]),

    Case(id=3043, area="Types and dispatch", title="An empty tuple in a type alias",
        want=["true", "true"],
        why="""The outer tuple has two fields. N controls only the number of
        Int entries inside the first. Reducing N from one to zero gives the
        empty tuple type there. U is still String in the second field.""",
        sources=[Source("doc/src/manual/types.md", 1036,
            "`NTuple{N,T}` is a convenient alias for `Tuple{Vararg{T,N}}`, i.e. a tuple type containing exactly `N` elements of type `T`.")]),

    Case(id=3046, area="Collections", title="An out-of-bounds index into packed bits",
        want=["false", "false"],
        why="""Both arrays have length two along each axis. The second
        coordinate is three, outside that axis. The omitted third dimension
        also has length two. Either rules out this index. Packing the values
        into bits cannot turn that coordinate into an assigned element.""",
        sources=[INBOUNDS, Source("doc/src/manual/arrays.md", 990,
            "Indices may be omitted if the trailing dimensions that are not indexed into are all length one."),
            Source("base/multidimensional.jl", 26,
            "`A[I]` is equivalent to `A[i,j,k...]`.")]),

    Case(id=3406, area="Strings and parsing", title="A substring as a source file name",
        want=["2", "2"],
        why="""The documented filename type accepts a SubString. The view and its
        String copy both name test.jl. The code comes from the same string in
        both calls, so there is no file to look up.""",
        sources=[Source("base/loading.jl", 3662,
            "include_string([mapexpr::Function,] m::Module, code::AbstractString, filename::AbstractString=\"string\")"),
            Source("doc/src/manual/strings.md", 246,
            "it is possible to create a view into a string using the type [`SubString`](@ref).")]),

    Case(id=3430, area="Ranges", title="Integer endpoints above 2^53",
        want=fill("(0, 4)", 2),
        why="""The range stores the integers x and x + 4 as its endpoints.
        The control reads them directly. Julia warns of floating point
        errors in intermediate values, but explicitly promises exact
        endpoints when comparing LinRange and LogRange. Collecting the
        range must preserve its first and last values.""",
        sources=[Source("base/range.jl", 1625,
            "Like [`LinRange`](@ref), the first and last elements will be exactly those provided, but intermediate values may have small floating-point errors."),
            Source("base/range.jl", 579, "won't try to correct for floating point errors"),
            Source("base/abstractarray.jl", 460, "Get the first element of an iterable collection."),
            Source("base/range.jl", 879, "first(r::LinRange) = r.start")]),

    Case(id=3445, area="Scope and evaluation", title="A return type that names a captured argument",
        want=["7", "7"],
        why="""The input and all intermediate sums are Int. Each closure
        updates the outer x, giving 1 + 1 + 2 + 3. The return annotation
        asks to convert that result to the same type it already has.""",
        sources=[CAPTURE, Source("doc/src/manual/functions.md", 198,
            "This converts the return value to the specified type.")]),

    Case(id=3489, area="Linear algebra", title="Solving a one-element system with bytes",
        want=["true", "true"],
        why="""All four earlier stock releases solve 10 times x equals 100
        with x = 10 for both storage forms. The control views the same
        bytes as a one-column matrix. The vector solver divides an inner
        product of 1000 by 100. Wrapping that internal product to a byte
        gives 232/100, which fails the equation. The inputs and exact
        solution all fit in a byte.""",
        sources=[Source("LinearAlgebra/src/generic.jl", 1277,
            "den = sum(abs2, a) goodden = den == 0 ? one(den) : den return _pinvadjoint(a) * b / goodden")]),

    Case(id=3490, area="Linear algebra", title="Broadcasting over a diagonal and a real matrix",
        want=["true", "true"],
        why="""Each entry in the Real array is an ordinary integer. Multiply
        corresponding entries to obtain 1 and 8 on the diagonal and zeros
        elsewhere. Materializing the diagonal first gives the same operands
        at every position.""",
        sources=[BROADCAST]),

    Case(id=3574, area="Linear algebra", title="A narrow column index in a band matrix",
        want=["7", "7"],
        why="""Row 128, column 127 is on the first subdiagonal. Every entry there
        is 7. Both indices denote the same column. The fact that 128 would not
        fit in Int8 is immaterial, since only 127 is stored in that type.""",
        sources=[Source("doc/src/manual/arrays.md", 540,
            "each `I_k` may be a scalar integer"),
            Source("doc/src/manual/arrays.md", 546,
            "If all the indices are scalars, then the result `X` is a single element from the array `A`.")]),

    Case(id=3577, area="Numbers", title="Scalar left division of a complex number",
        want=["true", "true"],
        why="""Dividing 3 + i by two gives exactly 1.5 + 0.5i. Left division
        by the real scalar is the same operation with the operands reversed.
        Both components of the answer are exactly representable.""",
        sources=[Source("doc/src/manual/mathematical-operations.md", 21,
            "`x \\ y` | inverse divide | equivalent to `y / x`")]),

    Case(id=3581, area="Ranges", title="Finding a residue in a narrow range",
        want=["-128", "-128"],
        why="""The three choices are -128, -127 and -126. Only -128 differs
        from 127 by a multiple of three, namely 255. The control computes
        the same residue using Int. Both the input and the result fit Int8.""",
        sources=[Source("base/range.jl", 1554,
            "Find `y` in the range `r` such that `x` ≡ `y` (mod `n`), where `n = length(r)`")]),

    Case(id=3583, area="Linear algebra", title="An assigned row outside a triangular matrix",
        want=["false", "false"],
        why="""Row -128 lies outside a two-row array. The triangular wrapper
        has the same axes. Within those axes it can supply implicit zeros
        above the diagonal. Outside them there is no element to assign.
        With Int8, 1.13.5 reached the generic bounds check. In rc2 the
        triangular method accepts any Signed row and column. It returns
        true above the diagonal without checking the bounds.""",
        sources=[INBOUNDS, Source("LinearAlgebra/src/triangular.jl", 231,
            "_shouldforwardindex(U::LowerTriangular, row::Integer, col::Integer) = row >= col"),
            Source("LinearAlgebra/src/triangular.jl", 235,
            "Base.isassigned(A::UpperOrLowerTriangular, i::Signed, j::Signed) = _shouldforwardindex(A, i, j) ? isassigned(A.data, i, j) : true")]),

    Case(id=3588, area="Collections", title="Dictionary equality in both directions",
        want=["false", "false"],
        why="""The most recent values for key 1 differ, and only b contains 1 => 2.
        The control compares b with a. Even without choosing how to treat older
        entries, reversing the arguments must give the same answer.""",
        sources=[Source("base/operators.jl", 137,
            "symmetric (`isequal(a, b)` implies `isequal(b, a)`)"),
            Source("base/dict.jl", 791,
            "Calling `getindex` will return the most recent value for a particular key, but iterating will show all `key => value` pairs.")]),

    Case(id=3590, area="Numbers", title="An exact power of two as a rational", bits64=true,
        want=fill("-9223372036854775808//1", 2),
        why="""On a 64-bit Julia, x is exactly -2^63. The control uses unbounded
        integers. Rational(x) uses Int64 with zero tolerance. The numerator fits
        exactly and the denominator is 1. Compare the digits directly. Converting
        the wrong fraction back to Float64 would hide the difference.
        Earlier builds threw InexactError. The silent wrong value is new in rc2
        among these builds.""",
        sources=[Source("base/rational.jl", 242,
            "The result will differ from `x` by no more than `tol`."),
            Source("base/rational.jl", 219, "r = rationalize(T, x, tol=0)"),
            Source("base/rational.jl", 223, "Rational(x::Float64) = Rational{Int64}(x)")]),

    Case(id=3596, area="Scope and evaluation", title="A keyword overwrites an earlier argument",
        want=["(5, 2)", "(5, 2)"],
        why="""Julia's own keyword test requires left-to-right evaluation. The
        first argument reads 5 before the keyword sets x to 2. Returning that
        first value through identity makes the evaluation order visible.""",
        sources=[Source("test/keywordargs.jl", 328, "evaluate all arguments left-to-right"),
            Source("JuliaLowering/test/functions.jl", 117, "positional and kwargs should always be evaluated left-to-right"),
            Source("base/operators.jl", 580, "The identity function. Returns its argument.")]),

    Case(id=3640, area="Statistics", title="A quantile at probability one",
        want=["true", "true"],
        why="""At the last knot k = n = 2049 the probability is exactly
        one. The sample there is the maximum, 1. Both probability types
        represent one exactly. The length belongs to the data and does
        not have to fit in the type of the probability.""",
        sources=[Source("Statistics/src/Statistics.jl", 1092,
            "By default (`alpha = beta = 1`), quantiles are computed via linear interpolation between the points `((k-1)/(n-1), x[k])`, for `k = 1:n` where `n = length(itr)`.")]),

    Case(id=3651, area="Statistics", title="Variance of two unsigned bytes",
        want=["true", "true"],
        why="""The range contains 0 and 16. Their mean is 8. The two squared
        deviations are both 64 and the corrected divisor is 2 - 1. The
        answer is 128, just as for the collected pair.""",
        sources=[Source("Statistics/src/Statistics.jl", 367,
            "For arrays, this computation is equivalent to calculating `sum(abs2.(itr .- mean(itr))) / (length(itr) - 1)`.")]),

    Case(id=3653, area="Ranges", title="Expanding a singleton range in a sum",
        want=["[2, 3]", "[2, 3]"],
        why="""The first operand has one element. Broadcasting repeats that
        element along the other operand, giving 1 + 1 and 1 + 2. Collecting
        the operands beforehand leaves their lengths and values unchanged.""",
        sources=[BROADCAST]),

    Case(id=3655, area="Linear algebra", title="The real diagonal of a Hermitian matrix",
        want=["1 + 0im", "1 + 0im"],
        why="""The stored entry is 1 + 2i, but the Hermitian matrix exposes
        1 + 0i. The upper triangle includes this diagonal entry. Taking the
        triangle cannot bring back an imaginary component that H ignores.""",
        sources=[Source("LinearAlgebra/src/symmetric.jl", 152,
            "All non-real parts of the diagonal will be ignored."),
            Source("LinearAlgebra/src/generic.jl", 441,
            "Return the upper triangle of `M` starting from the `k`th superdiagonal.")]),

    Case(id=3661, area="Dates", title="Week number of the first Thursday",
        want=["1", "1"],
        why="""January 6 is the first Thursday in both years. The Dates manual
        even names January 3 as the Monday starting week 1 of year zero.
        January 6 is three days into that same week.""",
        sources=[Source("stdlib/Dates/src/accessors.jl", 186,
            "the first week of a year is the week that contains the first Thursday of the year"),
            Source("stdlib/Dates/docs/src/index.md", 689,
            "`0000-01-03T00:00:00` (the first day of the first week of year 0000, as defined by ISO 8601)")]),

    Case(id=3773, area="Linear algebra", title="The one-norm of a single-pass iterator",
        want=["true", "true"],
        why="""The one-norm sums the absolute values 1, 2 and 3. A fresh
        Stateful supplies all three numbers once. The contract covers any
        iterable, including one that cannot restart for a second pass.""",
        sources=[Source("LinearAlgebra/src/generic.jl", 661,
            "For any iterable container `A` (including arrays of any dimension) of numbers (or any element type for which `norm` is defined), compute the `p`-norm (defaulting to `p=2`) as if `A` were a vector of the corresponding length.")]),

    Case(id=3776, area="Linear algebra", title="The largest eigenvalue of a triangular matrix",
        want=["true", "true"],
        why="""The triangular wrapper represents rows (1, 2) and (0, 4).
        Its characteristic polynomial is (λ - 1)(λ - 4). Both roots are
        real and the larger is 4. Converting to a dense matrix agrees.""",
        sources=[Source("LinearAlgebra/src/eigen.jl", 414,
            "Return the largest eigenvalue of `A`, assuming they are all real, and throwing an error otherwise.")]),

    Case(id=3783, area="Collections", title="Set difference on a stream of lines",
        want=["true", "true"],
        why="""Each fresh buffer yields a, b and c in separate lines. Removing
        b leaves a and c. The control saves the lines first. The comparison
        uses set equality so the iteration order of the result is irrelevant.""",
        sources=[Source("base/abstractset.jl", 209,
            "Construct the set of elements in `s` but not in any of the iterables in `itrs`.")]),

    Case(id=3787, area="Statistics", title="The median along a range's only axis",
        want=["true", "true"],
        why="""A range is an abstract array. Reducing the only dimension
        leaves a single entry containing the middle value 2. The control
        uses the same elements in a mutable vector.""",
        sources=[Source("Statistics/src/Statistics.jl", 887,
            "median(A::AbstractArray; dims) Compute the median of an array along the given dimensions.")]),

    Case(id=3799, area="Statistics", title="A missing value in one column of a mean",
        want=["true", "true"],
        why="""Reducing the first dimension takes each column separately.
        The first column gives missing, as in the control. The other column
        contains 2 and 5 and its mean is exactly 3.5. The missing result
        gives no reason to force that second result to an integer.""",
        sources=[Source("Statistics/src/Statistics.jl", 155,
            "Compute the mean of an array over the given dimensions."),
            Source("Statistics/src/Statistics.jl", 25,
            "If `itr` contains `NaN` or [`missing`](@ref) values, the result is also `NaN` or `missing`")]),

    Case(id=3813, area="Linear algebra", title="Eigenvalue keywords on a symmetric tridiagonal",
        want=["true", "true"],
        why="""On all four earlier stock builds, both storage forms accepted
        these two documented eigvals keywords. A zero off-diagonal gives entries
        1 and 2 on the diagonal. Turning off permutation and scaling requires
        no balancing here. The regression is losing an accepted call when
        only the representation changes.""",
        sources=[Source("LinearAlgebra/src/eigen.jl", 373,
            "eigvals(A; permute::Bool=true, scale::Bool=true, sortby) -> values")]),

    # Available only by explicit request. It never contributes to the totals.
    Case(id=189, area="Strings and parsing", title="Two signs in an integer string", open=true,
        variant="0008-bigint-second-sign.md",
        want=["nothing", "nothing"],
        why="""Provisional expectation only. The integer grammar in Base shows one
        optional sign. Int rejects two. BigInt has a separate parser, and the
        public help does not settle whether it must accept exactly the same text.""",
        sources=[Source("base/parse.jl", 50,
            "[whitespace] [sign] [whitespace] [0x | 0o | 0b] digits [whitespace]"),
            Source("base/parse.jl", 249,
            "or [`nothing`](@ref) if the string does not contain a valid number.")]),
]
