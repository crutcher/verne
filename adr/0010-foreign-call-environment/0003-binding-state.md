# 0010/0003: A binding's model is `answer : S → Request → Reply × S`, its state private

- **Status:** Decided by the maintainer on #2479 (2026-12-26). Built by #2479's layer 2 (`Foreign`'s
  model) and layer 3 (eval's runs take the model as a parameter).
- **Amends:** decision 2's `answer : World → Process → Request → Reply × World × Process`, and the
  process-field model that #2564 and #2573 built first (`answer : Process → Request → Reply × Process`,
  the open question on #2479, which this replaces).

- **A binding's model is `answer : S → Request → Reply × S`**, with `S` the binding's own state type. For
  each request it is a `State S` action of `crates/rattle/facts`. The trait `Foreign`
  (`crates/verne/eval/src/foreign.rt`) carries `S` and `answer` as ghost members; `call`'s `ensures` is
  `answer`'s.
- **Eval's proofs are parametric in `S` and never look inside it.** The binding's state is threaded
  only by the drivers that answer `Ask` (case 0002), never stored in a frame, the binding store or the
  process.
- **The binding doesn't see the process.** What an entry reads of Julia's state comes in the request's
  operands; what it changes in Julia's state comes back in the reply (case 0004's frame rule), and eval
  applies it. An entry that changes the store (`jl_set_istopmod` sets a module's flag) gives that
  change in its reply, under its contract; one that must run Julia code answers `Reenter`. The form of
  such a change is settled with the first entry that makes one.
- **The laws every binding keeps** are unchanged in substance, restated over `S`: a computed pointer
  and an unbound name are refused, and a refusal leaves the binding's state as it was.
