# 0010/0007: A `Ptr` is an object and a byte offset; a ccall's pointer operand is a buffer in the request

- **Status:** Decided by the maintainer on #2486 (2026-12-28, 15:20Z): option B of its survey
  (09:44Z) for what a `Ptr` is, and option C for how a ccall's pointer operands reach the
  binding. Scope decided the same day: the state/effect/binding rework ends at `Ptr` as a value. Built
  so far: the request's buffers and the reply's writes (`specs/Foreign.antt`'s `Buffer`, `Write` and the
  law `WritesNamed`; #3378's first layer); the write-back (#3378's second layer: `taken` patches the writes into
  the buffers and reads each back into its cell through a codec, a write outside the buffers refused, R4814 (R4812 lifted),
  and the frame rule, `lemmas/WriteBack.antt`: only named cells change); the codec (#3378's third layer:
  a cell's primitive bits fields written and read back by their declared types at their offsets in Julia's
  layout, the padding written 0 and not read (#3517), the round trip proved, `lemmas/Codec.antt`; any other
  cell refused, R4813); `Ptr` as a value (#3380's second
  layer); a `Ptr` into a cell (#3380's third layer: `jl_value_ptr` answered by eval, a ccall's pointer
  operands as buffers, `pointerref` and `pointerset` through the cell, `specs/PointerCells.antt`).
  Built by #3378 (the request-side buffer and its write-back), #2881 (allocation as a
  request, case 0004) and #3380 (`Ptr` as a value, with named refusals). `Ptr` over `Memory`
  (#2058, #2059) and Random's dSFMT entries (#3289) follow as feature work.
- **Amends:** decision 2's "State on the C side", whose raw pointers were "unbound until the
  pointer-model survey decides a model"; case 0004, whose buffers this names; case 0005, whose renaming
  this extends.

**What Julia does** (rc2's `base/pointer.jl` and `base/boot.jl`, the same as rc1's here). A `Ptr{T}` is
a 64-bit primitive. `+` and `-` with an integer are the intrinsics `add_ptr` and `sub_ptr`; retyping is
`bitcast(Ptr{S}, p)`; `UInt(p)` and `Int(p)` are `bitcast` to an integer; `==`, `<` and `p - q` compare
or subtract those integers; `unsafe_load` and `unsafe_store!` are `pointerref` and `pointerset`;
`C_NULL` is `bitcast(Ptr{Cvoid}, 0)`. A ccall's argument goes through `cconvert` and `unsafe_convert`,
so its `Ptr` is made in Julia before the call. Julia code then uses it as a number: Random asserts
`Csize_t(A) % 16 == 0` before dSFMT fills `A` (#2486's consumer comment, 08:49Z).

**The decision.**

- **A `Ptr{T}` is a store handle, a byte offset and `T`:** the shape of `MemoryRef`
  ([`docs/design/arrays.md`](../../docs/design/arrays.md) §3), counted in bytes. `add_ptr` and
  `sub_ptr` change the offset; retyping changes `T`. A load or store through it goes to the handle's cell
  at that offset, bounds-checked there, as one of eval's own steps (case 0001: buffer contents are in
  layer 2).
- **The null pointer is a value of its own,** with no handle and the integer 0: `C_NULL`, and
  `Ptr{T}(0)`. A load or store through it is refused.
- **An address is made only on an integer cast,** `bitcast` from a `Ptr` to an integer (`UInt(p)`,
  `Int(p)`, and so `Csize_t(p)`, `==`, `<` and `p - q`, which Base defines through them). The first
  cast of a handle asks the far side for its digits, a request like case 0004's `Alloc`: the answer is
  aligned as Julia's allocator aligns, to 16 bytes at least, and the store keeps it for good, in a map
  from handle to digits that world age doesn't version. The integer is the digits plus the offset.
  Asking twice gives the same answer, and leaving out one object's digits changes no other's (napes's
  research model, `address_twice` and `Shift.skip` on the `rfc02/trunk` branch). Allocation isn't a
  foreign entry, and nor is this: every binding answers it, the refusing binding too.
- **An integer becomes a `Ptr` through the digits map.** `Ptr{T}(u)` is the handle whose digits' range
  holds `u`, at the offset `u` minus its digits. An integer that maps to no handle is refused.
- **A ccall's pointer operand reaches the binding as a buffer the entry's contract names** (option C).
  Eval puts the bytes at the pointer's offset, over the length the contract names, in the request; the
  reply carries what the entry wrote, and eval applies it to the store after the answer. A reply changes
  no cell its request didn't name (case 0004's frame rule). The binding never sees a handle's digits,
  so its answers can't depend on them.
- **A pointer a reply gives** (a static C string, `dsfmt_get_idstring`) is a handle the binding made,
  as decision 2 requires. Its form is settled with the first entry that gives one.
- **Equivalence** (case 0005): the renaming of handles extends to digits, as a bijection that keeps
  alignment. What a program prints from digits is class Any (ADR 0008), as rc1's own addresses are,
  since rc1 doesn't fix them from run to run either.
- **Widths, for the maintainer's eye** (the survey's question 3, which the decision didn't answer
  separately; written as the survey leaned): an isbits memory's cell holds typed values, and a load,
  store or copy through a `Ptr` reads and writes at the element's own width. Another width (doubles
  read from `Vector{UInt128}` storage, as `MersenneTwister.jl:181` does) is refused by code, until a
  ranked program needs a byte view of isbits memory.
- **`pointer_from_objref`** (amended by the maintainer's answer to #3380's first question, 2026-12-28):
  allowed for a heap cell the foreign codec reads and writes, as a pointer at offset 0 into it, so that
  `unsafe_convert(Ptr{T}, ::RefValue{T})` works as in rc2. Eval answers its entry, `jl_value_ptr`,
  itself, as Julia's codegen does; any other object is refused, R4825.
- **Refused by code** (each a registered refusal, `tests/refusals/registry.tsv`, when #3380 builds it):
  a `Ptr` to an object that isn't isbits memory (R4825); an integer that maps to no handle; a load or
  store through the null pointer (R4827), out of bounds (R4828), or at another width (R4829); and, until
  `Ptr` over `Memory` lands, `pointer` of an array.

**Alternatives.** Option A, a `Ptr` as a heap address, makes the store byte-addressed with an interval
map, adds a global disjointness invariant to every load and store proof, and makes every value derived
from an address class Any in equivalence. It costs every heap proof, for exactness only on address
values, which rc1 doesn't fix either. Option C alone has no `Ptr` value, so `pointer(A)`, retyping,
`A.ptr + 8m`, the alignment assert and `unsafe_string(p)` would each be refused, and neither Random's
`MersenneTwister` nor DSFMT.jl's Julia side could run.
