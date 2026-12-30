# 0010/0004: Allocation is a far-side request; C's writes come back in the reply

- **Status:** Decided by the maintainer on #2479 (2026-12-26), reading (i) of the design discussion.
  #2479's layers keep `Request` and `Reply` open for it (each a type with room for a new constructor).
  The pointer model is case 0007 (#2486, 2026-12-28), which names the buffers: #3378 builds the
  request-side buffer and its write-back, and #2881 allocation as a request. Nothing is built yet.
- **Amends:** decision 2's "State on the C side" (state Julia keeps in its own objects is read and
  written "through the process by the entry's contract").

- **`Alloc(size, type)` is a request.** The environment picks the fresh handle; running out of memory is
  a reply. So the choice of addresses, and the allocator's state, are on the far side (case 0001's
  layer 4), and eval never invents a handle.
- **Buffer contents live in the binding store** (layer 2). Julia's loads and stores of a buffer are
  eval's own steps, so Base's `Memory` code stays inside eval's proofs.
- **C's writes into Julia buffers come back in the reply.** Since the far side doesn't see the store
  (case 0003), what an entry reads of a buffer goes in its request, and the reply carries what it wrote,
  which eval applies to the store. Each entry's contract names the buffers it may touch, and touches no other: the frame rule
  of separation logic. So a call's effect on Julia's state is visible in eval's proofs, and nothing
  else changes behind them.
- **Handles are free to differ** between equivalent runs (case 0005): two runs that allocate alike
  may be given different handles, and are still the same.
