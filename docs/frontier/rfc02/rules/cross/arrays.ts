// Import these cases from Bun. Each Julia module returns an observation
// and a prediction. Small inputs let us count successful reads directly.
// Never allocate from the reported length of a possibly empty cycle.
export const cases: { a: string, b: string, id: string, law: string, body: string }[] = [];

function add(a: string, b: string, id: string, law: string, body: string) {
  cases.push({ a, b, id: "arr_" + id, law, body });
}

// If the filter and the body unpack the same element separately, a
// successful test of x == 1 can put 3 in the result. A plain vector can
// be read twice without advancing. A rejected element has no body.
for (const [name, row, next] of [
  ["vector", "[1, 2, 3, 4]", "1"],
  ["stateful", "Iterators.Stateful(1:4)", "3"],
  ["cycle", "Iterators.cycle(Iterators.Stateful(1:4), 2)", "3"],
] as const) {
  for (const [tag, guard, result] of [
    ["plain", "", "((1, 2),)"],
    ["accept", " if x == 1", "((1, 2),)"],
    ["reject", " if x == 0", "()"],
    ["true", " if true", "((1, 2),)"],
  ] as const) {
    add("comprehension_of_vectors", name === "cycle" ? "cycle_once" : "keep_iterable",
      `filter_${name}_${tag}`,
      "A comprehension unpacks each row once and keeps the values that passed the filter.",
      `row = ${row}
out = [[x, y] for (x, y) in (row,)${guard}]
tailvalue = iterate(row)
((Tuple(Tuple(v) for v in out), isnothing(tailvalue) ? 0 : first(tailvalue)), (${result}, ${next}))`);
  }
}

add("comprehension_of_vectors", "right_side_first", "filter_mutate",
  "Changing the source row after unpacking leaves the selected bindings intact.",
  `row = [1, 2]
out = [[x, y] for (x, y) in (row,) if (row[1] = 9; x == 1)]
((Tuple(only(out)), row[1]), ((1, 2), 9))`);

add("comprehension_of_vectors", "zip_leaves_next", "filter_zip",
  "The comprehension keeps the two pairs selected by its predicate.",
  `s = Iterators.Stateful(1:4)
row = zip(s, 11:14)
out = [[x[1], y[1]] for (x, y) in (row,) if x[1] == 1]
(Tuple(only(out)), (1, 2))`);

// Count pairs independently of the length and completion hints. The
// nullary product yields one empty tuple. Its ability to restart matters
// only when a slower factor can advance.
for (const [name, factor, count] of [
  ["range", "1:1", 1],
  ["unit", "Iterators.product()", 1],
  ["one_zip", "Iterators.take(zip(), 1)", 1],
  ["two_zips", "Iterators.take(zip(), 2)", 2],
] as const) {
  for (const [tag, args] of [["left", "s, p"], ["right", "p, s"]] as const) {
    add("zip_leaves_next", "empty_enumerate", `product_${name}_${tag}`,
      "A zip with a product stops when the enumerated outer factor runs out.",
      `s = Iterators.Stateful(1:5)
p = Iterators.product(${factor}, enumerate(8:8))
seen = Int[]
for _ in zip(${args})
    push!(seen, 1)
end
((length(seen), peek(s)), (${count}, ${count + 1}))`);
  }
}

add("zip_leaves_next", "keep_iterable", "product_single",
  "A one-factor product of a singleton yields one pair and leaves the next input alone.",
  `function probe(s)
    p = Iterators.product(Iterators.product())
    for _ in zip(s, p)
        p = ()
    end
    peek(s)
end
(probe(Iterators.Stateful(1:3)), 2)`);

// A second traversal would itself consume state. Use fresh inputs for
// each question. The two stateful sources of a zip here are independent.
for (const [tag, slug, input] of [
  ["take", "empty_enumerate", "Iterators.take(s, 4)"],
  ["enumerate", "empty_enumerate", "enumerate(s)"],
  ["skip", "sum_missing", "skipmissing(s)"],
  ["cycle", "cycle_once", "Iterators.cycle(s, 2)"],
  ["vectors", "comprehension_of_vectors", "([i] for i in s)"],
] as const) {
  for (const n of [0, 1]) {
    const other = tag === "take" ? `enumerate(1:${n})` : `1:${n}`;
    add("zip_leaves_next", slug, `wrapped_${tag}_${n}`,
      "Zipping a wrapped stream consumes one value per pair and leaves its next value available.",
      `s = Iterators.Stateful(1:5)
for _ in zip(${input}, ${other}) end
(peek(s), ${n + 1})`);
  }
}

for (const [tag, partner] of [
  ["direct", "t"],
  ["cycle", "Iterators.cycle(t)"],
  ["take_cycle", "Iterators.take(Iterators.cycle(t), 3)"],
  ["finite_cycle", "Iterators.cycle(t, 2)"],
] as const) {
  for (const [side, args] of [["left", "s, p"], ["right", "p, s"]] as const) {
    add("zip_leaves_next", "cycle_once", `paired_${tag}_${side}`,
      "Exhausting a one-pass partner after one pair leaves the second value available.",
      `s = Iterators.Stateful(1:4)
t = Iterators.Stateful(7:7)
p = ${partner}
for _ in zip(${args}) end
((peek(s), isempty(t)), (2, true))`);
  }
}

for (const [tag, slug, empty] of [
  ["mask", "mask_shape", "[1, 2][[false, false]]"],
  ["slice", "descending_slice", "(10:12)[1:-1:2]"],
  ["enumerate", "empty_enumerate", "enumerate(1:0)"],
  ["skip", "sum_missing", "skipmissing([missing])"],
] as const) {
  for (const [name, bounded] of [
    ["zip", "zip(c, 1:3)"], ["take", "Iterators.take(c, 3)"],
  ] as const) {
    add("cycle_once", slug, `empty_${tag}_${name}`,
      "Bounding a cycle of an empty input gives an empty iterator of length zero.",
      `c = Iterators.cycle(${empty})
z = ${bounded}
((isnothing(iterate(z)), length(z)), (true, 0))`);
  }
}

// A shared input deliberately forms consecutive pairs. The second pair
// is also the second column of the matrix of pairs. A fresh stream is
// consumed by each operation.
for (const [tag, op] of [
  ["nth", "Iterators.nth(z, 2)"],
  ["drop", "first(Iterators.drop(z, 1))"],
  ["unpack", "let\n    a, b = z\n    b\nend"],
] as const) {
  add("zip_leaves_next", "stack_columns", `chunks_${tag}`,
    "Reading the second shared-stream pair gives the second column of consecutive pairs.",
    `s = Iterators.Stateful(1:4)
z = zip(s, s)
expected = stack([(1, 2), (3, 4)])
got = ${op}
(got, Tuple(expected[:, 2]))`);
}

// The first digit is the column, the second the row. Columns remain
// separate even when a mask removes every row. Build predictions from
// those coordinates, in column-major order.
function tuple(items: (number | string)[]): string {
  return items.length ? "(" + items.join(", ") + ",)" : "()";
}

for (const [name, mask] of [
  ["none", [false, false, false]],
  ["middle", [false, true, false]],
  ["ends", [true, false, true]],
  ["full", [true, true, true]],
] as const) {
  const rows = [1, 2, 3].filter(i => mask[i - 1]);
  const n = rows.length;
  const selected = `[${mask.join(", ")}]`;
  const columns = [1, 2].flatMap(c => rows.map(r => 10 * c + r));
  const transposed = rows.flatMap(r => [10 + r, 20 + r]);
  for (const [tag, op, shape, values] of [
    ["columns", "stack(cols)", `(${n}, 2)`, tuple(columns)],
    ["rows", "stack(cols; dims=1)", `(2, ${n})`, tuple(transposed)],
  ] as const) {
    add("mask_shape", "stack_columns", `stack_${name}_${tag}`,
      "Stacking two masked vectors preserves the selected coordinates along the requested axis.",
      `mask = ${selected}
cols = [[11, 12, 13][mask], [21, 22, 23][mask]]
a = ${op}
((size(a), Tuple(a)), (${shape}, ${values}))`);
  }

  add("mask_shape", "descending_slice", `reverse_${name}`,
    "Reversing both axes of a masked matrix reverses its column-major traversal.",
    `a = [11 21; 12 22; 13 23][${selected}, :]
b = a[end:-1:begin, end:-1:begin]
((size(b), Tuple(b)), ((${n}, 2), ${tuple(columns.slice().reverse())}))`);

  const keep = columns.filter(x => x !== 12 && x !== 21);
  const linear = keep.map(x => columns.indexOf(x) + 1);
  const cartesian = keep.map(x => `(${rows.indexOf(x % 10) + 1}, ${Math.floor(x / 10)})`);
  const matrix = `a = Union{Int, Missing}[11 missing; missing 22; 13 23][${selected}, :]`;
  add("mask_shape", "skip_keeps_indices", `positions_${name}`,
    "After a row selection skipmissing preserves positions in the selected matrix.",
    `${matrix}
s = skipmissing(a)
ks = Tuple(Tuple(k) for k in keys(s))
((ks, Tuple(eachindex(s)), Tuple(s)), (${tuple(cartesian)}, ${tuple(linear)}, ${tuple(keep)}))`);

  const sum = keep.reduce((s, x) => s + x, 0);
  add("mask_shape", "sum_missing", `sum_${name}`,
    "Only missing entries in selected rows can make the sum missing.",
    `${matrix}
((sum(a), sum(skipmissing(a))), (${keep.length === columns.length ? sum : "missing"}, ${sum}))`);
}

// A two-dimensional mask consumes the first two axes. Keep a one-axis
// control, then make the last two axes unequal to expose which one end uses.
for (const [tag, index, result] of [
  ["row", "[true, false], 1", "(19,)"],
  ["matrix", "[true false false; false false true]", "(19, 24)"],
] as const) {
  for (const [which, last] of [["explicit", "4"], ["end", "end"]] as const) {
    add("mask_shape", "descending_slice", `plane_${tag}_${which}`,
      "Taking the final plane first in a descending slice preserves the masked coordinates.",
      `a = reshape(1:24, 2, 3, 4)
b = a[${index}, ${last}:-1:1]
(Tuple(b[:, 1]), ${result})`);
  }
}

// Use three distinct trace entries for the value, receiver and index.
// The matrix and the right-hand side have matching shapes in each case.
for (const [name, slug, indices, value] of [
  ["column", "mixed_arguments", "traceval(3, 2), 1", "7"],
  ["splat", "mixed_arguments", "traceval(3, (2, 1))...", "7"],
  ["head_splat", "mixed_arguments", "traceval(3, (2,))..., 1", "7"],
  ["tail_splat", "mixed_arguments", "2, traceval(3, (1,))...", "7"],
  ["mask", "mask_shape", "traceval(3, [false, true]), 1", "[7]"],
  ["mask_end", "mask_shape", "traceval(3, [false, true]), end", "[7]"],
  ["reverse", "descending_slice", "traceval(3, 2):-1:1, 1", "[7, 8]"],
  ["reverse_end", "descending_slice", "traceval(3, end):-1:begin, 1", "[7, 8]"],
  ["duplicate", "two_writes_one_index", "traceval(3, [2, 2]), 1", "[6, 7]"],
] as const) {
  add("store_order", slug, "store_" + name,
    "The value precedes the array and index, and the selected slot receives seven.",
    `events = Int[]
traceval(k, x) = (push!(events, k); x)
a = [1 3; 2 4]
traceval(2, a)[${indices}] = traceval(1, ${value})
((Tuple(events), a[2, ${name === "mask_end" ? 2 : 1}]), ((1, 2, 3), 7))`);
}

// Both the original and a depleted splat give valid coordinates. In
// particular, a[2, 2] addresses 40 and the linear index a[2] addresses 20.
// Compare calling iterate once on the stream with splatting the stream.
for (const [name, slug, indices, rhs] of [
  ["first", "cycle_once", "first(s)", "1"],
  ["stateful", "cycle_once", "s...", "1"],
  ["finite", "cycle_once", "Iterators.cycle(s, 2)...", "1"],
  ["frozen", "cycle_once", "Tuple(s)...", "1"],
  ["constant", "splat_constant_array", "ix...", "(ix[1] = 1; 1)"],
  ["tuple", "splat_constant_array", "Tuple(ix)...", "(ix[1] = 1; 1)"],
] as const) {
  for (const [mode, index, op] of [["scalar", "2", "+="], ["slice", "[2]", ".+="]] as const) {
    const setup = slug === "cycle_once" ? "s = Iterators.Stateful(2:2)" : "const ix = [2]";
    add("update_index_once", slug, `splat_${name}_${mode}`,
      "An update uses the same expanded index list for the read and the write.",
      `${setup}
a = [10 30; 20 40]
a[${indices}, ${index}] ${op} ${rhs}
(Tuple(a), (10, 20, 30, 41))`);
  }
}

// Reverse the endpoints through a source that shares storage with the
// destination. In the first row the source itself is the reversed view.
for (const [name, slug, data, source, left, right] of [
  ["reverse", "descending_slice", "[1, 2, 3]", "view(a, 3:-1:1)", 1, 3],
  ["skip", "skip_keeps_indices", "[1, missing, 2, 3]", "skipmissing(a)", 4, 1],
  ["cycle", "cycle_once", "[1, 2, 3]", "Iterators.cycle(Iterators.Stateful(a), 2)", 3, 1],
  ["mask", "mask_shape", "[1, 2, 3]", "view(a, [true, true, true])", 3, 1],
] as const) {
  for (const [tag, middle, observed] of [
    ["plain", "m", "m"], ["slurp", "m...", "only(m)"],
  ] as const) {
    add("swap_elements", slug, `swap_${name}_${tag}`,
      "Unpacking reads both ends before either store changes the source.",
      `a = ${data}
src = ${source}
a[${left}], ${middle}, a[${right}] = src
((a[1], ${observed}, a[end]), (3, 2, 1))`);
  }
}

// Observe the identity of the right-hand side as well as the bindings.
// Materialize the middle slurp before the stream can be touched again.
for (const [name, slug, source] of [
  ["slice", "descending_slice", "(1:3)[3:-1:1]"],
  ["mask", "mask_shape", "[3, 9, 2, 1][[true, false, true, true]]"],
  ["skip", "skip_keeps_indices", "skipmissing([3, missing, 2, 1])"],
  ["cycle", "cycle_once", "Iterators.cycle(Iterators.Stateful(3:-1:1), 2)"],
] as const) {
  for (const [tag, rhs] of [["name", "x"], ["call", "identity(x)"]] as const) {
    add("unpacking_value", slug, `unpack_${name}_${tag}`,
      "An assignment with a middle slurp returns the original iterable even when it rebinds its name.",
      `x = ${source}
saved = x
result = (x, mid..., z) = ${rhs}
((result === saved, x, Tuple(mid), z), (true, 3, (2,), 1))`);
  }
}

// Distinguish reads from the original vector from reads through the
// same view after an earlier write. The last write to each slot wins.
for (const [name, indices, direct, through] of [
  ["adjacent", "[1, 1, 2]", "(12, 23)", "(13, 23)"],
  ["apart", "[1, 2, 1]", "(13, 22)", "(14, 22)"],
  ["same", "[2, 2, 2]", "(10, 23)", "(10, 26)"],
] as const) {
  add("repeated_index_update", "two_writes_one_index", `repeat_${name}`,
    "Indexed updates read the original values while repeated positions in one view accumulate.",
    `idx = ${indices}
a = [10, 20]
b = copy(a)
a[idx] .+= [1, 2, 3]
v = view(b, idx)
v .+= [1, 2, 3]
((Tuple(a), Tuple(b)), (${direct}, ${through}))`);
}
