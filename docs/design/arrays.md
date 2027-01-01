# Arrays (M8, #27): Vector, Memory, the iteration and indexing protocols, comprehensions

**Status.** This is a needs survey (#1996). Verne has no array of any kind yet. The page surveys what Julia 1.14.0-rc1 does, sets that against what Verne has, and orders the work into layers filed as sub-issues of #27 (§8). Julia sources are from `~/git/julia` at `origin/verne/base-1.14.0-rc1`. The prefixes are:
- **A:** `base/array.jl`;
- **AA:** `base/abstractarray.jl`;
- **E:** `base/essentials.jl`;
- **B:** `base/boot.jl`;
- **M:** `base/genericmemory.jl`;
- **G:** `base/generator.jl`;
- **I:** `base/iterators.jl`;
- **S:** `base/arrayshow.jl`;
- **X:** `base/indices.jl`;
- **T:** `base/tuple.jl`;
- **C:** `src/builtins.c`.

Every quoted output comes from a probe on 1.14.0-rc1 run under `tools/shell/probe.sh --mem 1G`. Verne's answers are from `verne` built at origin/main 40a7b86f.

**Out of scope:** any code; arrays of more than one dimension beyond what `Vector` shares with them; broadcasting. §9 lists them as later work. `Dict`, `Set`, `Pair` and `NamedTuple` are the collections survey's (#1999, `docs/design/collections.md`); §6 says what the two share.

## 1. What Julia 1.14 does

### 1.1 What an array is

Three types, all declared in C and described in B:60-85:

| Type | Fields | Kind | What it is |
|---|---|---|---|
| `GenericMemory{kind, T, AS}` (`Memory{T}` is `GenericMemory{:not_atomic, T, Core.CPU}`) | `length::Int`, `ptr::Ptr{Nothing}`, then the elements | mutable, fixed length | The storage. `Memory{T} <: DenseVector{T}`. |
| `GenericMemoryRef{kind, T, AS}` (`MemoryRef{T}`) | `ptr_or_offset::Ptr{Nothing}`, `mem::Memory{T}` | immutable | One position in a memory. |
| `Array{T,N}` (`Vector{T}` is `Array{T,1}`) | `ref::MemoryRef{T}`, `size::NTuple{N,Int}` | mutable | A position in a memory, and a size. |

```
fieldnames(Array), fieldnames(Memory), fieldnames(MemoryRef)   (:ref, :size) (:length, :ptr) (:ptr_or_offset, :mem)
fieldtypes(Vector{Int})                                        (MemoryRef{Int64}, Tuple{Int64})
supertype(Vector{Int}), supertype(DenseVector{Int})            DenseVector{Int64}  AbstractVector{Int64}
ismutable([1]), ismutable(memory), ismutable(memoryref)        true true false
parentmodule(Array), parentmodule(Memory), parentmodule(push!) Core Core Base
```

A memory never changes length. An array grows by allocating a larger memory, copying, and replacing its own `ref` and `size` (§1.5). So the only objects whose shape changes are ordinary mutable structs with two fields.

**What is a builtin.** Ten functions of C, all in `Core` (C:2185-2468): `memorynew`, `memoryrefnew`, `memoryrefoffset`, `memoryrefget`, `memoryrefset!`, `memoryref_isassigned`, and the four atomic ones (`memoryrefswap!`, `memoryrefmodify!`, `memoryrefreplace!`, `memoryrefsetonce!`). All ten are `Core.Builtin`s on the reference. Everything else is a Julia method:

| Operation | Where | Body |
|---|---|---|
| `Memory{T}(undef, n)` | B:757 | `memorynew(self, n)` |
| `memoryref(mem[, i])` | B:763-765 | `memoryrefnew(mem[, Int(i), boundscheck])` |
| `Vector{T}(undef, n)` | B:774-830 | `new(memoryref(Memory{T}(undef, n)), (n,))` |
| `length(a::Vector)`, `size(a)` | E:1296, E:12 | `getfield(getfield(a, :size), 1)` |
| `checkbounds(Bool, a, i::Int)` | E:385 | `ult_int(bitcast(UInt, sub_int(i, 1)), bitcast(UInt, length(a)))` |
| `getindex(A::Array, i::Int)` | E:1073 | `checkbounds`, then `memoryrefget(memoryrefnew(getfield(A, :ref), i, false), :not_atomic, false)` |
| `setindex!(A::Array{T}, x, i::Int)` | A:1031 | `x isa T ? x : convert(T, x)::T`, `checkbounds`, then `memoryrefset!` |
| `iterate(A::AbstractArray, state)` | AA:1255 | the state is the next index, from `firstindex(A)`; `checkbounds(Bool, A, state) \|\| return nothing` |

`array.jl` calls C in two places only: `jl_stored_inline` (A:190, behind `allocatedinline`) and `jl_genericmemory_copyto` (A:211, behind `unsafe_copyto!`, a `memmove` that also keeps the collector's write barrier).

**The builtins' own errors:**

```
memoryrefnew(Memory{Int}(undef, 1), 2, true)        BoundsError: attempt to access 1-element Memory{Int64} at index [2]
memoryrefnew(memoryref(m, 2), 2, true)  (m of 2)    BoundsError: attempt to access 1-element MemoryRef{Any} at index [2]
memoryrefget(memoryref(Memory{Any}(undef, 1)), …)   UndefRefError: access to undefined reference
memoryrefget(memoryref(Memory{Int}(undef, 0)), …)   BoundsError: attempt to access 0-element Memory{Int64} at index [1]
memoryrefset!(memoryref(Memory{Int}(undef, 1)), 2.0, …)  TypeError: in memoryrefset!, expected Int64, got a value of type Float64
memorynew(Memory{Int}, -1)                          ArgumentError: invalid GenericMemory size: the number of elements is either negative or too large for system address width
memoryrefget(ref, :atomic, true)                    ConcurrencyViolationError("invalid atomic ordering")
setfield!(a, :size, (1,))                           setfield! fields of Array should not be changed
```

`memoryrefset!` checks the type and never converts. Conversion is `setindex!`'s.

### 1.2 Element storage, and unassigned elements

Whether an element sits inline in the memory or as a reference depends on its type (`Base.allocatedinline`). It decides what an unassigned element is:

| `T` | inline | `Base.elsize` | `isassigned` after `Vector{T}(undef, 1)` |
|---|---|---|---|
| `Int64`, `Float64` | yes | 8 | `true`: whatever bits were there |
| `Bool`, `Char`, `Int128` | yes | 1, 4, 16 | `true` |
| `Union{Nothing, Int64}` | yes | 8 (and a selector byte per element) | `true` |
| `Tuple{Int64, Int64}`, `UnitRange{Int64}` | yes | 16 | `true` |
| `Nothing` | yes | 0 | `true` |
| `Any`, `String`, `Symbol`, `Union{Int64, String}` | no | 8 | `false`: reading throws `UndefRefError` |

```
Vector{Any}(undef, 2)                 Any[#undef, #undef]
(v = Vector{Any}(undef, 2); v[1])     UndefRefError: access to undefined reference
(v = Vector{String}(undef, 1); v == v) and `for x in v end`   UndefRefError: access to undefined reference
copy(Vector{Any}(undef, 1))           Any[#undef]
Array{Int}(undef, 2)                  [0, 0]      (any bits: not specified)
(a = Any[1]; resize!(a, 3); a)        Any[1, #undef, #undef]
(v = Vector{Any}(undef, 2); v[2] = 1; pop!(v); resize!(v, 2); isassigned(v, 2))   false
```

The last line shows that removing an element unassigns it (`_deleteend!` calls `unsetindex!`, A:1291), so growing again doesn't bring it back.

### 1.3 Literals, and the element type they choose

Lowering turns the three literal forms into calls (`Meta.lower`):

```
[1, 2]      Base.vect(1, 2)
[]          Base.vect()
Int[1, 2]   Base.getindex(Main.Int, 1, 2)
[1 2; 3 4]  Base.hvcat(Core.tuple(2, 2), 1, 2, 3, 4)      (a Matrix: §9)
```

- **`vect`** (A:158-186): no arguments give `Vector{Any}()`; arguments of one type `T` give a `Vector{T}`; mixed ones give `T[X...]` with `T = promote_typeof(X...)`, which converts each element.
- **`getindex(::Type{T}, vals...)`** (A:445-471) makes a `Vector{T}(undef, length(vals))` and stores each value with `setindex!`, so each is converted to `T`.

What `promote_type` gives decides the type of a mixed literal:

```
[1, 2.0]              Vector{Float64}         [1.0, 2.0]
[1, 0x02], [1, true]  Vector{Int64}
[1, "a"], ['a', 1]    Vector{Any}
[1, nothing]          Vector{Union{Nothing, Int64}}
[1, nothing, 2.0]     Vector{Union{Nothing, Float64}}     Union{Nothing, Float64}[1.0, nothing, 2.0]
[(1, 2), (1.0, 2)]    Vector{Tuple{Real, Int64}}
[[1], [2.0]]          Vector{Vector{Float64}}             [[1.0], [2.0]]
[1:2, 3:4]            Vector{UnitRange{Int64}}
Int8[1, 300]          InexactError: trunc(Int8, 300)
Int[1, "a"]           MethodError (no convert)
```

So a mixed literal needs `promote_type` on types: the numeric tower's rules, the `Nothing` and `Missing` rules that give a union, `typejoin` inside tuples, promotion of the element types of nested arrays, and `Any` otherwise.

### 1.4 Indexing

Lowering:

```
a[i]         Base.getindex(a, i)
a[i] = v     Base.setindex!(a, v, i)        (the expression's value is v, not the call's)
a[end]       Base.getindex(a, Base.lastindex(a))
a[i] += 1    Base.getindex, then +, then Base.setindex!, with a and i read again
```

A scalar index reaches `getindex(A::Array, i::Int)` through `to_index` (X:243-266). An integer of another type is converted with `convert(Int, i)`; a `Bool` and anything that is not an integer are refused:

```
a = [10, 20, 30]
a[4], a[0]         BoundsError: attempt to access 3-element Vector{Int64} at index [4]    (and [0])
a[0x01], a[Int8(2)], a[big(1)]    10 20 10
a[2.0], a[1.5]     ArgumentError: invalid index: 2.0 of type Float64     (and 1.5)
a[true]            ArgumentError: invalid index: true of type Bool
a["x"]             ArgumentError: invalid index: "x" of type String
a[1, 2]            BoundsError: attempt to access 3-element Vector{Int64} at index [1, 2]
a[3:4]             BoundsError: attempt to access 3-element Vector{Int64} at index [3:4]
a[1, 1]            10            (trailing 1s are allowed)
a[2] = 2.0         stores 2          a[2] = 2.5   InexactError: Int64(2.5)
a[7] = 1           BoundsError: attempt to access 3-element Vector{Int64} at index [7]
a[1.0] = 3         ArgumentError: invalid index: 1.0 of type Float64
Int[][1], first(Int[])   BoundsError: attempt to access 0-element Vector{Int64} at index [1]
```

A tuple differs: `(1, 2)[1.0]` and `(1, 2)[true]` are both `1`, and `(1, 2)[1.5]` is `InexactError: Int64(1.5)`. A range follows the array's rules. So the index rule belongs to the receiver's kind, not to one shared function.

**`BoundsError` holds the array, not its text.** The message is written when the error is shown:

```
a = [1, 2]; e = try a[5] catch e; e end; push!(a, 3); showerror(stdout, e)
BoundsError: attempt to access 3-element Vector{Int64} at index [5]         (e.a === a, e.i == (5,))
```

**Other index forms:** `a[1:2]`, `a[:]`, `a[[2, 1]]` and `a[[true, false]]` each make a new `Vector`. Ranges and `:` are in this survey's layers; index vectors and masks are later work (§9).

### 1.5 Growth and the mutating functions

All are Julia methods over `_growend!` (A:1212), `_growbeg!` (A:1151), `_growat!`, `_deleteend!` (A:1291), `_deletebeg!` (A:1273) and `_deleteat!`, which read and replace the array's `ref` and `size` with `getfield` and `setfield!`.

- **`push!(a::Vector{T}, item)`** (A:1353) converts first, "so we don't grow the array if the assignment won't work", then grows by 1 and stores. `push!(a, 4.0)` on a `Vector{Int64}` stores `4`; `push!(a, 4.5)` throws `InexactError: Int64(4.5)` and leaves `a` as it was.
- **Capacity.** When the memory is full, the new one has `max(overallocation(memlen), len + 2*delta + 1)` elements (A:1102, A:1171), where `overallocation(n) = n + 3 * 2^(7b ÷ 8) + n ÷ 8` and `b` is the number of bits in `n`. Pushing 20 elements onto `Int[]` gives memories of length `3 3 3 9 9 9 9 9 9 34 …`. The capacity can be read: `length(a.ref.mem)`.
- **`pop!`** (A:1721) throws `ArgumentError: array must be non-empty` on an empty vector, as `popfirst!` does. It never shrinks the memory.
- **`popfirst!`** moves the `ref` forward: after `a = [1, 2, 3]; popfirst!(a); push!(a, 4)`, `Core.memoryrefoffset(a.ref)` is 2 and the memory has 9 elements.
- **`resize!`** grows with unassigned (or unspecified) elements or deletes from the end; a negative length is `ArgumentError: new length must be ≥ 0`. `sizehint!(a, 100)` on a 3-element vector gives a memory of 100.
- **`append!(a, items)`** takes a vector or a tuple and converts each item: `append!([1], (2, 3.0))` is `[1, 2, 3]`.
- **`insert!`**, **`deleteat!`**, **`pushfirst!`**, **`splice!`**, **`empty!`**: `insert!([1], 5, 2)` is `BoundsError: attempt to access 1-element Vector{Int64} at index [5]`.
- **Identity survives growth:** `b = a; resize!(a, 100); b === a` is `true`. `copy(a)` is a new array with a new memory (`a === copy(a)` is `false`).

### 1.6 Iteration

**The protocol** is one function: `iterate(x)` and `iterate(x, state)` return `nothing` or a tuple `(item, state)`.

```
iterate([10, 2, 30])        (10, 2)       iterate(a, 2)   (2, 3)      iterate(a, length(a) + 1)   nothing
iterate(1:3), iterate(1:3, 3)             ((1, 1), nothing)           (a range's state is the last item)
iterate((7, 8)), iterate((7, 8), 3)       ((7, 2), nothing)
iterate("hé"), iterate("hé", 2)           (('h', 2), ('é', 4))
iterate(5), iterate(5, nothing)           ((5, nothing), nothing)     (a number iterates once)
struct N end; for x in N() end            MethodError: no method matching iterate(::N)
```

**`for`** lowers to it (`for x in a; f(x); end`):

```
_1 = Base.iterate(a)
%4 = _1 === nothing;  %5 = Base.not_int(%4);  goto exit if not %5
_2 = Core.getfield(_1, 1);  %9 = Core.getfield(_1, 2)
f(_2)
_1 = Base.iterate(a, %9)
… the same test, then back
```

An array's `iterate` reads the length each time, so a loop sees changes to the array it walks:

```
m = [1, 2, 3]; for x in m; x == 1 && push!(m, 9); print(x, " "); end     1 2 3 9
m = [1, 2, 3]; for x in m; x == 1 && pop!(m);     print(x, " "); end     1 2
```

**Three more forms lower to the protocol:**

| Form | Lowering | Notes |
|---|---|---|
| `(x, y) = a` | `Base.indexed_iterate(a, 1)`, then `Base.indexed_iterate(a, 2, state)` | T:161-168: tuples use `getfield`; arrays and memories use `a[i]`; everything else calls `iterate` and throws `BoundsError(I, i)` on `nothing`. `(a, b) = [1]` is `BoundsError: attempt to access 1-element Vector{Int64} at index [2]`. `(a, b...) = x` ends with `Base.rest(x, state)`: `(1, [2, 3])`. |
| `f(a...)` | `Core._apply_iterate(Base.iterate, f, a)` | A C builtin (C:775). It reads tuples, vectors, memories and `SimpleVector`s directly, and calls `iterate` for anything else. `max([1, 2]...)` is `2`; `+(Int[]...)` is `MethodError: no method matching +()`. |
| `[a..., 3]`, `(a..., b...)` | the same builtin, around `Base.vect` and `Core.tuple` | |

**The traits** that `collect` and comprehensions read (G:95-102, I):

```
IteratorSize of 1:3, [1]    HasShape{1}()         of (1, 2), "a", and any type with no method   HasLength()
of (x for x in 1:2 if true) SizeUnknown()         of 3    HasShape{0}()
eltype of [1], 1:3, (1, 2.0), "a", a generator, a program's own iterator    Int64 Int64 Real Char Any Any
```

A program's iterator needs `length` to be collected: with only `iterate`, `collect(C(2))` is `MethodError: no method matching length(::C)`; with both, `collect(C(2))` is `Any[1, 2]`, `[x for x in C(2)]` is `[1, 2]`, and `(C(3)...,)` is `(1, 2, 3)`.

**How many methods.** In the reference image: `iterate` 288, `getindex` 206, `setindex!` 90, `length` 85, `show` 258, `==` 170, `convert` 138, `similar` 77, `copy` 85, `push!` 28, `collect` 8. Only a few of these receivers are builtins' business before the prelude (§4).

### 1.7 Comprehensions and generators

JuliaLowering produces two shapes.

**Typed, `T[f(x) for x in a]`: a loop in place, with no closure.**

```
%2 = Base.IteratorSize(a);  %3 = %2 isa Base.SizeUnknown
%5 = Base._array_for(Float64, a, %2)               (A:711-716: Vector{T}(undef, len), or an empty one)
_1 = Base.first(Base.LinearIndices(%5))
… for's loop over a, with in its body:
goto … if not %3;  Base.push!(%5, value)   or   Base.setindex!(%5, value, _1);  _1 = Base.add_int(_1, 1)
return %5
```

**Untyped: a closure type per body, a `Generator`, and `collect`.**

```
(g(x) for x in a)             Base.Generator(#1#2(), a)
[g(x) for x in a]             Base.collect(Base.Generator(#1#2(), a))
[g(x) for x in a if c(x)]     Base.collect(Base.Generator(#3#4(), Base.Filter(#5#6(), a)))
[x + y for x in a for y in b] Base.collect(Base.Flatten(Base.Generator(#9#10(), a)))    (the outer closure builds a Generator over b)
[(x, y) for x in 1:2, y in 1:2]   a 2×2 Matrix, through Iterators.product               (§9)
```

Each closure type is made by `Base.JuliaLowering.eval_closure_type` and `Core.define_method`; a body that reads an outer local captures it as a field. `Generator` is `struct Generator{I,F}; f::F; iter::I; end` (G:32), and its `iterate` calls `g.f` on each item (G:44).

**The element type of `collect(::Generator)`** (A:833-860, A:895-945):

- **Not empty:** the array starts as `Vector{typeof(v1)}`. When a later value isn't of the element type, `collect_to!` copies into a wider array, `promote_typejoin(T, typeof(v))`. So the values decide the type, and inference has no say:

  ```
  g(x) = x > 1 ? 1 : 2.0
  [g(x) for x in 1:3]              Vector{Real}     Real[2.0, 1, 1]
  [x for x in Any[1, 2.0]]         Vector{Real}
  [x for x in (1, "a")]            Vector{Any}
  promote_typejoin of (Int, Float64), (Int, Nothing), (Int, String), (Int, Int8)     Real  Union{Nothing, Int64}  Any  Signed
  ```

- **Empty:** the type is `@default_eltype(itr)` (A:821), which asks inference for the body's return type. Only here does inference show:

  ```
  [g(x) for x in Int[]]            Vector{Real}         (inferred Union{Float64, Int64}, joined)
  [x + 1 for x in Int[]]           Vector{Int64}
  [(x, "a") for x in 1:0]          Vector{Tuple{Int64, String}}
  [x for x in Any[]]               Vector{Any}          [x for x in ()]   Vector{Union{}}
  map(g, Int[])                    Vector{Real}
  ```

  RFC 06 (#922) makes that a specified partial function, `infer`, which refuses where it has no answer. #1600 records that the answer can depend on where inference runs.

- **`SizeUnknown`** (a filter): `grow_to!` (A:914) starts from an empty `Vector{et}`, and replaces it by `Vector{typeof(v1)}` at the first value. The same two cases.

`[x for x in 5]` is a 0-dimensional array (`fill(5)`), since a number is `HasShape{0}` (§9).

### 1.8 `collect`, `copy`, `==`, `isequal`, `hash`

```
collect(1:3)         [1, 2, 3]              (range.jl:1455: Array(r))
collect((1, 2.0))    Real[1, 2.0]           (a tuple's eltype is the join of its elements' types)
collect("ab")        ['a', 'b']
collect(zip(1:2, "ab"))   [(1, 'a'), (2, 'b')]
[1, 2] == [1.0, 2.0]   true      [1, 2] == [1, 2, 3]   false      [1, 2] == 1:2   true      [1, 2] == (1, 2)   false
isequal([NaN], [NaN]), [NaN] == [NaN]      (true, false)
hash([1, 2]) == hash([1.0, 2.0]), == hash(1:2), == hash((1, 2))     true true false
```

`==` (AA:3142) compares the axes, then the elements with `==`, and carries `missing`. `isequal` (AA:3099) uses `isequal`. `hash` of an array (`multidimensional.jl:2126`) is a function of the contents that agrees with a range's, so it is in the **Exact** class whenever its elements' hashes are.

### 1.9 Printing

**One line: `show(io, v)`** (S:509, `show_vector` S:542), which `print`, `println`, `string`, `repr` and interpolation all reach:

```
[1, 2]      Any[1, "a", 'c', :s, 2.0, nothing]      Int64[]      Any[]      Float64[]
Union{Nothing, Int64}[1, nothing]     [[1, 2], [3]]     Any[[1], Any[]]     [[1.0], [2.0]]     Vector{Int8}[[1]]
UInt8[0x01, 0x02]    Int8[1]    Any[1] (holding an Int8)    Float32[1.5]    Any[1.5f0]    Bool[1, 0]    Any[true]
[1.0, 2.5]    ['a', 'é']    ["a\n"]    [:a]    [(1, 2)]    Tuple{Int8, Int64}[(1, 2)]    UnitRange{Int64}[1:2, 3:4]
Real[1, 2.0]    Rational{Int64}[1//2]    DataType[Int64]    [sin]    Function[sin, cos]    [nothing]    P[P(1)]
Any[#undef, #undef]        v = Any[1]; push!(v, v)   Any[1, Any[#= circular reference @-1 =#]]
```

The rules (S:585-628):
- **The prefix.** `typeinfo_prefix` writes the element type before `[` unless `typeinfo_implicit` (S:585) says the elements show it themselves: `Int64`, `Float64`, `Char`, `String`, `Symbol`, any singleton type (`Nothing`, one function's type), and a concrete array, tuple, named tuple, pair or dictionary type of such. So `Bool`, `Int8`, `Float32`, `UnitRange{Int64}` and every abstract type or union get a prefix. An empty vector always has its prefix.
- **The elements** are shown with `:typeinfo => eltype(v)`, so an element whose type is the context's leaves its own marks off: `Int8[1]`, `Bool[1, 0]`, `Float32[1.5]`. Under `Any` each shows in full (`Any[1.5f0]`, `Any[true]`), with one exception worth a probe row: an `Int8` in a `Vector{Any}` shows as `1`.
- **Unassigned** elements show as `#undef`; an array met inside itself shows as the circular marker.
- Outside the REPL there is no `:limit`, so all 100 elements of `collect(1:100)` print.

**`summary`** is what `BoundsError` prints: `3-element Vector{Int64}`, `0-element Vector{Int64}`, `2-element Memory{Any}`, `3-element UnitRange{Int64}`.

**Many lines: `show(io, MIME"text/plain"(), v)`** (S:373), which `display` uses in a script too:

```
display([1.0, 22.5, -3])      3-element Vector{Float64}:        display(Int[])   Int64[]
                                1.0
                               22.5
                               -3.0
```

Each element is aligned on its decimal point or its right edge (`alignment`, `show.jl:3213`); in a `Vector{Any}`, numbers sit one column left of everything else, and a `Char` prints its long form. It needs `MIME` and `IO` values, which are M10's (#1997).

### 1.10 Ranges as arrays

`1:3` is a `UnitRange{Int64} <: AbstractUnitRange{Int64} <: OrdinalRange{Int64, Int64} <: AbstractRange{Int64} <: AbstractVector{Int64}`. An array's `eachindex` and `axes` return ranges of another type, `Base.OneTo{Int64} <: Base.AbstractOneTo{Int64}`:

```
eachindex([10, 20, 30])   Base.OneTo(3)       axes(a)   (Base.OneTo(3),)      firstindex(a), lastindex(a)   (1, 3)
(1:3)[2]   2      (1:3)[5]   BoundsError: attempt to access 3-element UnitRange{Int64} at index [5]
collect(3:-1:1)   [3, 2, 1]     (a StepRange)        length(1:0)   0
```

## 2. Fidelity classes

In `docs/design/fidelity.md`'s terms:

| Observable | Class | Why |
|---|---|---|
| Element types, lengths, contents, iteration order, what a loop sees when its array changes, every error's type and text, both printed forms | **Exact** | functions of the program alone |
| The element type of an empty comprehension, generator or `map` | **Exact**, through `infer` (RFC 06); refused where `infer` has no answer | §1.7 |
| Capacity (`length(a.ref.mem)`) and `memoryrefoffset(a.ref)` | **Exact** | functions of the operations so far (§1.5), in every 1.14 build |
| The bits of `Vector{T}(undef, n)` for an inline `T`, before a write | **Any** | not specified. Verne gives zeros. |
| `objectid(a)`, `pointer(a)`, the fields `ptr` and `ptr_or_offset` | **Any** (`# compare: addresses`) | addresses |
| `hash(a)` | the class of its elements' hashes | §1.8 |
| Frames inside Base in a backtrace (`getindex`, `throw_boundserror`) | `# compare: frames` | Verne's builtins aren't Base's methods |

## 3. What Verne has

**Values** (`crates/verne/base/src/values.rt:15-60`). `Tuple(Vec<Value>)`, `Range(first, last)` for a `UnitRange{Int64}`, `Str`, `Instance` for immutable structs and `Ref(decl, cell, name)` for mutable ones, over `Process.heap: Vec<Cell>` (`eval/src/process.rt:109-154`). A `Cell` is a declaration, a name and `fields: Vec<Value>`, all assigned. There is no array, no memory and no unassigned slot. The heap is never collected.

**Lowering** already follows 1.14 for the forms above: `a[i]` is `Base.getindex` (`linearize.rt:663`), `end` and `begin` are `lastindex` and `firstindex` (`:697`), `for` is `Base.iterate` (`:736-767`; the remaining differences in slots and in the end test are #1421), and destructuring is `Base.indexed_iterate` (`:798`). Refused, with "not supported by verne yet": `[1, 2]` and `[]`, `a[i] = v`, every comprehension and generator, and a splat call `f(t...)`.

**Builtins** (`eval/src/builtins.rt`), by receiver:

| Function | Tuple | `UnitRange{Int64}` | `String` | Number |
|---|---|---|---|---|
| `getindex` (with `BoundsError`), `iterate`, `for`, destructuring, `length`, `lastindex` | yes | yes | yes | yes |
| `first`, `last` | yes | yes | refused | yes |
| `isempty`, `in`, `eachindex`, `eltype`, `collect` | refused | refused | refused | refused |

`(1, 2)[1:2]` works. `isequal` of two tuples is refused.

**Wrong answers today** (#2057, layer 1 of §8):

```
x = Int[]; println(typeof(x)); println(x)     verne: DataType, Int64         Julia: Vector{Int64}, Int64[]
println(Any[])                                verne: Any                     Julia: Any[]
println(Int[1, 2])                            verne: BoundsError: attempt to access DataType at index [1, 2]      Julia: [1, 2]
struct N end; for x in N(); println(1); end   verne: prints 1                Julia: MethodError: no method matching iterate(::N)
struct N end; println(iterate(N()))           verne: (N(), nothing)          Julia: MethodError
```

`getindex` and `iterate` treat a type and a struct's instance as they treat a number.

**Types.** `types` seeds `AbstractArray` as a type name and one instance, `AbstractArray{Int64, 1}`, `UnitRange{Int64}`'s supertype (`builtins.rt:123`, `:225`). `println(Vector)`, `Array{Int, 1}` and `isa(1:3, AbstractVector)` are refused. `templates::instantiate` returns `Unmade` for a concrete builtin parametric name (`templates.rt:99`); the collections survey's C2 (#2041) lifts that for its own names. `types::layout::layout_of` gives sizes and inline unions, with one known gap (#1378).

**Generic functions.** Every Base function is a host builtin run by name, without dispatch (`docs/design/dispatch.md`, "The builtins become functions"). A program can't add a method to one: `Base.iterate(c::C, s = 1) = …`, `Base.getindex(d::D, i) = …` and `Base.length(c::C) = …` are refused. A new `length(c::C) = …` in Main is accepted, as Julia accepts it, and is a different function that `for` never calls. So the protocols are closed today: only the builtin receivers iterate and index.

**Closures.** Anonymous and local functions are #1578; ones that capture are #1658. Both are open.

**Conformance.** `tests/conformance/unsupported/array.jl` (`x = [1, 2, 3]; println(x[2])`) is the one program in the area.

## 4. Built in, or loaded from Julia's source

Julia's own `array.jl`, `abstractarray.jl` and `iterators.jl` load only with the prelude (M11, #30). Until then Verne builds in what it needs. Two rules keep the later switch from changing any output.

**Rule 1: the ten `Core` builtins are Verne's builtins for good.** They are C in Julia, so they stay host code in Verne after the prelude loads. Everything above them is built as a transcription of the Julia method it stands for, over the same heap operations: an array really is a mutable cell holding a `MemoryRef` and a size, and `push!` really is `_growend!`. Then `getfield(a, :ref)` needs no special case, capacity matches (§2), and loading `array.jl` later replaces each transcription with the text it transcribed.

**Rule 2: a host builtin never calls code a program can change.** A host builtin may stand for a Julia method only while everything that method calls is itself closed. `setindex!` calls `convert`; `==` on vectors calls `==` on elements; `iterate(::Generator)` calls the generator's closure. So:

- A method whose callees are all builtin for its builtin receivers is transcribed in host code (the layers up to 7 in §8).
- A method that must call a program's function is given as Julia source, lowered when the process starts and entered in Base's method table: SPEC.md's "own smaller prelude" (`docs/SPEC.md:33`), started small. `Generator`, `Filter`, `Flatten`, `collect_to!`, `grow_to!`, the general `indexed_iterate` and the general `in` are of this kind.
- The layer that lets programs extend a function (`convert`, `==`, `show`, `iterate`) first moves that function's host callers to source form, or proves they can't reach a program's method.

This avoids evaluators that re-enter themselves from a builtin, which the machine root (`docs/design/machine.md`) would have to model as a new kind of frame for every such builtin.

| Piece | In Julia | In Verne until M11 | What must match |
|---|---|---|---|
| `memorynew` … `memoryref_isassigned` | C builtins | host builtins, kept | the error types and texts of §1.1; `TypeError` on a store of the wrong type |
| Atomic memory builtins | C builtins | refused (no tasks) | — |
| `Array`'s constructors, `length`, `size`, `getindex`, `setindex!`, `iterate` | Julia, E and B | host transcriptions | §1.4's index rules; `BoundsError` holding the array |
| `push!`, `pop!`, `resize!`, `append!`, … | Julia, A | host transcriptions of `_growend!` and its kin | capacity, offset, unassigning on delete, convert before grow |
| `vect`, `getindex(::Type{T}, …)`, `promote_type` | Julia, A and `promotion.jl` | host: `promote_type` on type handles | §1.3's table |
| `show`, `summary` | Julia, S | host, in the shared collection printer (§6) | §1.9 |
| `collect`, `Generator`, `Filter`, `Flatten`, `enumerate`, `zip` | Julia, A, G and I | Julia source in the small prelude | the widening order of `collect_to!` |
| `_apply_iterate` | a C builtin that calls `iterate` | the evaluator's own call form; a non-tuple argument is first collected by the small prelude | — |
| `jl_stored_inline`, `jl_genericmemory_copyto` | C, by `ccall` | two named runtime functions over `types::layout` and the heap | the horizon rule: no foreign call without a Rattle version |

**A check the rule gives for free.** Once a function has both a host transcription and its Julia source, the two can be run against each other inside Verne, on the conformance corpus and on generated programs, before the source replaces the host version.

## 5. The heap: what is fixed, and what arrays add

**Fixed already**, by RFC 03 (#945) as built on main (#740's layers) and by `docs/design/machine.md`:
- The heap is `Process.heap`; cells are only ever appended in the spec; `===` on mutables compares cells; a `Ref` carries its type, so `typeof` needs no heap read.
- A ref whose cell is missing is `thrown unsupported` in the spec, so no contract needs a validity precondition while the code keeps every cell.
- Printing reads cells with fuel, and marks a cell met inside itself.
- The collector's roots are a function of the machine's `State` (machine.md, "M8, the collector"). RFC 03 leaves open where `Memory` goes: "M8's `Memory` changes the heap's element type" (its §"The heap").

**What arrays add:**

1. **A second kind of object.** A cell is an instance or a memory: `memory ety (List (Option Value))`, with the element type's handle. The six functions of `reflect.rt` that read cells split on the kind. This is the one change to the heap's type; `Array` itself is an instance cell with two fields.
2. **Unassigned slots.** `Option Value`, read as `UndefRefError`. Struct fields are always assigned today; an inner constructor that calls `new` with fewer fields will need the same slot.
3. **A reference into an object.** `MemoryRef` is an immutable value: a memory's cell and an offset. `getfield(ref, :ptr_or_offset)` is an address (class Any) and is refused; `memoryrefoffset` is exact.
4. **Sharing.** Two arrays can hold refs into one memory, and `Dict`'s three memories (collections C12, #2052) are the same objects. Nothing in this survey's layers creates sharing between arrays, but the model allows it from the start.
5. **Garbage, for the first time in quantity.** Each growth abandons a memory, and `[i, i + 1]` in a loop abandons an array and a memory per turn. #27's collector lines (the store's model, the roots, mark and sweep) are separate work and are not filed here; the edges a collector follows gain one case, a memory's assigned elements.
6. **A size limit.** `Vector{Int}(undef, 10^12)` must not ask the host for the memory. `semantics` gains a bound on one allocation, past which Verne refuses, as SPEC.md allows for `OutOfMemoryError`.

**One open choice shared by three designs:** how a host-backed object sits in a cell. A memory here, `Dict`'s host table (collections §8), and a string's bytes (RFC 09) each need a cell that isn't a list of fields. The first to land defines the cell kinds as one `data` with a case each, so the others add a case and no second mechanism.

**Element storage in the code.** `Vec<Option<Value>>` for every element type at first: the spec's model is a list of optional values whatever the layout. Unboxed storage for inline types is a later change of representation under the same spec (layer 16), and only `sizeof`, `Base.elsize` and `allocatedinline` observe the layout.

## 6. Shared internals

Each is used by more than one layer here, and several by the collections survey.

| Mechanic | Home | Users |
|---|---|---|
| **The bounds check**: `1 ≤ i ≤ n` as one unsigned comparison, and `BoundsError(a, i)` holding the value | eval, one function | vectors, memories, `memoryrefnew`, `insert!` and `deleteat!`; tuples, ranges and strings already have three copies, which move onto it |
| **The scalar index rule** (`to_index`): `Int` as is, other integers converted, `Bool` and non-integers refused with `ArgumentError` | eval | vectors, memories, ranges. Tuples keep their own rule (§1.4). |
| **Index iteration**: the state is the next index; stop when the bounds check fails | eval | vectors, memories, tuples (`iterate` and `indexed_iterate`), and `Dict`'s slot walk in spirit |
| **Conversion on store**: `x isa T ? x : convert(T, x)::T`, before any change to the container | eval, next to struct construction's field conversion, which is the same rule | `setindex!`, `push!`, `pushfirst!`, `insert!`, `append!`, `fill!`, `T[…]`; `Dict`'s `setindex!` (collections C8, #2047); typed globals and locals |
| **`promote_type`, `promote_typejoin` and `typejoin` on type handles** | `types` | mixed literals; `collect` of a tuple; widening in `collect_to!`; `Dict(1 => 2, "a" => 3.0)` (collections §6) |
| **The collection printer**: `typeinfo_prefix`, the `:typeinfo` context, `#undef`, the circular marker, `summary` | eval's printing: collections §5.5 names it, and the first of layer 6 and #2047 to start builds it | `Vector`, `Memory`, `Dict`, `Set`, `Pair`; `BoundsError`'s text |
| **Builtin parametric names** in `types` | `types/src/{builtins,templates}.rt`, after #2041's pattern | `Array`, `Memory`, the range types; `Dict` and its kin |
| **Memory** | the heap | `Array`; `Dict`'s and `IdDict`'s fields (#2052); later `String`'s bytes if RFC 09 chooses so |
| **Methods on Base's functions, and the small prelude** (§4) | eval, dispatch, lower | the two protocols here; `show` and `print` (#1997's design question); `==`, `isequal` and `hash` for `Dict` keys |

## 7. Element types, and what each step waits for in M9

| Step | Needs from M9 (#28) | Does not need |
|---|---|---|
| `Array`, `Memory` and the range types as names; `Vector{Any}` and `Vector{Int64}` as closed instances that print as Julia prints them | builtin concrete parametric names (the mechanism of #2041, itself blocked by #1702); alias printing (#1225) | `where`, `TypeVar`, `new{T}` |
| `Vector{Any}` values (layer 4) | the above | anything else: the element type is fixed |
| `Vector{T}` for a concrete or union `T` given at run time: `T[…]`, `Vector{T}(undef, n)`, `[1, 2.0]` (layer 5) | `apply_type` on a builtin parametric name at run time (#1236's open `apply_type`), and `typeof`/`isa` of parametric values (#1238) | `where` methods |
| A program's method on `f(v::Vector{Int})` | subtyping of closed instances, which exists | — |
| A program's method on `f(v::Vector{T}) where T` | #1234 (`where` signatures and static parameters); #1486 for `f(::Vector)` | — |
| The small prelude's own methods (`setindex!(A::Array{T}, x, i::Int) where T`, `Generator{I,F}`) | #1234; parametric structs and their dispatch (#1237, #1706) | — |
| Unboxed storage, `sizeof`, `elsize` (layer 16) | `layout_of` for unions with ranges (#1378) | — |

`Vector{T}` leaves #1239's line (collections §1 sends it here): it is layer 5. RFC 06's request, `Vector{T}` for M4's types before the comprehension item, is the order of §8.

## 8. The layers

Each layer is one stack. All are sub-issues of #27, in Backlog, with blocked-by links.

1. **eval: `T[…]`, and `iterate` of a struct or a type, answer wrongly (#2057).**
   - §3's five wrong answers become refusals (`T[…]`) and Julia's `MethodError` (`iterate`, `for` and destructuring of a value with no method).
   - Crate: `eval`. Checks: conformance programs for each; the builtin table's `iterate` and `getindex` rows.
   - *Blocked by* none.
2. **types: the array and range names (#2058).**
   - `AbstractArray{T,N}`, `DenseArray`, `Array`, `GenericMemory`, `GenericMemoryRef`, and the aliases `Vector`, `AbstractVector`, `DenseVector`, `Memory`, `MemoryRef`; `AbstractRange`, `OrdinalRange`, `AbstractUnitRange`, `UnitRange{T}`, `Base.AbstractOneTo`, `Base.OneTo`, `StepRange`. Supertype chains, field names and types, each name's module for the type hash.
   - Crate: `types`. Checks: the types difftest; typehash oracle rows; `show` of each alias.
   - *Blocked by* #1702; after #2041 (the same files).
3. **eval: `Memory{T}` in the heap, and Core's memory builtins (#2059).**
   - §5's items 1 to 3 and 6; the six builtins of §1.1 with their errors; `Memory{T}(undef, n)`, `length`, `getindex`, `setindex!`, `isassigned` and `iterate` of a memory.
   - Crates: `eval`, `base`, `semantics`. Checks: a probe table of §1.1's errors; conformance programs over `Memory{Any}`.
   - *Blocked by* layer 2. Agrees the cell kinds with #2047 and RFC 09 (§5).
4. **eval: `Vector{Any}` (#2060).**
   - `Vector{Any}()`, `Vector{Any}(undef, n)`, `Any[…]`, `[]`; `length`, `size`; scalar `getindex` and `setindex!` with §1.4's rules, `a[end]`, `a[i] = v` and `a[i] += 1` in lowering; `push!` and `pop!` over `_growend!` and `_deleteend!`; `iterate`, `for`, destructuring; `isassigned`; `===`; `getfield(a, :ref)` and `:size`.
   - §6's bounds check, index rule and index iteration, with tuples, ranges and strings moved onto the first.
   - Crates: `lower`, `eval`. Checks: probe tables for §1.4 and §1.6's mutation-in-a-loop rows; `unsupported/array.jl` moves to `run/`.
   - *Blocked by* layer 3.
5. **eval: `Vector{T}`, mixed literals, and conversion on store (#2061).**
   - `Vector{T}(undef, n)`, `Vector{T}()`, `T[…]`, `[a, b, …]` through `promote_type`; §6's conversion on store; `eltype`.
   - Crates: `types` (`promote_type`, `promote_typejoin`), `eval`. Checks: §1.3's table as a difftest of `typeof([x, y])` over generated values.
   - *Blocked by* layer 4, #1236, #1238.
6. **show: vectors and memories on one line (#2062).**
   - §1.9's one-line rules through the shared collection printer (§6); `summary`; `print`, `string`, `repr`, interpolation.
   - Crate: `eval` (printing). Checks: §1.9's rows as conformance programs; a difftest of `repr` over generated nested vectors.
   - *Blocked by* layer 4. Shares the printer with #2047. Rows for `Vector{T}` wait for layer 5.
7. **eval: the rest of `Vector`'s surface (#2063).**
   - `append!`, `resize!`, `sizehint!`, `pushfirst!`, `popfirst!`, `insert!`, `deleteat!` (one index or a range), `empty!`, `copy`, `fill!`; `first`, `last`, `isempty`, `in`, `==`, `isequal`; `eachindex`, `keys`, `axes`, `firstindex`, `lastindex`; `a[r]` and `a[:]`.
   - Crate: `eval`. Checks: layer 15's operation difftest, which compares contents, capacity and offset.
   - *Blocked by* layer 5.
8. **eval, dispatch, lower: a program adds methods to Base's protocol functions (#2064).**
   - `Base.iterate(c::C, s = 1) = …` and `function Base.getindex(…)`: for `iterate`, `getindex`, `setindex!`, `length`, `firstindex`, `lastindex`, `eltype`, `isempty`. The builtin's operation becomes the function's fallback method, so `for`, destructuring and `a[i]` on a program's type dispatch.
   - Rule 2 of §4 holds for each function it opens.
   - As built (#2064's PRs): a method is allowed only with the program's own type first (`owned_arg`: under its own abstract types up to `Any`), where Base 1.14 has none of these functions' methods (but `firstindex(a, d)` and `lastindex(a, d)` on `Any`, less specific). A call of the builtin whose first argument is the program's instance dispatches first, the builtin answering where no method applies; a builtin's `MethodError` for an opened function that the program has a method for (`first`, `last`, destructuring) is refused, not reported, until layer 9 gives those their Julia methods.
   - `setindex!` opened with #2090, once lowering made `a[i] = v` its call: a builtin whose every answer is Julia's `MethodError` (eval has no mutable builtin container), refused for a range, a number and a type, where rc1 says more. Of its 90 methods in 1.14, none takes a fresh struct first.
   - Crates: `lower`, `eval`, `dispatch`. Checks: conformance programs for a program's own iterator and its own indexable type, from §1.6's probes.
   - *Blocked by* none: the builtins' table (#1766) is on main and its hold released. #1766's remaining renaming touches the same `call_inner` chain, so the two don't run at once. Destructuring a program's iterator is layer 9's (the general `indexed_iterate`). `import Base: f` is #1998's.
9. **eval: the small prelude, Base methods given as Julia source (#2065).**
   - §4's rule 2: a file of Julia source in the binary, lowered at process start into Base's method table; the first methods are the general `indexed_iterate`, `in` and `first`.
   - A switch per function between its host transcription and its source, and the difftest between the two.
   - Crates: `eval`, `cli`. Checks: the conformance corpus passes with each switch either way; start-up time measured (#1175).
   - *Blocked by* layer 8, #1234.
10. **lower, eval: splat calls and the rest of a destructuring (#2066).**
    - `f(t...)`, `[t..., x]`, `(t..., u...)` as `Core._apply_iterate`; `(a, b...) = x` as `Base.rest`. Tuples, ranges and strings first; vectors with layer 4; a program's iterator with layer 9.
    - Crates: `lower`, `eval`. Checks: IR parity for the three forms; §1.6's rows.
    - *Blocked by* none for its first part.
11. **eval: ranges as arrays (#2067).**
    - `UnitRange{Int64}`'s real supertypes; `Base.OneTo`; `StepRange` (`a:s:b`); `eachindex` and `axes` returning `OneTo`; `r == v`; `r[r2]`; printing `Base.OneTo(3)` and `1:2:5`.
    - Crates: `base` (`Value`), `eval`. Checks: a difftest of `length`, `first`, `last`, `getindex` and `collect` over generated ranges, with overflow at the ends.
    - *Blocked by* layer 2.
12. **eval: the iterator traits and `collect` (#2068).**
    - `Base.IteratorSize`, `Base.IteratorEltype`, `eltype`; `collect` of a range, tuple, string and vector; `collect(T, itr)`; `Vector(r)`; `Base._array_for` and `LinearIndices` of a vector, which layer 13 calls.
    - Crate: `eval`. Checks: §1.8's rows; a difftest of `typeof(collect(t))` over generated tuples.
    - *Blocked by* layers 5 and 11.
13. **lower, eval: typed comprehensions (#2070).**
    - `T[f(x) for x in a]`, with `if` and with two `for`s, as §1.7's in-place loop. It needs no closure and no inference, so it is the first comprehension to run.
    - Crates: `lower`, `eval`. Checks: IR parity; conformance programs.
    - *Blocked by* layer 12.
14. **lower, eval: generators and untyped comprehensions (#2071).**
    - `Generator`, `Iterators.Filter`, `Flatten`, `enumerate` and `zip` as source in the small prelude, with `collect(::Generator)`, `collect_to!` and `grow_to!`; lowering as §1.7 shows.
    - A result that is not empty takes its type from its values. An empty one asks `infer` (RFC 06 stage 0) and is refused where that has no answer (#1600).
    - Crates: `lower`, `eval`. Checks: §1.7's rows; `[typeof(x) for x in Int[]]` at the top level and in a function.
    - *Blocked by* layers 9 and 12, #1578, #1658, #1237, #1706.
15. **testing: an operation difftest for vectors, and the conformance corpus (#2072).**
    - A generator of operation sequences on one vector (the functions of layers 4 and 7, with values of mixed types), run by Verne and by the reference Julia, comparing `repr`, `length(a.ref.mem)` and `memoryrefoffset(a.ref)` after each step, and the error on a refused step.
    - Conformance programs per fidelity class of §2.
    - Crates: `tests/conformance`, `tools`. *Blocked by* layers 6 and 7.
16. **types, eval: inline layout and unboxed storage (#2073).**
    - `sizeof(a)`, `Base.elsize`, `Base.allocatedinline`, `isbitsunion`; elements of inline types stored unboxed under the same spec (§5).
    - Crates: `types`, `eval`. *Blocked by* layer 5, #1378.
17. **eval: the multi-line `show` and `display` (#2074).**
    - §1.9's `text/plain` form with its alignment rules.
    - *Blocked by* layer 6 and M10's `IO` and `MIME` values (#1997).

**Startable now:** layers 1 and 10's first part; layer 8. **The critical path** is #1702 → 2 → 3 → 4 → 5 → 7, with printing (6) beside it from layer 4. The first comprehension that runs is the typed one (13), four layers after `Vector{T}`. Untyped comprehensions wait for closures, parametric structs and the small prelude.

## 9. Later work

Listed so that the layers above leave room for them. None has an issue yet.

- **More dimensions:** `Matrix` and `Array{T,N}`; `[1 2; 3 4]`, `[1; 2]`, `hvcat`, `vcat`, `hcat`; `reshape`; `CartesianIndex` and `IndexStyle`; `[f(x, y) for x in a, y in b]` through `Iterators.product`; 0-dimensional arrays (`fill(5)`, `[x for x in 5]`). `Vector` shares all of §5 and §6 with them: only `size` and the index arithmetic differ.
- **Index vectors and masks:** `a[[2, 1]]`, `a[[true, false]]`, `setindex!` with a range or array on the left, `deleteat!` with a mask, `splice!`.
- **Views:** `SubArray`, `view`, `@view`.
- **Broadcasting:** `a .+ 1`, `f.(a)`, `.=` (#918 and #1009 are Julia's own bugs there).
- **Higher-order functions:** `map`, `filter`, `reduce`, `sum`, `any`, `all`, `count`, `findfirst`, `sort`. They are Julia source over the protocols, so they belong to the prelude, small or whole.
- **`hash` of an array:** `multidimensional.jl:2126`, with collections C1 (#2040) and #1684.
- **`BitArray`**, `Base.wrap`, `unsafe_wrap`, the atomic memory builtins.
- **The collector:** #27's first three lines.

## 10. Risks and open questions

- **Rule 2 of §4 is a design decision, not yet the maintainer's.** It puts a small Julia-source prelude before M11. The alternative is host builtins that call back into the evaluator. The question is posted on #1996 with the `decision` label. Layers 1 to 7 and 10 to 13 don't depend on the answer.
- **Three owners of one printer.** Layer 6, #2047 and #1997's `show` design all touch container printing. §6 names one home; #1997's survey should adopt it or move it, once.
- **`Value` reads copy** (#1725). A `Vector{Any}` of large tuples copies on each `a[i]`. Layer 4 is correct with that and slow; it raises #1725's rank.
- **Garbage before the collector.** With layers 4 to 7 and no collector, a loop that builds vectors grows the heap without bound. #1737 (out of memory ends in a core dump) is then easy to reach. The allocation limit of §5 bounds one request, not the total.
- **Capacity as Exact.** Matching `overallocation` costs nothing while growth is a transcription. An implementation that grows otherwise would move capacity to Any; none is planned.
- **Zeros for unspecified bits.** A program that prints `Vector{Int}(undef, 3)` can't be compared with Julia. The harness needs no new class: such programs are simply not in the corpus.
- **`infer`'s home** is unsettled (#1891). Layer 14 needs only its interface: a partial function from a call to a type.
- **Start-up cost of the small prelude.** Settled: the build runs the prelude, and a start reads the process that it leaves from bytes ([`stored`](../../crates/verne/stored/README.md), #2065).
- **Upstream.** No wrong answer of Julia's was met by this survey's probes.
