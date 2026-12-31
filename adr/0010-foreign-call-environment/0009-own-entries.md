# 0010/0009: An entry eval answers itself gives no number of its own that depends on handles or versions

- **Status:** Follows from cases 0005, 0007 and 0008. Recorded on #3845 (item 3, found by the
  tree-shortcut survey of 2026-12-30). Every evaluator meets it today. It is written down so that the
  next entry eval answers itself doesn't reopen a gap like op 139's, a world number that eval made up
  instead of asking the binding (#3844).
- **Amends:** section 1's binding (which entries reach it), and case 0007's "Eval answers its entry,
  `jl_value_ptr`, itself".

- **The rule.** Julia's codegen answers some runtime entries itself (the README's Context: `jl_value_ptr`,
  `jl_get_tls_world_age`, `jl_object_id`, …), and so may eval (`pointers::own_entry`). When eval does, any
  number in its answer that depends on a cell's handle or on a version is an answer of the environment
  binding (an F reply), in every evaluator: the recursion, the machine and both tree evaluators alike.
  Eval may give a value that names a cell or a version without a number, such as a `Ptr` into a cell, but
  it never turns a handle or a version into an integer on its own.
- **Why.** Case 0005 makes runs equivalent up to a renaming of handles, and case 0008 up to a strictly
  increasing renaming of versions. A number that eval computed from a handle or a version would let a
  program tell two such runs apart, and that would break the equivalence. If the number comes from the
  binding, it is part of the run's exchanges, and a binding that is blind to the renaming answers both
  runs alike.
- **What meets it today.** `jl_value_ptr` (`pointer_from_objref`) is answered by eval with a `Ptr` into the
  cell: an object and a byte offset, with no address (case 0007). Its integer comes only from
  `bitcast(Int, p)`, which each evaluator asks the binding for (`reflect::cast_asked`,
  `pc.cast_address`, #3380 K2). World numbers come from the binding's `number` reply (case 0008, #3696).
- **When the next entries land.** `jl_get_tls_world_age` gives the current version's number through the
  binding, as `get_world_counter` does. `jl_object_id` of a mutable value is a number that depends on
  the cell, so it is the binding's to give. Its numbering (in the order objects are first asked, say)
  is a semantic question for the maintainer, asked on #3915 before the dead-cell pass (#3917).
  `jl_object_id` of an immutable value hashes its contents. Where those reach no mutable value, they
  depend on no handle, and eval may give it; where they do, the mutable value's part is the binding's.
- **What it doesn't cover.** An entry whose answer has no such number (`jl_threadid`, `jl_gc_safepoint`) is not
  restricted by this case.
