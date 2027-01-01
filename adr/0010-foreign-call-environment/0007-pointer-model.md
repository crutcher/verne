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
  operands as buffers, `pointerref` and `pointerset` through the cell, `specs/PointerCells.antt`); the
  pointer asks (#3380 K2: `bitcast` between a `Ptr` and an integer as an exchange with the binding,
  `EvalIr.ptr_called` and `answered`, the binding's regions and their laws in `specs/Regions.antt` and
  `specs/AddressLaws.antt` (#4000), in the
  machine's runs with method bodies, and, since #3380 K2's tree side, its runs with none and both tree
  evaluators, through their binding; R4822 is left to the builtin run on its own, which no evaluator reaches).
  Built by #3378 (the request-side buffer and its write-back), #2881 (allocation as a
  request, case 0004) and #3380 (`Ptr` as a value, with named refusals). `Ptr` over `Memory`
  (#2058, #2059) and Random's dSFMT entries (#3289) follow as feature work.
- **Amended** by the maintainer's decision on #3380 (2026-12-30, 05:26Z; its second question, Q2): the
  integer casts are exchanges with the binding, and the store keeps no digits (the two bullets on
  addresses and integers below, as amended).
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
  `Ptr{T}(0)`. Casting 0 asks the binding nothing. A load or store through it is refused.
- **An address is made only on an integer cast,** `bitcast` from a `Ptr` to an integer (`UInt(p)`,
  `Int(p)`, and so `Csize_t(p)`, `==`, `<` and `p - q`, which Base defines through them). Each such
  cast asks the binding for the handle's digits (`address h`), a request like case 0004's `Alloc`; the
  integer is the digits plus the offset. The store keeps no digits (amended by Q2): the binding is asked
  every time, and its laws make the answers agree. Allocation isn't a foreign entry, and nor is this:
  every binding answers it. The refusing binding's answer is that it gives no addresses (below).
- **An integer becomes a `Ptr` by asking the binding** (Q2): `Ptr{T}(k)`, `k` not 0, asks which cell `k`
  names (`resolve k`), and the binding answers a handle and the offset into it, or that `k` names no cell.
  Eval takes a handle only if it is a cell of its heap (else R4834); an integer that names no cell is a
  pointer into no cell at offset `k`, which a load or store refuses (R4827).
- **The laws a binding keeps for these asks** (stated on its model, not as a formula; each binding picks its
  digits): digits are aligned to 16 bytes at least, as Julia's allocator aligns (`Aligned`,
  `specs/Foreign.antt`); and four laws between a state of a run and any later one (`specs/AddressLaws.antt`,
  #4000): a handle's digits stay the same (`SameNumber`); a handle's digits plus an offset within its region
  resolve to that handle and offset (`RoundTrip`); an integer resolves the same way for the rest of the
  run, to the cell and offset it named first, or to no cell if it named none (`ResolveStays`); and an integer that
  names a cell and an offset is that cell's digits plus the offset (`AddressBack`).
- **An address says when it was asked, not which cell it is** (#4000). The binding of a run keeps a list of
  regions of 2^32 bytes, in the order of the first questions: a cell gets the first free region when its
  address is first asked, and an integer made a pointer while no cell has its region keeps that region
  empty for the rest of the run. There is one list for a run: a file, all that it includes, and all its commands. The host
  carries it from one step to the next. That is the bindings' choice, not eval's.
- **A binding may give no addresses:** it answers every handle with the digits 0 and every integer with no
  cell, as the refusing binding does. The digits 0 name no range, so eval refuses the cast (R4834).
- **A ccall's pointer operand reaches the binding as a buffer the entry's contract names** (option C).
  Eval puts the bytes at the pointer's offset, over the length the contract names, in the request; the
  reply carries what the entry wrote, and eval applies it to the store after the answer. A reply changes
  no cell its request didn't name (case 0004's frame rule). The binding never sees a handle's digits,
  so its answers can't depend on them.
- **A pointer a reply gives** (a static C string, `dsfmt_get_idstring`) is a handle the binding made,
  as decision 2 requires. Its form is settled with the first entry that gives one.
- **Equivalence** (case 0005): the renaming of handles extends to digits, as a bijection that keeps
  alignment. What a program prints from digits is class Any (ADR 0008), as rc1's own addresses are,
  since rc1 doesn't fix them from run to run either. An offset of 2^32 or more
  runs into another handle's region; rc2 would read the memory there, so neither side fixes what a load gives.
  `===` is fixed in Julia, which compares the words. Verne compares cell and offset, so it says `false` for a
  pointer moved out of its region and the same integer made a pointer (#4017).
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
  a `Ptr` to an object that isn't isbits memory (R4825); a binding's answer to a pointer's ask that doesn't
  fit it, or names a handle that is no cell (R4834); a load or
  store through the null pointer (R4827), out of bounds (R4828), or at another width (R4829); and, until
  `Ptr` over `Memory` lands, `pointer` of an array.

**Alternatives.** Option A, a `Ptr` as a heap address, makes the store byte-addressed with an interval
map, adds a global disjointness invariant to every load and store proof, and makes every value derived
from an address class Any in equivalence. It costs every heap proof, for exactness only on address
values, which rc1 doesn't fix either. Option C alone has no `Ptr` value, so `pointer(A)`, retyping,
`A.ptr + 8m`, the alignment assert and `unsafe_string(p)` would each be refused, and neither Random's
`MersenneTwister` nor DSFMT.jl's Julia side could run.
