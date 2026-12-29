# 0010/0001: Four semantic layers, and which side of the effect boundary each is on

- **Status:** Decided by the maintainer on #2479 (2026-12-26), after a design discussion with the
  coordinator. Recorded here. Layer 2 is in the code since #2872: eval's `Store` (`specs/Process.antt`,
  read and replaced through `specs/Store.antt`), which `Process` holds beside the trace and the current
  module. Its version is world age (#2873), bindings carry partitions with version ranges (#2875,
  #2877), and layer 3's frame holds only a version handle (#2878). World age's laws are built as laws
  of the store (#2880: eval's `lemmas/WorldAge.antt`, with the run invariant in `Aged.antt` and
  `AgedRun.antt`). The other layers are what cases 0002 to 0005 build.
- **Amends:** decision 1's "the binding may read and change the process" and decision 2's "State on the C
  side". The layers below say where each kind of state lives instead.

A run's state is split into four layers. Each has one owner, and the laws about it live with that owner.

| Layer | Holds | Lifetime | Owner |
|---|---|---|---|
| 1. **Environment** | which binding is in use, and each foreign entry's contract | constant for the program's life | the host that starts the run |
| 2. **Binding store** | modules, globals and the method table, *versioned by world age* | the run | eval |
| 3. **Frame** | an activation's locals, and a version handle into the store | an activation | eval |
| 4. **Far side of the effect boundary** | foreign calls and their refusals, allocation, and each binding's private state (errno, files, clock, allocator) | the binding's | the binding |

- **World age is the binding store's version.** A definition appends a version; method entries and
  binding partitions carry version ranges; a frame holds only a version handle. Every law about world
  age is a law of the store, stated and proved there, and not a property of frames or of eval's steps.
  ([`docs/design/world-age.md`](../../docs/design/world-age.md) has Julia's rules.)
- **Layers 1 to 3 are eval's state; layer 4 never enters it.** Eval's specs and proofs see the far side
  only through requests and replies (case 0002), and its state only as a type they are generic in
  (case 0003).
- **Buffer contents are in layer 2**, though allocating a buffer is a far-side request (case 0004). So
  Julia's own loads and stores stay eval's steps, and Base's `Memory` code stays inside eval's proofs.
