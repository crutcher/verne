# prelude_laws: proof ledger

What `prelude_laws` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `prelude_laws.base-is` | `BaseSource.base_process`, the process every program starts from, is the value `P` that the build prints (#4420): each file's parse, each group's run and the end with `Base.Sys` and the seal are computed by the checker, and `Joined` joins them | proved: `joined` | `lower.prelude-files`, `lower.base-source-sys` |
| `prelude_laws.base-ran` | Base's source, `Base.Sys`'s part and the seal included, runs to its end, so `P` isn't the new process that `base_process` falls back to (#4420) | proved: `base-ran` | `prelude_laws.base-is` |
| `prelude_laws.tree-is` | the tree that the laws after one more text speak of is what Base's files parse to (#4420) | proved: `tree-is` | `lower.prelude-files` |
| `prelude_laws.with-text` | Base's source with one more text of Base's as its last file ends as the run of that text's statements from what the prelude's own files leave (#4420) | proved: `with_text-runs` | `prelude_laws.tree-is` |
| `prelude_laws.base-methods` | in `base_process`, `isnothing` of an `Int64` returns `false` and `>` of two returns their comparison, for every word and at any larger depth and fuel, and no body of Base's names a global of Main's (#3905) | proved: `greater-base` | `prelude_laws.base-is`, `lower.from-source` |
| `prelude_laws.checked-add` | in `base_process`, `checked_add` of two `Int64`s whose sum fits returns it (#3905) | proved: `checked_add-base` | `prelude_laws.base-is`, `lower.from-source` |
| `prelude_laws.hash-after-prelude` | after the whole prelude and one line as one more file, a `*%` of an `Int64` and a `UInt64` that converts the first, the prelude's `hash(x::UInt64, h::UInt)` returns `base`'s `hash_uint64`, for every word (#3905) | proved: `hash-after-prelude` | `prelude_laws.with-text`, `lower.hash-from-source` |
| `prelude_laws.gcd-after-prelude` | after the whole prelude and the text of a generic `gcd`, named `euclid`, as one more file, it of two `UInt64`s returns `euclid a b`, the recursion that replaces `(a, b)` by `(b, a % b)` until `b` is zero, for every two words (#3905); that this is the greatest common divisor is not claimed | proved: `gcd-after-prelude` | `prelude_laws.with-text` |
| `prelude_laws.clamp-program` | a program's `myclamp(x, lo, hi)`, from its own text, returns for every three `Int64`s `lo` if `x < lo`, else `hi` if `x > hi`, else `x`, prints nothing, and leaves the heap and the globals alone (#4423) | proved: `clamp-program` | `prelude_laws.base-is`, `lower.from-source` |
| `prelude_laws.sort3-program` | a program's `sort3(a, b, c)`, from its own text, returns for every three `Int64`s the tuple `sorted a b c`, prints nothing, and leaves the heap and the globals alone; `sort3-is`: the three are in order, and are the arguments in one of their six orders (#4423) | proved: `sort3-program` | `prelude_laws.base-is`, `lower.from-source` |
| `prelude_laws.marks` | every function ends and never panics: the crate has none | proved: `marks` | |
