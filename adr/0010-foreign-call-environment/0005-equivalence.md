# 0010/0005: Equivalence of runs is defined once, as the same interaction under every binding

- **Status:** Decided by the maintainer on #2479 (2026-12-26). The definition is
  `crates/verne/eval/specs/Interaction.antt` (#2479's layer 1). Since #3540's layer B2 an exchange is
  any ask (`fx.Ask`: a call, an allocation, a version's number) and its reply, a binding answers on both
  channels, a run is the machine's root through a binding that records its exchanges (`run_of`), and a
  renaming is of versions (case 0008; handles are kept, since every binding counts). Its only laws so far:
  `Alike` and `Equivalent` are reflexive and transitive.
- **Amends:** decision 2's "Both roots make the same requests in the same order, so under one model they
  get the same answers": that is now an instance of this definition.

- **Two runs are equivalent when, under every binding, they have the same interaction**: the same
  requests with the same replies, the same outputs (eval's events: writes, uncaught exceptions, logs),
  in the same order, and the same ending (its outcome, so its exit status, and any refusal). Up to
  renaming allocation handles (case 0004).
- **Defined once, in eval's specs.** `Interaction.antt` defines an exchange (a request and its reply,
  or an event told and the environment binding's answer, #3370), an interaction (the exchanges and the ending), a binding as a model (`S`, `answer`,
  its first state), a run as its interaction under each binding, renaming, and `Equivalent`. Every
  claim that two runs agree (the recursion and the machine, a program and its optimization, two
  profiles' lowerings) is stated as `Equivalent`, or as an instance of it under one binding.
- **Renaming** has only the identity until `Alloc` exists. The layer that adds allocation gives it the
  renamings of handles, and the definition of `Equivalent` doesn't change.
- **Laws come later.** The general effect laws (that equivalence is an equivalence, that it is kept by
  running in a context) are proved as features settle. Laws for particular rewrites wait for
  optimization, after the language is complete.
