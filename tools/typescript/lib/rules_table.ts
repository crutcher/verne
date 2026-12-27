/**
 * The rulebook of Julia (#3071, part of #3070): the entries, as data. `tools/typescript/src/rules.ts`
 * prints them as the pages in docs/rules/ and as conformance programs, and checks the two against this
 * table. Change an entry here, never in what is printed.
 */

/** What an entry's verdict says of Julia; docs/rules/README.md explains the four. */
export type Verdict = "promised" | "free" | "a bug" | "open";

/** An entry: one rule, one program that shows it, and where the rule comes from. */
export type Entry = {
  /** Names the conformance program: `rule_SLUG.jl`. */
  slug: string;
  /** The rule, one sentence. */
  rule: string;
  verdict: Verdict;
  /** Julia's bug here (`upstream-julia`); every *a bug* has one. */
  issue?: number;
  /** The number of its case in variants/, where Verne prints the right answer and Julia doesn't. */
  variant?: string;
  /** How the output compares: its class in docs/design/fidelity.md. */
  class: "Exact" | "Profile";
  program: string;
  /** What the program should print, and Verne does or will. */
  answer: string;
  /** What Julia 1.14.0-rc1 and rc2 print, where that isn't `answer`. */
  rc1?: string;
  rc2?: string;
  /** Why. `](julia:PATH#L1)` links to a line of Julia's source at 1.14.0-rc1. */
  text: string;
  /** Verne refuses the program so far: the code it prints, if any, and the open issues that would lift it. */
  refused?: { code?: string; liftedBy: number[] };
};

/** A topic: one page of docs/rules/. */
export type Topic = { file: string; title: string; entries: Entry[] };

/** The commit of Julia that the links go to: 1.14.0-rc1. */
export const JULIA_COMMIT = "31c5bbd047612f15edd28bc59753774b3a217f99";

export const TOPICS: Topic[] = [
  {
    file: "calls.md",
    title: "Calls and methods",
    entries: [
      {
        slug: "default_skips_method",
        rule: "A method for one argument doesn't step in while `f()` fills in its defaults.",
        verdict: "open",
        class: "Exact",
        program: `
f(x=1, y=x) = y
f(x::Int) = 2
println(f())`,
        answer: "1",
        text: `
The manual describes \`f()\` as a call with all the defaults
([methods](julia:doc/src/manual/methods.md#L883)). It doesn't say whether that call goes through \`f(1)\` when
a default uses an earlier argument. 1.14 fills in both at once. 1.13 called \`f(1)\`, found the new method, and
printed 2.`,
      },
      {
        slug: "default_unpacked_name",
        rule: "A default doesn't see the names that an earlier argument unpacks.",
        verdict: "open",
        class: "Exact",
        program: `
x = 7
f((x, y), z=x) = (x, z)
println(f((1, 2)))`,
        answer: "(1, 7)",
        text: `
The default \`z=x\` reads the global \`x\`. The manual says that a default sees the arguments before it
([scope](julia:doc/src/manual/functions.md#L889)), and that \`(x, y)\` is unpacked by an assignment
([unpacking](julia:doc/src/manual/functions.md#L586)). It doesn't say whether the unpacked names count as
arguments. Every version since 1.10 prints this.`,
      },
      {
        slug: "tuple_of_a_type",
        rule: "`Type{Int}` matches `Int`, but `Tuple{Type{Int}}` doesn't match the type of `(Int,)`.",
        verdict: "promised",
        class: "Exact",
        program: `
f(::Type{Int}) = "applies"
println((f(Int), typeof((Int,)) <: Tuple{Type{Int}}))`,
        answer: `("applies", false)`,
        text: `
A tuple's type holds the type of each element
([tuple types](julia:doc/src/manual/types.md#L986)), and the type of \`Int\` is \`DataType\`. So
\`typeof((Int,))\` is \`Tuple{DataType}\`, which also holds \`(String,)\`. A call looks at the argument itself,
and finds the method.`,
      },
      {
        slug: "splat_constant_array",
        rule: "A splat reads a constant array as it is at the call.",
        verdict: "a bug",
        issue: 2207,
        class: "Exact",
        program: `
const v = [1, 2]
largest(a) = max(a...)
now() = largest(v)
before = now()
v[1] = 3
println((before, now()))`,
        answer: "(2, 3)",
        rc1: "(2, 2)",
        text: `
\`a...\` passes the values that the array contains ([splatting](julia:doc/src/manual/functions.md#L667)). The
name \`v\` is constant, but its elements aren't. 1.13 and 1.14.0-rc1 keep the elements from when \`now\` was
compiled. 1.14.0-rc2 is right again (\`JuliaLang/julia#65826\`).`,
        refused: { code: "R1017", liftedBy: [2061, 2066] },
      },
      {
        slug: "literal_power",
        rule: "`x^2` calls another function than `x^n` with `n = 2`.",
        verdict: "promised",
        class: "Exact",
        program: `
struct P end
Base.:^(::P, n::Int) = "ordinary"
Base.literal_pow(::typeof(^), ::P, ::Val{n}) where {n} = "literal"
n = 2
println((P()^n, P()^2))`,
        answer: `("ordinary", "literal")`,
        text: `
An exponent written as an integer goes to \`Base.literal_pow\`, which can be specialized for that exponent
([docstring of \`^\`](julia:base/promotion.jl#L472)). Without a method there, it calls \`^\`, so most types never
show the difference.`,
        refused: { liftedBy: [2082, 2358] },
      },
    ],
  },
  {
    file: "order.md",
    title: "Order of evaluation",
    entries: [
      {
        slug: "chain_order",
        rule: "`a < b < c` doesn't promise which of its operands is evaluated first.",
        verdict: "free",
        class: "Exact",
        program: `
f(x) = (print(x, " "); x)
println(f(1) < f(2) < 3)`,
        answer: "1 2 true",
        text: `
The manual calls the order undefined, and promises only that the middle one is evaluated once
([chained comparisons](julia:doc/src/manual/mathematical-operations.md#L385)). 1.14 goes from left to right,
and so does Verne. 1.13 printed \`2 1 true\`. Where the order matters, use \`&&\`.`,
      },
      {
        slug: "property_before_keyword",
        rule: "In `a.f(...)`, `a.f` is read before the value of a keyword is evaluated.",
        verdict: "open",
        class: "Exact",
        program: `
a = (f=string,)
println(a.f(10; base=(a = (f=repr,); 2)))`,
        answer: "1010",
        text: `
1.13 read \`a.f\` last, called \`repr\`, and threw an error. A test of Julia's fixes the order of the arguments,
from left to right ([keywords](julia:test/keywordargs.jl#L321)). We found neither a test nor a sentence about
the function in front of them, so this can change again.`,
      },
      {
        slug: "update_index_once",
        rule: "`v[i] += y` works out the index once, before `y`.",
        verdict: "promised",
        class: "Exact",
        program: `
a = (i=1,)
v = [0, 0]
v[a.i] += (a = (i=2,); 1)
println(v)`,
        answer: "[1, 0]",
        text: `
So it reads and writes the same element, even when \`y\` changes what the index is made of. 1.13 read \`a.i\`
twice: it took the old value from \`v[1]\`, stored the new one in \`v[2]\`, and printed \`[0, 1]\`. A test of 1.14's
lowering asks for one evaluation ([indices](julia:JuliaLowering/test/assignments.jl#L375)).`,
        refused: { code: "R1017", liftedBy: [2061] },
      },
      {
        slug: "right_side_first",
        rule: "`x, y = 1, f()` calls `f` before it assigns `x`.",
        verdict: "promised",
        class: "Exact",
        program: `
x = 0
f() = x
x, y = 1, f()
println((x, y))`,
        answer: "(1, 0)",
        text: `
The value on the right is complete before it's taken apart
([destructuring](julia:doc/src/manual/functions.md#L394)), so \`f\` sees the old \`x\`. 1.13 assigned \`x\` first and
printed \`(1, 1)\`. A test holds the new order, and says that the older lowering fails it
([side effects](julia:JuliaLowering/test/destructuring.jl#L174)).`,
      },
      {
        slug: "store_order",
        rule: "`a[i] = v` evaluates `v` first, then `a`, then `i`.",
        verdict: "promised",
        class: "Exact",
        program: `
say(name, x) = (print(name, " "); x)
v = [0]
say("array", v)[say("index", 1)] = say("value", 5)
println(v)`,
        answer: "value array index [5]",
        text: `
The right-hand side comes first, and then the target from left to right. Every version since 1.10 does it.
A test of 1.14's lowering fixes it, for a chain of assignments
([order](julia:JuliaLowering/test/assignments.jl#L187)).`,
        refused: { code: "R1017", liftedBy: [2061] },
      },
    ],
  },
  {
    file: "assignment.md",
    title: "Assignment",
    entries: [
      {
        slug: "unpacking_value",
        rule: "An assignment has the value of its right-hand side, also when it unpacks.",
        verdict: "a bug",
        issue: 3035,
        variant: "0010",
        class: "Exact",
        program: `
x = (1, 2)
z = (x, y) = x
println(z)`,
        answer: "(1, 2)",
        rc1: "1",
        rc2: "1",
        text: `
The manual says so of every assignment ([value](julia:doc/src/manual/variables.md#L169)). Julia unpacks into
\`x\` first, and then reads \`x\` again to set \`z\`. Every version since 1.10 does that. A repair is open
(\`JuliaLang/julia#66178\`).`,
      },
      {
        slug: "swap_elements",
        rule: "`a[2], a[1] = a` swaps two elements.",
        verdict: "promised",
        class: "Exact",
        program: `
a = [1, 2]
a[2], a[1] = a
println(a)`,
        answer: "[2, 1]",
        text: `
The right-hand side is the array itself, not a copy, but both elements are read before one is stored. Storing
\`a[2]\` first and then reading it would give \`[1, 1]\`. Julia's tests hold this case
([no mutation](julia:test/syntax.jl#L3173)).`,
        refused: { code: "R1017", liftedBy: [2061] },
      },
      {
        slug: "field_assignment_value",
        rule: "`y = (b.n = 1.0)` sets `y` to 1.0, although the field stores the integer 1.",
        verdict: "promised",
        class: "Exact",
        program: `
mutable struct Box
    n::Int
end
b = Box(0)
y = (b.n = 1.0)
println((y, b.n))`,
        answer: "(1.0, 1)",
        text: `
The field converts what it's given. The assignment still has the value of its right-hand side
([value](julia:doc/src/manual/variables.md#L169)), not the value that was stored. So \`y = b.n = 1.0\` can leave
\`y\` and \`b.n\` with different types.`,
      },
      {
        slug: "typed_variable_convert",
        rule: "A typed variable doesn't call your `convert` for a value that already has the type.",
        verdict: "open",
        class: "Exact",
        program: `
struct D end
Base.convert(::Type{D}, d::D) = error("never called")
f(v) = (x::D = v; x)
println(f(D()))`,
        answer: "D()",
        text: `
The manual says that every assigned value is converted with \`convert\`
([declarations](julia:doc/src/manual/types.md#L85)), and that \`convert\` is expected to return such a value as it
is ([conversion](julia:doc/src/manual/conversion-and-promotion.md#L133)). Only a \`convert\` that breaks the second
rule shows whether it's called. Every version since 1.10 skips it.`,
        refused: { liftedBy: [2082] },
      },
      {
        slug: "repeated_index_update",
        rule: "`x[[1, 1]] .+= 1` adds one; through a view, it adds two.",
        verdict: "open",
        class: "Exact",
        program: `
x = [1]
x[[1, 1]] .+= 1
y = [1]
v = view(y, [1, 1])
v .+= 1
println((x, y))`,
        answer: "([2], [3])",
        text: `
The docstring describes an update as \`A[:] = broadcast(f, A, B)\`
([\`broadcast!\`](julia:base/broadcast.jl#L872)), which gives 2 in both cases. Through the view, the second addition
reads what the first one stored. Julia's authors have left this open since 2019 (\`JuliaLang/julia#31392\`). Every
version since 1.10 prints this.`,
        refused: { code: "R1017", liftedBy: [2061, 2093] },
      },
    ],
  },
  {
    file: "control.md",
    title: "Loops, closures and cleanup",
    entries: [
      {
        slug: "function_in_skipped_loop",
        rule: "A `global` function in a loop that never runs isn't defined.",
        verdict: "promised",
        class: "Exact",
        program: `
while false
    global f() = 1
end
println(isdefined(Main, :f))`,
        answer: "false",
        text: `
When the condition is false at the start, the body is never evaluated
([loops](julia:doc/src/manual/control-flow.md#L414)). 1.13 still created \`f\`, without a method, and printed
\`true\`. Tests of 1.14's lowering hold the new answer
([definitions](julia:JuliaLowering/test/closures.jl#L1342)).`,
      },
      {
        slug: "outer_keeps_assignment",
        rule: "With `outer`, a new value for `i` is still there in the inner loop's next round.",
        verdict: "open",
        class: "Exact",
        program: `
let i = 0
    for outer i in 1:1, j in 1:2
        println((i, j))
        i = 3
    end
end`,
        answer: "(1, 1)\n(3, 2)",
        text: `
The manual says that both variables are set again in each round of the inner loop
([nested loops](julia:doc/src/manual/control-flow.md#L564)). Without \`outer\` that holds, and the second line is
\`(1, 2)\`. It doesn't mention \`outer\` there. Every version since 1.10 prints this.`,
      },
      {
        slug: "closures_share_outer",
        rule: "Closures made in a loop share a variable from outside the loop.",
        verdict: "a bug",
        issue: 936,
        class: "Exact",
        program: `
function f()
    local x
    fs = Any[]
    for i in 1:2
        x = i
        push!(fs, () -> x)
    end
    fs[1]()
end
println(f())`,
        answer: "2",
        rc1: "1",
        rc2: "1",
        text: `
There is one \`x\`, and its last value is 2: an assignment goes to the local that exists
([scope](julia:doc/src/manual/variables-and-scoping.md#L238)). Only variables that are new in the body are fresh in
each round ([loops](julia:doc/src/manual/variables-and-scoping.md#L653)). New in 1.14: 1.13 prints 2.`,
        refused: { code: "R1018", liftedBy: [1658, 2060] },
      },
      {
        slug: "return_in_finally",
        rule: "A `return` in `finally` makes the error disappear.",
        verdict: "promised",
        class: "Exact",
        program: `
function f()
    try
        error("lost")
    finally
        return 2
    end
end
println(f())`,
        answer: "2",
        text: `
\`finally\` runs on the way out, and the error goes on when it's done
([\`finally\`](julia:doc/src/manual/control-flow.md#L898)). A \`return\` leaves before that. The same is true of
\`break\` and \`continue\`, which Julia's tests hold
([exceptions](julia:JuliaLowering/test/exceptions.jl#L481)).`,
        refused: { code: "R2500", liftedBy: [2091] },
      },
      {
        slug: "catch_negative_length",
        rule: "`try` catches the error of a negative tuple length, also when the type isn't used.",
        verdict: "a bug",
        issue: 2926,
        class: "Exact",
        program: `
function f(n)
    try
        NTuple{n,Int}
        return "no error"
    catch
        return "caught"
    end
end
println(f(-1))`,
        answer: "caught",
        rc1: "no error",
        rc2: "no error",
        text: `
\`NTuple{-1,Int}\` is an error. The compiler takes the expression for one that can't fail, and removes it because
nothing uses it. Without that step (\`--compile=min\`), Julia prints \`caught\`. It's wrong in every version since
1.10.`,
        refused: { code: "R2500", liftedBy: [1637, 2091] },
      },
    ],
  },
  {
    file: "numbers.md",
    title: "Numbers",
    entries: [
      {
        slug: "div_and_slash",
        rule: "`div(x, y)` isn't always `x / y` without its fraction.",
        verdict: "promised",
        class: "Exact",
        program: `
println((div(6.0, 0.1), 6.0 / 0.1))`,
        answer: "(59.0, 60.0)",
        text: `
The \`Float64\` written as 0.1 is a little more than a tenth, so it fits into 6 only 59 times. \`/\` rounds the
quotient to the nearest \`Float64\`, which is 60.0. \`div\` works from the exact quotient and cuts it. Its docstring
explains this pair ([\`div\`](julia:base/div.jl#L52)).`,
      },
      {
        slug: "length_wraps",
        rule: "`length` of a range can overflow without an error.",
        verdict: "promised",
        class: "Exact",
        program: `
println(length(typemin(Int):typemax(Int)))`,
        answer: "0",
        text: `
The range has 2^64 elements, and as an \`Int\` that wraps around to 0. The release notes say that \`length\` no longer
checks such ranges ([1.8](julia:HISTORY.md#L1277)), and a test asks for this 0
([ranges](julia:test/ranges.jl#L801)). \`Base.checked_length\` throws an \`OverflowError\`.`,
      },
      {
        slug: "sum_grouping",
        rule: "`sum` may add in any grouping, so its last digits aren't promised.",
        verdict: "free",
        class: "Profile",
        program: `
println(sum(fill(0.1, 31)))`,
        answer: "3.1000000000000014",
        text: `
The docstring of \`reduce\` leaves the grouping open
([associativity](julia:base/reduce.jl#L483)), and floating-point addition depends on it. The same Julia with \`-O3\`
prints 3.1000000000000005. Verne will follow Julia's reference build. Use \`foldl(+, v)\` for a fixed grouping.`,
        refused: { code: "R2500", liftedBy: [101] },
      },
      {
        slug: "fraction_to_float",
        rule: "`Float64` of a fraction is the nearest `Float64`.",
        verdict: "a bug",
        issue: 3038,
        class: "Exact",
        program: `
n = 2^53 + 1
println(Float64((n + 1) // n))`,
        answer: "1.0",
        rc1: "1.0000000000000002",
        rc2: "1.0000000000000002",
        text: `
The manual promises the nearest value for each conversion to a floating-point type
([conversion](julia:doc/src/manual/mathematical-operations.md#L546)). Julia rounds the numerator and the denominator
first, and then their quotient. Every version since 1.10 does that. It was reported in 2023
(\`JuliaLang/julia#49749\`).`,
        refused: { code: "R2500", liftedBy: [2606] },
      },
      {
        slug: "false_times_infinity",
        rule: "`false * Inf` is 0.0, but `0 * Inf` is `NaN`.",
        verdict: "promised",
        class: "Exact",
        program: `
println((false * Inf, false * -Inf, 0 * Inf))`,
        answer: "(0.0, -0.0, NaN)",
        text: `
\`false\` is a strong zero: its product with infinity or \`NaN\` is zero
([\`Bool\`](julia:base/docs/basedocs.jl#L2403)). The zero keeps the sign of the other factor. All this is true
although \`false == 0\`.`,
      },
    ],
  },
  {
    file: "types.md",
    title: "Types and dispatch",
    entries: [
      {
        slug: "tuple_of_unions",
        rule: "`A <: B` is false when a value of `A` isn't in `B`.",
        verdict: "a bug",
        issue: 540,
        variant: "0004",
        class: "Exact",
        program: `
U = Union{Int8,Int16,Int32}
A, B, C = Union{Int8,Int16}, Union{Int8,Int32}, Union{Int16,Int32}
R = Union{Tuple{A,A,A},Tuple{B,B,B},Tuple{C,C,C}}
x = (Int8(1), Int16(1), Int32(1))
println((Tuple{U,U,U} <: R, x isa Tuple{U,U,U}, x isa R))`,
        answer: "(false, true, false)",
        rc1: "(true, true, false)",
        rc2: "(true, true, false)",
        text: `
A type is a set of values, and \`<:\` asks for a subset
([types](julia:doc/src/devdocs/types.md#L22)). Here \`x\` is in the left type and not in the right one. Julia stops
going through the combinations too early.`,
      },
      {
        slug: "empty_broadcast_type",
        rule: "The element type of an empty broadcast is a guess of the compiler.",
        verdict: "free",
        class: "Exact",
        program: `
println(eltype(typeof.(Int[])))`,
        answer: "DataType",
        text: `
Without an element to look at, Julia takes the type that inference expects
([empty](julia:base/broadcast.jl#L961)). Its documentation says that such a guess can change at any time
([\`promote_op\`](julia:base/promotion.jl#L537)). With \`--compile=min\`, the same Julia prints
\`Core.TypeEgal{Int64}\`.`,
        refused: { code: "R2500", liftedBy: [2061, 2093] },
      },
      {
        slug: "parameter_without_value",
        rule: "A type parameter can be without a value in its own method.",
        verdict: "promised",
        class: "Exact",
        program: `
f(::Tuple{Vararg{T}}) where {T} = @isdefined(T)
println((f(()), f((1,))))`,
        answer: "(false, true)",
        text: `
\`()\` matches the signature, but has no element that says what \`T\` is. The method runs all the same, and reading
\`T\` throws an \`UndefVarError\`. Base has a method that counts on it, and a comment that says so
([\`reduce_empty_iter\`](julia:base/reduce.jl#L385)).`,
        refused: { code: "R2500", liftedBy: [2611] },
      },
      {
        slug: "datatype_method",
        rule: "`f(::DataType)` wins over `f(::Type{T}) where {T}`, but not when `T` has a bound.",
        verdict: "promised",
        class: "Exact",
        program: `
f(::Type{T}) where {T} = "any type"
f(::DataType) = "DataType"
f(::Type{T}) where {T<:Integer} = "integer type"
println((f(Float64), f(Int)))`,
        answer: `("DataType", "integer type")`,
        text: `
\`Float64\` fits the first two methods, and \`Int\` fits all three. The method for any type also takes types such as
\`Vector\`, which aren't a \`DataType\`. Julia's tests fix both halves
([specificity](julia:test/specificity.jl#L332)).`,
        refused: { code: "R1580", liftedBy: [1503] },
      },
      {
        slug: "alias_zero_length",
        rule: "`F{0,Int,String}` gives each argument to its own parameter.",
        verdict: "a bug",
        issue: 3043,
        class: "Exact",
        program: `
F{N,T,U} = Tuple{NTuple{N,T},U}
println(F{0,Int,String})`,
        answer: "Tuple{Tuple{}, String}",
        rc1: "Tuple{Tuple{}, Int64}",
        rc2: "Tuple{Tuple{}, Int64}",
        text: `
The arguments are put in one after the other, each for the outermost parameter
([application](julia:doc/src/manual/types.md#L1126)). \`NTuple{0,T}\` is \`Tuple{}\`, so Julia drops \`T\` as unused.
\`Int\` then lands in \`U\`, and \`String\` is lost without an error. Every version since 1.10 does that.`,
        refused: { liftedBy: [2474] },
      },
    ],
  },
];
