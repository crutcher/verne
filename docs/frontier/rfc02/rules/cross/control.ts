// Import cases from Bun. Each body runs in its own Julia module.
// The last expression pairs the observation with a prediction from the rules.
// The numbers distinguish which read or store moved, even if two of them move.
export const cases: { a: string, b: string, id: string, law: string, body: string }[] = [];

function add(a: string, b: string, id: string, law: string, body: string) {
  cases.push({ a, b, id: "ctrl_" + id, law, body });
}

// A plain store chooses its target after the value. An update needs the
// target first, to read it. Both indices always denote the only element.
// Changing the array name leaves both original vectors available for inspection.
for (const [tag, index] of [
  ["one", "1"], ["last", "end"], ["first", "begin"], ["computed", "end - 0"],
] as const) {
  add("store_order", "update_index_once", "redirect_" + tag,
    "Rebinding the array in the value redirects a plain store but an update keeps the array it read.",
    `function probe()
    a, b = [10], [20]
    t = a
    t[${index}] = (t = b; 3)
    stored = (a[1], b[1])
    a, b = [10], [20]
    t = a
    t[${index}] += (t = b; 3)
    (stored, (a[1], b[1]))
end
(probe(), ((10, 3), (13, 20)))`);

  add("store_order", "field_assignment_value", "convert_store_" + tag,
    "The field receives an integer before the array is chosen and the array receives the original float.",
    `mutable struct Cell
    n::Int
end
function probe()
    a, b = Any[0], Any[0]
    t = a
    c = Cell(0)
    t[${index}] = (c.n = (t = b; 5.0))
    (a[1] === 0, b[1] === 5.0, c.n === 5)
end
(probe(), (true, true, true))`);
}

// There are two separate reads of i by design. The target and the first
// argument both need its old value. If either read moves past the keyword,
// the changed slot tells us about the target and the low digit about the call.
for (const [where, index] of [["name", "i"], ["call", "identity(i)"]] as const) {
  for (const [what, arg] of [["name", "i"], ["call", "identity(i)"], ["splat", "(i,)..."]] as const) {
    for (const [how, args] of [
      ["before", `${arg}, k=(i=2)`],
      ["after", `${arg}; k=(i=2)`],
      ["spread", `${arg}; (k=(i=2),)...`],
    ] as const) {
      add("update_index_once", "mixed_arguments", `update_${where}_${what}_${how}`,
        "An update and its positional argument both read the old index before the keyword changes it.",
        `pick(x; k) = x + 10*k
function probe(i)
    a = [100, 200]
    a[${index}] += pick(${args})
    (a[1], a[2], i)
end
(probe(1), (121, 200, 2))`);
    }
  }
}

// A change of callee can be observed independently of a change of argument.
// Tag 1 identifies the original method and tag 2 the replacement.
for (const [read, argument] of [["name", "x"], ["call", "identity(x)"], ["splat", "(x,)..."]] as const) {
  for (const [where, args] of [
    ["inline", `${argument}, k=(a = (f=other,); x=2), 3`],
    ["tail", `${argument}, 3; k=(a = (f=other,); x=2)`],
    ["spread", `${argument}, 3; (k=(a = (f=other,); x=2),)...`],
  ] as const) {
    add("property_before_keyword", "mixed_arguments", `callee_${read}_${where}`,
      "The original property and positional value reach the call even when a keyword changes both names.",
      `chosen(x, y; k) = (1, x, y, k)
other(x, y; k) = (2, x, y, k)
function probe(x)
    a = (f=chosen,)
    a.f(${args})
end
(probe(5), (1, 5, 3, 2))`);
  }
}

// The competing method tells us how many arguments the wrapper filled.
// The call with one explicit argument checks that this method is reachable.
add("default_skips_method", "tuple_of_a_type", "default_dispatch",
  "A default reading a type parameter can force an intermediate call that reading the argument skips.",
  `via_value(x::Type{T}=Int, y=x) where {T} = y === Int ? 2 : 0
via_value(::Type{Int}) = 1
via_type(x::Type{T}=Int, y=T) where {T} = y === Int ? 2 : 0
via_type(::Type{Int}) = 1
((via_value(), via_type(), via_value(Int), via_type(Int)), (2, 1, 1, 1))`);

for (const [tag, expr] of [
  ["direct", "x"], ["closure", "(() -> x)()"], ["lazy", "true ? x : (0,)[2]"],
] as const) {
  add("default_skips_method", "default_unpacked_name", "default_scope_" + tag,
    "Filling both defaults bypasses the tuple method and reads the outer name before unpacking.",
    `x = 7
pick((x, y)=(1, 2), z=${expr}) = (x, z)
pick(::Tuple{Int,Int}) = (-1, -1)
((pick(), pick((1, 2))), ((1, 7), (-1, -1)))`);
}

for (const [slug, tag, expr, law] of [
  ["return_in_finally", "cleanup", "try error(\"lost\") finally return x end",
    "A return from cleanup inside a default ends the wrapper and suppresses the error."],
  ["return_skips_else", "else", "try return x catch; -1 else; -2 end",
    "A return from the default skips both its else clause and the body of the full method."],
  ["unselected_branch", "lazy", "x > 0 ? (return x) : (0,)[2]",
    "A return in the selected arm of a default takes priority over the full method."],
] as const) {
  add("default_skips_method", slug, "default_return_" + tag, law,
    `pick(x=3, y=(${expr})) = x + y
pick(::Int) = -3
((pick(), pick(3), pick(3, 4)), (3, -3, 7))`);
}

// Tag errors by kind so an unrelated exception fails the prediction.
const errorCode = "e isa MethodError ? -1 : e isa TypeError ? -2 : -3";
add("keyword_type_errors", "default_unpacked_name", "keyword_scope",
  "A typed keyword default uses the outer integer even when the unpacked name holds a float.",
  `x = 7
pick((x, y), t::T; z::T=x) where {T} = x + z
function probe(k)
    try
        pick((2.0, 3), 1.5; k...)
    catch e
        ${errorCode}
    end
end
((probe((;)), probe((z=7,)), probe((z=7.0,))), (-1, -2, 9.0))`);

add("keyword_type_errors", "default_skips_method", "keyword_dispatch",
  "Skipping an intermediate method exposes the bad keyword default of the full method.",
  `pick(x=1, y=x; z::Int=1.5) = x + y + z
pick(::Int; z=0) = 10
function probe(k)
    try
        pick(; k...)
    catch e
        ${errorCode}
    end
end
((probe((;)), probe((z=1.5,)), probe((z=1,)), pick(1)), (-1, -2, 3, 10))`);

for (const [tag, call] of [
  ["direct", "pick(1.5; y=1)"], ["spread", "pick(1.5; (y=1,)...)"],
] as const) {
  const setup = `pick(x::T; y::T=1) where {T} = 8
function probe(mode)
    x = 4`;
  const callOrDefault = `mode == 0 ? pick(1.5) : mode == 1 ? ${call} : pick(1.5; y=1.0)`;
  add("keyword_type_errors", "right_side_first", "keyword_partial_" + tag,
    "Either keyword error stops the first target of a tuple assignment from changing.",
    `${setup}
    try
        x, y = 5, (${callOrDefault})
        (x, y)
    catch e
        (x, ${errorCode})
    end
end
((probe(0), probe(1), probe(2)), ((4, -1), (4, -2), (5, 8)))`);

  add("keyword_type_errors", "return_skips_else", "keyword_return_" + tag,
    "A return with a bad keyword reaches catch and a successful return skips else.",
    `${setup}
    try
        return ${callOrDefault}
    catch e
        return ${errorCode}
    else
        return x
    end
end
((probe(0), probe(1), probe(2)), (-1, -2, 8))`);

  add("keyword_type_errors", "return_in_finally", "keyword_cleanup_" + tag,
    "Cleanup can recover the error kind and replace a rethrow with a return.",
    `${setup}
    try
        return ${callOrDefault}
    catch e
        x = ${errorCode}
        rethrow()
    finally
        x < 0 && return x
    end
end
((probe(0), probe(1), probe(2)), (-1, -2, 8))`);
}

// Keep the number of source assignments separate from the number of
// executed assignments. Initializing x adds a second assignment on paper.
// The let form deliberately introduces a fresh binding each time.
for (const [tag, decl, closure, expected, binding] of [
  ["outer", "local x", "() -> x", "(2, 2)", "Both closures share the final x"],
  ["initialized", "x = 0", "() -> x", "(2, 2)", "Both closures share the initialized local"],
  ["fresh", "local x", "let x=x; () -> x end", "(1, 2)", "Each let saves its own x"],
] as const) {
  add("closures_share_outer", "keep_iterable", "capture_iter_" + tag,
    binding + " even when the loop body replaces the source tuple.",
    `function probe(xs)
    ${decl}
    fs = Any[]
    for i in xs
        xs = ()
        x = i
        push!(fs, ${closure})
    end
    (fs[1](), fs[2]())
end
(probe((1, 2)), ${expected})`);

  add("closures_share_outer", "return_in_finally", "capture_cleanup_" + tag,
    binding + " through a continue that suppresses the pending error.",
    `function probe()
    ${decl}
    fs = Any[]
    for i in 1:2
        try
            error("lost")
        finally
            x = i
            push!(fs, ${closure})
            continue
        end
    end
    (fs[1](), fs[2]())
end
(probe(), ${expected})`);

  add("closures_share_outer", "right_side_first", "capture_tuple_" + tag,
    binding + " after tuple assignment reads the old counter.",
    `function probe()
    ${decl}
    n = 0
    fs = Any[]
    for i in 1:2
        n, x = i, n + 1
        push!(fs, ${closure})
    end
    (fs[1](), fs[2]())
end
(probe(), ${expected})`);

  add("closures_share_outer", "local_type_each_time", "capture_typed_" + tag,
    binding + " when the second assignment converts its value to a float.",
    `function probe(T)
    ${tag === "initialized" ? "x::T = 0" : "local x::T"}
    fs = Any[]
    for i in 1:2
        x = i
        push!(fs, ${closure})
        T = Float64
    end
    (fs[1]() === ${tag === "fresh" ? "1" : "2.0"}, fs[2]() === 2.0)
end
(probe(Int), (true, true))`);
}

for (const [tag, decl] of [["outer", "local x"], ["initialized", "x = 0"]] as const) {
  add("closures_share_outer", "default_unpacked_name", "capture_default_" + tag,
    "Both defaults read the shared outer name and each body sees its unpacked argument.",
    `function probe()
    ${decl}
    fs = Any[]
    for i in 1:2
        x = i
        push!(fs, ((x, y), z=x) -> (x, z))
    end
    (fs[1]((7, 8)), fs[2]((9, 10)))
end
(probe(), ((7, 2), (9, 2)))`);
}

// In a comma loop the second inner iteration distinguishes restoring the
// iteration variable from preserving a write through outer.
for (const [tag, write] of [
  ["direct", "i = 3"], ["unpack", "i, prior = 3, i"], ["closure", "set()"],
] as const) {
  add("outer_keeps_assignment", "return_in_finally", "outer_cleanup_" + tag,
    "A write to an outer index survives cleanup and continue into the second inner iteration.",
    `function probe()
    i = 0
    ${tag === "closure" ? "set = () -> (i = 3)" : ""}
    trace = 0
    for outer i in 1:1, j in 1:2
        try
            trace = 10*trace + i
            error("lost")
        finally
            ${write}
            continue
        end
    end
    (trace, i)
end
(probe(), (13, 3))`);

  add("outer_keeps_assignment", "keep_iterable", "outer_iter_" + tag,
    "Rebinding the inner iterable keeps the current traversal and a new traversal sees its replacement.",
    `function probe(xs)
    i = 0
    ${tag === "closure" ? "set = () -> (i = 3)" : ""}
    trace = 0
    for outer i in 1:2, j in xs
        trace = 100*trace + 10*i + j
        xs = (7,)
        ${write}
    end
    (trace, i)
end
(probe((1, 2)), (113227, 3))`);
}

add("outer_keeps_assignment", "closures_share_outer", "outer_captures",
  "Closures over an outer index see the last assignment while ordinary inner indices stay distinct.",
  `function probe()
    i = 0
    fs = Any[]
    for outer i in 1:1, j in 1:2
        push!(fs, () -> (i, j))
        i += 1
    end
    (fs[1](), fs[2](), i)
end
(probe(), ((3, 1), (3, 2), 3))`);

// Hold the tuple fixed. In one case its name is also the first target.
// In the control case a saved name keeps its original value throughout.
for (const [tag, rhs] of [["alias", "x"], ["saved", "saved"]] as const) {
  add("unpacking_value", "return_skips_else", "unpack_return_" + tag,
    "Returning an unpacking assignment skips else and delivers the original tuple.",
    `function probe(x)
    saved = x
    try
        return ((x, y) = ${rhs})
    catch
        return -1
    else
        return -2
    end
end
(probe((4, 9)), (4, 9))`);

  add("unpacking_value", "return_in_finally", "unpack_cleanup_" + tag,
    "Unpacking during cleanup replaces a pending error with the tuple on the right.",
    `function probe(x)
    saved = x
    try
        error("lost")
    finally
        return ((x, y) = ${rhs})
    end
end
(probe((4, 9)), (4, 9))`);

  add("unpacking_value", "store_order", "unpack_store_" + tag,
    "The array index sees the unpacked name and the stored value is the whole tuple.",
    `function probe(x)
    saved = x
    a = Any[0, 0]
    a[x isa Int ? 2 : 1] = ((x, y) = ${rhs})
    (a[1], a[2])
end
(probe((4, 9)), (0, (4, 9)))`);

  add("unpacking_value", "field_assignment_value", "unpack_field_" + tag,
    "A field converts its element while the assignment still yields the original tuple of values.",
    `mutable struct Cell
    n::Int
end
function probe(x)
    saved = x
    c = Cell(0)
    z = (x, c.n) = ${rhs}
    (z === (4, 9.0), x, c.n)
end
(probe((4, 9.0)), (true, 4, 9))`);

  add("unpacking_value", "default_unpacked_name", "unpack_scope_" + tag,
    "The default sees the outer name and the second unpacking yields the inner tuple.",
    `x = 7
function probe((x, y), z=x)
    saved = x
    v = (x, y) = ${rhs}
    (z, v, x, y)
end
(probe(((4, 9), 3)), (7, (4, 9), 4, 9))`);
}

// The second expression needs the tuple type to produce its answer.
// With length 2 both expressions give 2. With length -1 both should throw.
for (const [tag, expr] of [
  ["discard", "(NTuple{n,Int}; 2)"], ["count", "fieldcount(NTuple{n,Int})"],
] as const) {
  add("catch_negative_length", "return_skips_else", "length_return_" + tag,
    "A negative length reaches catch and a valid return skips else.",
    `function probe(n)
    try
        return ${expr}
    catch
        return -1
    else
        return -2
    end
end
((probe(-1), probe(2)), (-1, 2))`);

  add("catch_negative_length", "return_in_finally", "length_cleanup_" + tag,
    "Cleanup returns the previous value if constructing a tuple type failed during assignment.",
    `function probe(n)
    x = 0
    try
        x = ${expr}
    finally
        return x
    end
end
((probe(-1), probe(2)), (0, 2))`);

  add("catch_negative_length", "right_side_first", "length_partial_" + tag,
    "An invalid tuple length in the second value prevents the first store too.",
    `function probe(n)
    x = 0
    try
        x, y = 1, ${expr}
        (x, y)
    catch
        (x, -1)
    end
end
((probe(-1), probe(2)), ((0, -1), (1, 2)))`);

  add("catch_negative_length", "unselected_branch", "length_lazy_" + tag,
    "Only selecting the invalid tuple length may trigger the handler.",
    `function probe(n, use)
    try
        use ? ${expr} : 0
    catch
        -1
    end
end
((probe(-1, true), probe(-1, false), probe(2, true)), (-1, 0, 2))`);
}

// Built-in scalar conversions let us test the types of all three results
// without installing methods outside the module. isequal alone would treat
// true, 1 and 1.0 as equal.
for (const [tag, store] of [
  ["field", "x = c.n = true"], ["local", "c.n = x = true"],
  ["closure", "c.n = put(true)"],
] as const) {
  add("local_type_each_time", "field_assignment_value", "typed_chain_" + tag,
    "Chained stores keep the Boolean result while the local and field convert it independently.",
    `mutable struct Cell
    n::Int
end
function probe(T)
    c = Cell(0)
    x::T = 0
    ${tag === "closure" ? "put = v -> (x = v)" : ""}
    T = Float64
    y = ${store}
    (y === true, x === 1.0, c.n === 1)
end
(probe(Int), (true, true, true))`);
}

add("local_type_each_time", "right_side_first", "typed_unpack",
  "The value uses the old type and the second store converts with the newly assigned type.",
  `function probe(T)
    x::T = 0
    T, x = Float64, (T === Int ? 1 : 2)
    x === 1.0
end
(probe(Int), true)`);

add("function_in_skipped_loop", "empty_enumerate", "empty_loop",
  "An empty enumeration supplies a last pair but never runs a function definition.",
  `xs = enumerate(1:0)
for item in xs
    global skipped() = 1
end
((last(xs), isdefined(@__MODULE__, :skipped)), ((0, 0), false))`);

add("function_in_skipped_loop", "zip_leaves_next", "empty_zip",
  "An empty partner keeps the first item available and the loop function undefined.",
  `s = Iterators.Stateful(1:2)
for item in zip(s, 1:0)
    global skipped() = 1
end
((first(s), isdefined(@__MODULE__, :skipped)), (1, false))`);

// No order of evaluation can put one number between 2 and 1. A local
// comparison function changes the name after reading the first pair.
// Reading the name twice can therefore make both comparisons true.
for (const [tag, middle] of [["name", "x"], ["call", "identity(x)"]] as const) {
  add("chain_order", "closures_share_outer", "chain_write_" + tag,
    "Both comparisons use one middle value even when the first comparison changes the captured name.",
    `function probe()
    x = 3
    (<) = (a, b) -> (x = 0; isless(a, b))
    result = 2 < ${middle} < 1
    (result, x)
end
(probe(), (false, 0))`);

  add("chain_order", "return_in_finally", "chain_cleanup_" + tag,
    "Returning a comparison from cleanup leaves the chain with one middle value.",
    `function probe()
    x = 3
    (<) = (a, b) -> try
        error("lost")
    finally
        x = 0
        return isless(a, b)
    end
    result = 2 < ${middle} < 1
    (result, x)
end
(probe(), (false, 0))`);

  add("chain_order", "field_assignment_value", "chain_field_" + tag,
    "The field converts the replacement value but both comparisons still use the original middle value.",
    `mutable struct Cell
    n::Int
end
function probe()
    c = Cell(9)
    x = 3
    (<) = (a, b) -> (x = c.n = 0.0; isless(a, b))
    result = 2 < ${middle} < 1
    (result, x === 0.0, c.n === 0)
end
(probe(), (false, true, true))`);
}
