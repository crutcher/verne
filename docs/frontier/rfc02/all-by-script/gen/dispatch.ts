// Additional public workers reached by the wider set of primitive cases.
export const support=`
Bytes.byte_list Bytes.sum_fields Bytes.to_number Bytes.to_number_in Calls.all_parts
Calls.has_builtin Calls.in_c Calls.invoked Calls.method_or_nothing Calls.parts
Calls.stored_inline Calls.would_run Choice.all_nominal Choice.fit_one Choice.is_nominal
Choice.is_wrapper Code.enter_of Code.newvar_of Code.not_nothing Code.two_args
Define.all_texts Define.checked_super Define.declared_by Define.equiv_row Define.given_count
Define.has_super Define.head_number Define.import_module_row Define.is_abstract Define.may_be_super
Define.parts Define.renumbered Define.same_parts Define.setsuper_row Define.using_row
Define.whole Fields.VOID Fields.elements Fields.filled Fields.is_memory
Fields.isdefined_row Fields.item_field Fields.loaded Fields.memory_field Fields.memory_type
Fields.name_at Fields.nfields_row Fields.splatnew_row Fields.store_of Fields.type_field
Fields.type_has Fields.window_from Globals.any_partial Globals.is_partial Known.Builtin
Known.Int32 Known.Method Known.MethodError Known.OutOfMemoryError Known.TypeName
Known.TypeVar Known.TypeofVararg Known.UndefRefError Known.Window Known.add_finalizer
Known.copy_ast Known.enter_loop Known.eqtable_get Known.eqtable_next Known.eqtable_pop
Known.eqtable_put Known.exit_loop Known.exit_program Known.finalize_object Known.gc_enable
Known.gc_is_enabled Known.gensym Known.idset_add Known.idset_find Known.idset_note
Known.idset_remove Known.in_loop Known.lower Known.next_task Known.on_event
Known.splat Layout.all_pass Layout.element Layout.fields_placed Layout.is_bits
Layout.is_bits_in Layout.parts Layout.some_merge Layout.stride
Memory.address_of Memory.byte_cell Memory.bytes_of Memory.cell_at Memory.cell_in
Memory.cells_at Memory.field_at Memory.flat Memory.gather Memory.gather_fields
Memory.gather_members Memory.grain Memory.has_selectors Memory.hashed Memory.in_payload
Memory.is_union Memory.made_of Memory.memoryrefoffset_row Memory.move_bytes Memory.move_elements
Memory.peek Memory.peek_object Memory.poke Memory.poke_object Memory.put_cell
Memory.read_text Memory.touched Memory.with_types Memory.write_cells Rows.int
Rows.no_row Rows.pointer_to Rows.undefined_reference Runtime.c_string Runtime.text_at
Step.again Step.in_between Step.newest Tasks.bind_row Tasks.exceptions
Tasks.finalizing Tasks.generating Tasks.hidden Tasks.note Tasks.number_in
Tasks.started Tasks.task_number Tasks.thread_row TypeRows.all_are TypeRows.all_members
TypeRows.bad_param TypeRows.bitsizeof_row TypeRows.covered TypeRows.covered_by_some TypeRows.egal_type
TypeRows.equal_type TypeRows.in_order TypeRows.inserted TypeRows.merged TypeRows.of_tuple
TypeRows.or_its_type TypeRows.repeats TypeRows.some_type_not TypeRows.svec_len_row TypeRows.svec_ref_row
TypeRows.taken_in TypeRows.turned TypeRows.type_name TypeRows.uncovered TypeRows.united
TypeRows.with_other_names Types.texts_of Types.under Types.var_name Verbs.defines
Verbs.find_head Verbs.head Verbs.head_of Verbs.more Verbs.obj_set
Verbs.stored Verbs.with_defs Verbs.write
`.trim().split(/\s+/)
export const selected=`
_apply_iterate _call_in_world_total _equiv_typedef _import _setsuper
_svec_len _svec_ref _task _using
apply_type bitsizeof current_scope donotdelete egal
bitcast jl_fs_write jl_symbol_n
fieldtype finalizer getfield has_free_typevars ifelse
invoke_in_world invokelatest isa isdefined
memoryrefoffset nfields subtype svec task_result_type
throw tuple typeassert typeof jl_string_ptr
jl_get_current_task jl_symbol_name jl_stored_inline memmove jl_idset_peek_bp
jl_lower jl_get_tls_world_age jl_value_ptr jl_eqtable_get jl_eqtable_put
jl_get_world_counter jl_is_in_pure_context jl_check_top_level_effect jl_eval_thunk jl_threadid
jl_toplevel_eval_in jl_gc_new_weakref_th jl_gensym jl_idset_put_idx
jl_idset_put_key memcpy jl_set_next_task jl_switch jl_task_get_next
jl_get_next_task jl_process_events jl_set_task_tid jl_get_task_tid jl_finalize_th
jl_gc_enable jl_gc_is_enabled jl_gc_is_in_finalizer jl_exit jl_rethrow
jl_rethrow_other jl_is_task_started jl_eqtable_pop jl_eqtable_nextind jl_idset_pop
jl_enter_threaded_region jl_exit_threaded_region jl_in_threaded_region
`.trim().split(/\s+/)
