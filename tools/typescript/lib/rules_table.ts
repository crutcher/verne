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
      {
        slug: "index_calls_base",
        rule: "`a[i]` calls `Base.getindex`, whatever `getindex` means around it.",
        verdict: "promised",
        class: "Exact",
        program: `
getindex(x::Int, i) = 0
println((1[1], getindex(1, 1)))`,
        answer: "(1, 0)",
        text: `
The manual says that bracket indexing is equivalent to a call of \`getindex\`
([indexing](julia:doc/src/manual/arrays.md#L628)). It's \`Base\`'s function that is meant. The \`getindex\`
defined here is a new one, of this module, and only a call that is written out reaches it.`,
      },
      {
        slug: "fixed_beats_variadic",
        rule: "A method that names two arguments wins over one that takes any number.",
        verdict: "promised",
        class: "Exact",
        program: `
f(x, y) = "two"
f(x...) = "any number"
println((f(1, 2), f(1)))`,
        answer: "(\"two\", \"any number\")",
        text: `
Both methods take two values of any type, and there is no ambiguity. The one with a fixed number of arguments
is the more specific one. The manual says so of a catch-all
([methods](julia:doc/src/manual/methods.md#L241)).`,
      },
      {
        slug: "call_on_the_left",
        rule: "`f(x) = v` defines a method. It never stores `v` in what `f(x)` gives.",
        verdict: "promised",
        class: "Exact",
        program: `
mutable struct Box
    x::Int
end
b = Box(0)
content(a) = a.x
content(b) = 7
println((b.x, content(b)))`,
        answer: "(0, 7)",
        text: `
The last line but one looks like a write into \`b.x\`. It defines \`content\` again, with an argument that happens
to be named \`b\`, and \`b.x\` keeps its 0. The manual says that a call can't be assigned to
([differences from R](julia:doc/src/manual/noteworthy-differences.md#L150)).`,
      },
      {
        slug: "stack_depth",
        rule: "How deep a recursion can go isn't promised.",
        verdict: "free",
        class: "Profile",
        program: `
f(n) = n == 0 ? 0 : 1 + f(n - 1)
println(f(8192))`,
        answer: "8192",
        text: `
The same Julia with \`--compile=min\` throws a \`StackOverflowError\` here, with a warning. The limit is the size
of the stack, and each way of running the code uses its own amount of it for a call.`,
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
      {
        slug: "chain_middle_once",
        rule: "`a < m() < b` calls `m` once.",
        verdict: "promised",
        class: "Exact",
        program: `
n = 0
m() = (global n += 1; 2)
println((1 < m() < 3, n))`,
        answer: "(true, 1)",
        text: `
The chain means two comparisons joined by \`&&\`, but written out that way it would call \`m\` twice. The manual
says that the middle expression is evaluated only once
([chains](julia:doc/src/manual/mathematical-operations.md#L385)).`,
      },
      {
        slug: "dotted_chain_base_and",
        rule: "A dotted chain joins its comparisons with `Base`'s `&`, whatever `&` means around it.",
        verdict: "promised",
        class: "Exact",
        program: `
let (&) = (x, y) -> false
    println((1 .< 2 .< 3, true & true))
end`,
        answer: "(true, false)",
        text: `
The manual says that elementwise chains use the \`&\` operator
([chains](julia:doc/src/manual/mathematical-operations.md#L363)). 1.14 takes \`Base\`'s, while an \`&\` that is
written out is the local one. 1.10 to 1.13 use the local one in both places, and print (false, false).`,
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
      {
        slug: "repeated_target",
        rule: "`x, x = 1, 2` leaves 2 in `x`.",
        verdict: "promised",
        class: "Exact",
        program: `
x, x = 1, 2
println(x)`,
        answer: "2",
        text: `
A name may stand twice on the left. The values are assigned to the variables one after another
([destructuring](julia:doc/src/manual/functions.md#L396)), so the last one stays.`,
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
        refused: { code: "R4901", liftedBy: [1658, 2060] },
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
      {
        slug: "finally_return_wins",
        rule: "A `return` in `finally` replaces the value that `try` was returning.",
        verdict: "promised",
        class: "Exact",
        program: `
function f()
    try
        return 1
    finally
        return 2
    end
end
println(f())`,
        answer: "2",
        text: `
\`finally\` runs however the block is left, a \`return\` included
([finally](julia:doc/src/manual/control-flow.md#L903)). Its own \`return\` happens then, and the first one never
finishes.`,
      },
      {
        slug: "if_without_else",
        rule: "An `if` that takes no branch gives `nothing`, but a failed `&&` gives `false`.",
        verdict: "promised",
        class: "Exact",
        program: `
println(if false
    1
end)
println(false && 1)`,
        answer: "nothing\nfalse",
        text: `
The manual offers \`cond && statement\` in place of a short \`if\`
([short-circuit evaluation](julia:doc/src/manual/control-flow.md#L333)). The two do the same, but their values
differ: \`&&\` gives the value of the last part that it evaluated.`,
      },
      {
        slug: "break_leaves_nest",
        rule: "`break` in a loop over two ranges leaves both.",
        verdict: "promised",
        class: "Exact",
        program: `
for i in 1:2, j in 1:2
    println((i, j))
    break
end`,
        answer: "(1, 1)",
        text: `
\`for i in 1:2, j in 1:2\` reads like two nested loops, where \`break\` would end the inner one and print
(2, 1) next. The manual says that it ends the whole nest
([loops](julia:doc/src/manual/control-flow.md#L563)).`,
      },
      {
        slug: "else_skipped_on_return",
        rule: "The `else` of a `try` doesn't run when the `try` block returns.",
        verdict: "promised",
        class: "Exact",
        program: `
function f()
    try
        return 1
    catch
        return 2
    else
        print("else ran ")
    end
end
println(f())`,
        answer: "1",
        text: `
\`else\` is for a block that reaches its end without an error
([else](julia:doc/src/manual/control-flow.md#L866)). A \`return\` leaves before that, although nothing was
thrown.`,
      },
      {
        slug: "for_iterates_once",
        rule: "`for` keeps the value that it started to iterate, also when the loop gives its name a new one.",
        verdict: "promised",
        class: "Exact",
        program: `
let iter = (1, 2)
    for x in iter
        println(x)
        iter = ()
    end
end`,
        answer: "1\n2",
        text: `
The manual writes the loop out as calls of \`iterate(iter)\` and \`iterate(iter, state)\`
([iteration](julia:doc/src/manual/interfaces.md#L45)). Read with a name for \`iter\`, the second call would get the
empty tuple. It gets the value from the start of the loop.`,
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
      {
        slug: "div_typemin_promotes",
        rule: "`div` of the lowest `Int8` by -1 throws only when both are `Int8`.",
        verdict: "promised",
        class: "Exact",
        program: `
println(div(typemin(Int8), -1))
try
    div(typemin(Int8), Int8(-1))
catch e
    println(typeof(e))
end`,
        answer: "128\nDivideError",
        text: `
The manual says that dividing the lowest number by -1 throws
([division errors](julia:doc/src/manual/integers-and-floating-point-numbers.md#L263)). It's the type of the
result that counts. \`-1\` is an \`Int\`, so the \`Int8\` is widened first, and 128 fits.`,
      },
      {
        slug: "e_is_exponent",
        rule: "`2E3` is a number although `E3` is a variable, and `2e` is twice `e`.",
        verdict: "promised",
        class: "Exact",
        program: `
e = 4
E3 = 5
println((2e, 2E3))`,
        answer: "(8, 2000.0)",
        text: `
A digit after the \`e\` or \`E\` makes a floating-point literal
([literal ambiguities](julia:doc/src/manual/integers-and-floating-point-numbers.md#L750)), whatever variables
there are. Without a digit there is no exponent, and the number multiplies the variable.`,
      },
      {
        slug: "unary_plus_bool",
        rule: "`+true` is the number 1, not `true`.",
        verdict: "promised",
        class: "Exact",
        program: `
println((+true === true, +true == true, +true))`,
        answer: "(false, true, 1)",
        text: `
The manual lists unary plus as the identity
([operators](julia:doc/src/manual/mathematical-operations.md#L14)). It also says that arithmetic on \`Bool\`s
alone works on \`Int\`s ([Bool](julia:doc/src/manual/mathematical-operations.md#L62)), and that rule wins.`,
      },
      {
        slug: "signed_unsigned_compare",
        rule: "Integers of different signedness are compared by value, not by their bits.",
        verdict: "promised",
        class: "Exact",
        program: `
println((Int8(-1) == 0xff, Int8(-1) < 0xff))`,
        answer: "(false, true)",
        text: `
\`Int8(-1)\` and \`0xff\` have the same eight bits, but one is -1 and the other 255. The manual says that integers
are compared by their bits ([comparisons](julia:doc/src/manual/mathematical-operations.md#L279)), which describes
two integers of one type.`,
      },
      {
        slug: "unsigned_div_wraps",
        rule: "`div` of an unsigned number by a negative one wraps around.",
        verdict: "promised",
        class: "Exact",
        program: `
println(div(0x05, Int8(-2)))`,
        answer: "254",
        text: `
The result is unsigned, as the first argument is ([the method](julia:base/int.jl#L281)). The exact quotient is
-2.5, cut towards zero to -2 ([\`div\`](julia:doc/src/manual/mathematical-operations.md#L615)), and -2 as a
\`UInt8\` is 254. Nothing is thrown.`,
      },
      {
        slug: "fptosi_out_of_range",
        rule: "`fptosi` of a number that doesn't fit may give any `Int`.",
        verdict: "free",
        class: "Profile",
        program: `
f(x) = Core.Intrinsics.fptosi(Int, x)
println(f(1e300))`,
        answer: "-9223372036854775808",
        text: `
\`unsafe_trunc\` is this intrinsic, and its docstring says that it returns an arbitrary value where the number
doesn't fit ([\`unsafe_trunc\`](julia:base/float.jl#L394)). The same Julia with \`--compile=min\` prints 0.`,
      },
      {
        slug: "nan_payload",
        rule: "Arithmetic may change the bits of a NaN.",
        verdict: "free",
        class: "Profile",
        program: `
f(x) = Core.Intrinsics.bitcast(Int, Core.Intrinsics.ceil_llvm(x))
x = Core.Intrinsics.bitcast(Float64, 9218868437227405313)
println(f(x))`,
        answer: "9221120237041090561",
        text: `
The input is a signalling NaN, and rounding it up gives a quiet one with other bits. The same Julia with
\`--compile=min\` gives the bits back unchanged, 9218868437227405313. We found no promise in Julia about
them.`,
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
      {
        slug: "subtype_transitive",
        rule: "If `A <: B` and `B <: C`, then `A <: C`.",
        verdict: "a bug",
        issue: 598,
        variant: "0006",
        class: "Exact",
        program: `
A = Tuple{Type{Int}}
B = Tuple{Union{DataType,UnionAll}}
C = Union{Tuple{DataType},Tuple{UnionAll}}
println((A <: B, B <: C, A <: C))`,
        answer: "(true, true, true)",
        rc1: "(true, true, false)",
        rc2: "(true, true, false)",
        text: `
Julia calls \`<:\` a partial order, so it's transitive ([\`<:\`](julia:base/operators.jl#L14)). 1.14 loses this
for a tuple that holds \`Type{Int}\`, against a union of tuples. 1.10 to 1.13 print three times true.`,
      },
      {
        slug: "type_of_a_type",
        rule: "The type of a type is `DataType`, `UnionAll`, `Union` or `Core.TypeofBottom`.",
        verdict: "promised",
        class: "Exact",
        program: `
println((typeof(Int), typeof(Vector), typeof(Union{Int,String}), typeof(Union{})))`,
        answer: "(DataType, UnionAll, Union, Core.TypeofBottom)",
        text: `
\`Vector\` and \`Union{}\` are types too, but not of the kind that \`Int\` is. The manual's section on the types of
types shows them ([types](julia:doc/src/manual/types.md#L1434)). A method for \`::DataType\` doesn't take
\`Vector\`.`,
      },
      {
        slug: "same_struct_again",
        rule: "Declaring a `struct` again, unchanged, keeps the type, also one that holds itself.",
        verdict: "promised",
        class: "Exact",
        program: `
struct Node
    next::Union{Node,Nothing}
end
first_node = Node
struct Node
    next::Union{Node,Nothing}
end
println(first_node === Node)`,
        answer: "true",
        text: `
So a file can be run twice in one session. A test of Julia asks for it with a type that refers to itself
([test](julia:test/core.jl#L8452)). 1.12.6 made a second type here, and prints false.`,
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
      {
        slug: "blank_lines_indentation",
        rule: "A line of only spaces doesn't change the indentation of a triple-quoted string.",
        verdict: "a bug",
        issue: 3040,
        variant: "0014",
        class: "Exact",
        program: `
s = """
    x
 
    y"""
println(repr(s))`,
        answer: "\"x\\n \\ny\"",
        rc1: "\"   x\\n\\n   y\"",
        rc2: "\"   x\\n\\n   y\"",
        text: `
The line between has one space. The manual leaves such lines out when it takes the common indentation
([strings](julia:doc/src/manual/strings.md#L626)), so four spaces go, and that line, which doesn't start with
them, stays. Every version since 1.10 takes one.`,
      },
      {
        slug: "byte_inside_character",
        rule: "A string is indexed by bytes, and not every byte starts a character.",
        verdict: "promised",
        class: "Exact",
        program: `
s = "αx"
println(codeunit(s, 2))
try
    println(s[2])
catch
    println("s[2] throws")
end`,
        answer: "177\ns[2] throws",
        text: `
\`α\` takes two bytes. \`codeunit\` reads any byte. \`s[2]\` asks for the character that starts at byte 2, and
none does, so it throws a \`StringIndexError\` rather than give a part of \`α\`
([strings](julia:doc/src/manual/strings.md#L18)).`,
      },
      {
        slug: "char_without_code_point",
        rule: "A `Char` converts to a number exactly when it has a code point.",
        verdict: "promised",
        class: "Exact",
        program: `
println(Int('\\ud800'))
try
    println(Int('\\xff'))
catch
    println("Int('\\\\xff') throws")
end`,
        answer: "55296\nInt('\\xff') throws",
        text: `
\`'\\ud800'\` is a surrogate, which stands for no character, but it has a code point. \`'\\xff'\` holds a byte
that no UTF-8 text has. It's still a \`Char\`, and it has no number
([characters](julia:doc/src/manual/strings.md#L48)).`,
      },
      {
        slug: "interpolation_uses_base",
        rule: "Interpolation calls `Base.string`, whatever `string` means around it.",
        verdict: "promised",
        class: "Exact",
        program: `
let string = x -> "local", x = 2
    println(("$x", string(x)))
end`,
        answer: "(\"2\", \"local\")",
        text: `
The manual says that a literal with \`$\` is rewritten to a call of \`string\`
([interpolation](julia:doc/src/manual/strings.md#L548)). It's \`Base\`'s function: only the call that is written
out reaches the local one.`,
      },
      {
        slug: "string_of_string",
        rule: "`string(x)` has the text of `x`, but needn't be `x`.",
        verdict: "promised",
        class: "Exact",
        program: `
s = SubString("abc", 2)
println((string('α') === 'α', string(s) == s, string(s) === s))`,
        answer: "(false, true, false)",
        text: `
The manual calls \`string\` the identity for strings and characters
([interpolation](julia:doc/src/manual/strings.md#L589)). It means the text. A \`Char\` or a \`SubString\` comes
back as a new \`String\`.`,
      },
      {
        slug: "empty_string_index",
        rule: "`firstindex` of an empty string is 1, an index that the string doesn't have.",
        verdict: "promised",
        class: "Exact",
        program: `
println((firstindex(""), isvalid("", 1), lastindex("")))`,
        answer: "(1, false, 0)",
        text: `
The manual says that \`firstindex\` is always 1 for strings
([functions](julia:doc/src/manual/strings.md#L767)). An empty string has nothing there, and \`lastindex\` gives
0.`,
      },
      {
        slug: "iterate_inside_character",
        rule: "`iterate` from a byte inside a character may give a piece of it.",
        verdict: "free",
        class: "Profile",
        program: `
println(iterate("αβ", 2))`,
        answer: "('\\xb1', 3)",
        text: `
Byte 2 is the second byte of \`α\`. Indexing there throws, but \`iterate\` returns a \`Char\` made of that byte.
Its docstring lets it assume that the index starts a character
([\`iterate\`](julia:base/strings/basic.jl#L152)).`,
      },
      {
        slug: "var_keyword_name",
        rule: "A keyword can be a variable's name when it's written `var\"else\"`.",
        verdict: "promised",
        class: "Exact",
        program: `
var"else" = 1
println(var"else" + 1)`,
        answer: "2",
        text: `
The manual says that the keywords are the only names that are disallowed
([variable names](julia:doc/src/manual/variables.md#L139)). \`var"…"\` makes a name of any text, a keyword
too.`,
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
