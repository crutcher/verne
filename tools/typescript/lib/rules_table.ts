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
  /** Why. `](julia:PATH#L1)` links to a line of Julia's source at 1.14.0-rc2. */
  text: string;
  /** Verne refuses the program so far: the code it prints, if any, and the open issues that would lift it. */
  refused?: { code?: string; liftedBy: number[] };
};

/** A topic: one page of docs/rules/. */
export type Topic = { file: string; title: string; entries: Entry[] };

/** The commit of Julia that the links go to: 1.14.0-rc2. */
export const JULIA_COMMIT = "ca0c5c992f978e223b91217c95ee1c758f5b1eba";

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
      {
        slug: "default_saves_argument",
        rule: "Assigning to an argument in a default can't change the value already passed.",
        verdict: "a bug",
        issue: 3034,
        variant: "0012",
        class: "Exact",
        program: `
f(x, y=(x=2), z=0) = x
println(f(1))`,
        answer: "1",
        rc1: "2",
        rc2: "2",
        text: `
The method for one argument forwards it to the method for three
([optional arguments](julia:doc/src/manual/methods.md#L885)). In \`f(x, (x=2), 0)\` the first argument
is already 1 when the assignment runs. Both release candidates read \`x\` again. 1.10 and 1.13 print 1.`,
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
from left to right ([keywords](julia:test/keywordargs.jl#L328)). We found neither a test nor a sentence about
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
      {
        slug: "weak_global",
        rule: "An untyped global can't take a narrower type after its first assignment.",
        verdict: "a bug",
        issue: 3331,
        class: "Exact",
        program: `
module A
    global x
    setglobal!(A, :x, "ok")
    try
        global x::AbstractString
        println("accepted")
    catch e
        println(typeof(e))
    end
end`,
        answer: "ErrorException",
        rc1: "accepted",
        rc2: "accepted",
        text: `
The write fixes the binding type at \`Any\`. A later declaration can't narrow it
([typed globals](julia:doc/src/manual/variables-and-scoping.md#L803)). The string fits
\`AbstractString\`, but a writer could still store an integer. 1.10 rejects the declaration. 1.13 accepts it.`,
        refused: { code: "R1508", liftedBy: [2798] },
      },
      {
        slug: "import_after_global",
        rule: "An explicit import can take the place of a bare `global` declaration.",
        verdict: "a bug",
        issue: 3042,
        class: "Exact",
        program: `
module A
    x = 1
end
global b
import .A: x as b
println(isdefined(Main, :b))`,
        answer: "true",
        rc1: "false",
        rc2: "false",
        text: `
The manual ranks \`global b\` below an explicit import
([precedence](julia:doc/src/manual/modules.md#L339)). No one has given \`b\` a value or a type.
Julia warns of a conflict, ignores the import and leaves \`b\` without a value.`,
        refused: { code: "R4111", liftedBy: [2354] },
      },
      {
        slug: "property_and_field",
        rule: "Giving a property the name of a field doesn't change what `getfield` reads.",
        verdict: "promised",
        class: "Exact",
        program: `
struct Box
    n::Int
end
Base.getproperty(b::Box, s::Symbol) = 2
b = Box(1)
println((b.n, getfield(b, :n)))`,
        answer: "(2, 1)",
        text: `
\`b.n\` calls [\`getproperty\`](julia:base/docs/basedocs.jl#L3885). Our method answers 2 for every
name. [\`getfield\`](julia:base/docs/basedocs.jl#L2612) reads the stored value directly. Code that
inspects the representation of a value can rely on that difference.`,
      },
      {
        slug: "unused_conversion",
        rule: "Building a typed array still calls the conversion when nobody uses the array.",
        verdict: "a bug",
        issue: 2890,
        class: "Exact",
        program: `
struct C end
const n = Ref(0)
Base.convert(::Type{Float64}, ::C) = (n[] += 1; 1.0)
f(x) = (Float64[x]; nothing)
f(C())
println(n[])`,
        answer: "1",
        rc1: "0",
        rc2: "0",
        text: `
Storing an element calls \`convert\` for the array's element type
([conversion](julia:doc/src/manual/conversion-and-promotion.md#L105)). The [array literal](julia:base/array.jl#L445)
promises the compiler it has no side effects. The counter shows why that promise is too strong.`,
        refused: { code: "R1591", liftedBy: [3206] },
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
      {
        slug: "mixed_zero_order",
        rule: "A negative floating zero comes before a rational zero, even though they compare equal with `==`.",
        verdict: "a bug",
        issue: 1477,
        class: "Exact",
        program: `
x, y = -0.0, 0//1
println((x == y, isless(x, y), cmp(x, y)))`,
        answer: "(true, true, -1)",
        rc1: "(true, true, 0)",
        rc2: "(true, true, 0)",
        text: `
[\`cmp\`](julia:base/operators.jl#L493) uses the order of \`isless\`. Once \`isless(x, y)\` holds,
there can't be a tie. Julia returns 0 for this pair, as if both zeros had the same sign.`,
        refused: { code: "R2500", liftedBy: [2606] },
      },
      {
        slug: "unsigned_divisor",
        rule: "An exact multiple has zero remainder even when the divisor is unsigned and the quotient rounds up.",
        verdict: "a bug",
        issue: 2851,
        class: "Exact",
        program: `
println(Int(rem(10, 0x05, RoundUp)))`,
        answer: "0",
        rc1: "10",
        rc2: "10",
        text: `
\`0x05\` is five as a \`UInt8\`. The quotient is exactly two, so rounding it changes nothing.
With a positive divisor the remainder must be
between −5 and 0, excluding −5 ([rounding up](julia:base/div.jl#L99)).`,
        refused: { code: "R2500", liftedBy: [101] },
      },
      {
        slug: "power_below_limit",
        rule: "The largest power of 8 that fits in an integer stays positive, even if the next power overflows.",
        verdict: "a bug",
        issue: 3166,
        class: "Exact",
        program: `
println(prevpow(8, typemax(Int)))`,
        answer: "1152921504606846976",
        rc1: "-9223372036854775808",
        rc2: "-9223372036854775808",
        text: `
On a 64-bit machine, \`8^20\` fits and \`8^21\` is one too large. The next power wraps to the most
negative integer. That number passes the upper bound but fails the other half of the
[definition](julia:base/intfuncs.jl#L672).`,
        refused: { code: "R2500", liftedBy: [101] },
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
        refused: { code: "R1580", liftedBy: [2462] },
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
      {
        slug: "split_tuple_lengths",
        rule: "A union can cover a tuple type by taking the empty tuple in one arm and the rest in another.",
        verdict: "a bug",
        issue: 579,
        class: "Exact",
        program: `
A = Tuple{Vararg{Int}}
B = Tuple{Int,Vararg{Integer}}
println(A <: Union{Tuple{},B})`,
        answer: "true",
        rc1: "false",
        rc2: "false",
        text: `
[\`Vararg{Int}\`](julia:doc/src/manual/types.md#L1032) admits any number of integers of type \`Int\`.
If there's a first one, \`B\` takes it and admits every remaining element. That covers [every tuple](julia:doc/src/devdocs/types.md#L22) in \`A\`.`,
        refused: { code: "R2500", liftedBy: [2611] },
      },
      {
        slug: "intersection_witness",
        rule: "A value that belongs to two types also belongs to their intersection.",
        verdict: "a bug",
        issue: 2885,
        class: "Exact",
        program: `
A = Tuple{Real,Vararg{Union{String,T}}} where T<:Real
B = Tuple{S,Vararg{Union{String,S}}} where S
X = Tuple{Int,Int,String}
println((X <: A, X <: B, X <: typeintersect(A, Union{Nothing,B})))`,
        answer: "(true, true, true)",
        rc1: "(true, true, false)",
        rc2: "(true, true, false)",
        text: `
Choose \`Int\` for both parameters. The second element uses that choice and the third uses
\`String\`. Adding \`Nothing\` to one side cannot remove this common tuple
([even an approximate intersection must contain it](julia:base/runtime_internals.jl#L1225)).`,
        refused: { code: "R2500", liftedBy: [2611] },
      },
    ],
  },
  {
    file: "parsing.md",
    title: "Parsing and strings",
    entries: [
      {
        slug: "closing_indent",
        rule: "The line that closes a triple-quoted string counts towards its indentation.",
        verdict: "promised",
        class: "Exact",
        program: `
s = """
    a
    b
  """
println(s == "  a\\n  b\\n")`,
        answer: "true",
        text: `
The letters start after four spaces, the closing quotes after two. Only two spaces come off each line.
Other lines of just spaces or tabs don't get a vote
([triple quotes](julia:doc/src/manual/strings.md#L625)).`,
      },
      {
        slug: "whole_number",
        rule: "The imaginary unit must end the number, even when there's no real part.",
        verdict: "a bug",
        issue: 2855,
        class: "Exact",
        program: `
println(tryparse(Complex{Int}, "3ixyz"))`,
        answer: "nothing",
        rc1: "0 + 3im",
        rc2: "0 + 3im",
        text: `
The [grammar](julia:base/parse.jl#L8) allows \`3i\`, \`3j\` and \`3im\`. None of those spellings
takes another letter after the unit. Julia accepts just the prefix and discards \`xyz\`.`,
        refused: { code: "R2500", liftedBy: [2612] },
      },
      {
        slug: "whole_character",
        rule: "A string search can't end halfway through a character.",
        verdict: "a bug",
        issue: 2854,
        variant: "0013",
        class: "Exact",
        program: `
println(findnext("a\\xce", "aα", 1))`,
        answer: "nothing",
        rc1: "1:2",
        rc2: "1:2",
        text: `
The [slice at the match](julia:base/strings/search.jl#L492) must equal the pattern.
The byte \`0xce\` begins the two-byte letter α. A slice ending at index 2 includes the whole
letter. The pattern has only its first byte.`,
      },
      {
        slug: "filename_view",
        rule: "A view of a string can serve as the filename of code read from memory.",
        verdict: "a bug",
        issue: 3406,
        class: "Exact",
        program: `
name = SubString("abc", 2)
try
    println(include_string(Main, "1", name))
catch e
    println(typeof(e))
end`,
        answer: "1",
        rc1: "TypeError",
        rc2: "TypeError",
        text: `
[\`include_string\`](julia:base/loading.jl#L3662) takes an \`AbstractString\` for both the source and
the filename. A [view](julia:base/strings/substring.jl#L50) meets that contract. Copying it to
a \`String\` should make no difference. 1.10 and 1.13 print 1.`,
        refused: { code: "R2500", liftedBy: [2355] },
      },
      {
        slug: "command_words",
        rule: "An array inside a command word makes one word per element, each with the same prefix.",
        verdict: "promised",
        class: "Exact",
        program: `
xs = ["one", "two"]
println(\`echo pre$xs\`[3])`,
        answer: "pretwo",
        text: `
The [interpolation](julia:doc/src/manual/running-external-programs.md#L154) makes three words,
\`echo\`, \`preone\` and \`pretwo\`. The program reads the third one without running the command.
Even a space inside an element stays in its word.`,
        refused: { code: "R1017", liftedBy: [2060] },
      },
    ],
  },
  {
    file: "collections.md",
    title: "Collections and reductions",
    entries: [
      {
        slug: "empty_endpoints",
        rule: "An empty range can have a first and a last endpoint.",
        verdict: "promised",
        class: "Exact",
        program: `
r = 3:1
println((length(r), first(r), last(r)))`,
        answer: "(0, 3, 2)",
        text: `
A range with step 1 stops just before the first value when it's empty
([integer ranges](julia:base/range.jl#L448)). [\`last\`](julia:base/abstractarray.jl#L513)
gives that endpoint. Getting 2 doesn't mean a loop over \`r\` will ever visit 2.`,
      },
      {
        slug: "zip_keeps_next",
        rule: "An empty input to `zip` leaves a stateful input untouched, even inside `enumerate`.",
        verdict: "a bug",
        issue: 3614,
        class: "Exact",
        program: `
a = Iterators.Stateful(1:3)
b = Iterators.filter(isodd, 2:2)
println((length(collect(zip(enumerate(a), b))), popfirst!(a)))`,
        answer: "(0, 1)",
        rc1: "(0, 2)",
        rc2: "(0, 2)",
        text: `
The filter has no odd number to offer. [\`zip\`](julia:base/iterators.jl#L347) promises to spare
the stateful input when the other one runs out. Here \`enumerate\` fails to pass on
[\`isdone\`](julia:doc/src/manual/interfaces.md#L27). Counting pairs alone misses the lost 1.`,
        refused: { code: "R4119", liftedBy: [3152] },
      },
      {
        slug: "cartesian_bounds",
        rule: "An index outside the array can't have a value assigned to it.",
        verdict: "a bug",
        issue: 3046,
        class: "Exact",
        program: `
a = trues(2, 2, 2)
println(isassigned(a, CartesianIndex(1, 3)))`,
        answer: "false",
        rc1: "true",
        rc2: "true",
        text: `
The second coordinate is 3 in a dimension of length 2. [\`isassigned\`](julia:base/essentials.jl#L1124)
must return \`false\` outside the bounds. A check of the linear position alone can miss
the error because the next plane still has storage.`,
        refused: { code: "R2500", liftedBy: [2061] },
      },
      {
        slug: "constructor_map",
        rule: "Mapping a type over a collection keeps whatever its calls return.",
        verdict: "a bug",
        issue: 3332,
        class: "Exact",
        program: `
struct A end
A(x::Int) = x
try
    println(map(A, [1, 2]))
catch e
    println(typeof(e))
end`,
        answer: "[1, 2]",
        rc1: "TypeError",
        rc2: "TypeError",
        text: `
[\`map\`](julia:base/abstractarray.jl#L3490) applies its first argument to each element.
A [constructor](julia:doc/src/manual/conversion-and-promotion.md#L148) can return an integer here.
Julia builds an integer array and then [insists](julia:base/array.jl#L865) that it hold instances of \`A\`.`,
        refused: { code: "R2500", liftedBy: [101] },
      },
      {
        slug: "sum_real_inputs",
        rule: "Summing a function over a row or column doesn't give it an extra zero.",
        verdict: "a bug",
        issue: 3587,
        class: "Exact",
        program: `
f(x) = iszero(x) ? missing : x
println(only(sum(f, [1;;]; dims=1)))`,
        answer: "1",
        rc1: "missing",
        rc2: "missing",
        text: `
The [sum](julia:base/reducedim.jl#L489) is over the values of \`f\` at the elements of the array.
There's only a 1. Julia tries \`f(0)\` to start the sum and the result becomes \`missing\`.
A neutral element for addition needn't even be a legal input to \`f\`.`,
        refused: { code: "R2500", liftedBy: [101] },
      },
      {
        slug: "membership_equality",
        rule: "Looking for all members of a vector uses `==`, even for the two floating zeros.",
        verdict: "a bug",
        issue: 2852,
        class: "Exact",
        program: `
println(findall(in([0.0]), [-0.0]))`,
        answer: "[1]",
        rc1: "Int64[]",
        rc2: "Int64[]",
        text: `
[\`in\`](julia:base/operators.jl#L1489) on a vector compares elements with \`==\`, which treats the zeros
as equal. Both vectors are sorted. Julia [compares](julia:base/array.jl#L2950) their elements with
\`isless\` and steps past \`-0.0\` because it comes before \`0.0\`.`,
        refused: { code: "R2500", liftedBy: [2061] },
      },
      {
        slug: "rounded_range_search",
        rule: "A search must find every tie, even when rounding makes neighbours in a range equal.",
        verdict: "a bug",
        issue: 3428,
        class: "Exact",
        program: `
r = LinRange(1.0, nextfloat(1.0), 9)
println(searchsorted(r, 1.0) == searchsorted(collect(r), 1.0))`,
        answer: "true",
        rc1: "false",
        rc2: "false",
        text: `
The range asks for nine values between consecutive floating-point numbers.
[\`searchsorted\`](julia:base/sort.jl#L314) owes us the indices of all values equivalent to 1.0.
Computing one position from the endpoints can miss the others.`,
        refused: { code: "R2500", liftedBy: [101] },
      },
      {
        slug: "symmetric_copy",
        rule: "Broadcast assignment must copy the off-diagonal entries even when the two matrices store opposite triangles.",
        verdict: "a bug",
        issue: 3488,
        class: "Exact",
        program: `
using LinearAlgebra
a = Symmetric(zeros(2, 2), :L)
a .= Symmetric([1 2; 2 3], :U)
println(a[2, 1])`,
        answer: "2.0",
        rc1: "0.0",
        rc2: "0.0",
        text: `
The source represents 2 at both off-diagonal positions. The destination stores one of
them. Skipping both leaves a zero where [elementwise assignment](julia:doc/src/manual/functions.md#L1142)
requires a 2. 1.10 and 1.13 copy it.`,
        refused: { code: "R4101", liftedBy: [2355] },
      },
    ],
  },
];
