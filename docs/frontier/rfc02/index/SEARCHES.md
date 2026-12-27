# Where a move searches definitions

Locations refer to [the definition sources](../definition/src/). The
lists are `Defs.types`, `Defs.modules` and `Defs.events` (State 117–180).
A world `w` sees positions strictly below `w`. The suffix starts at `w`.
“Full” includes events after the caller's world. Positions start at zero
except for `at1`. Rows group callers of the same search. The last column
names the index lemma or the module with those lemmas.

## Bindings

| Definition and location | Key and range | What survives | Index |
|---|---|---|---|
| Globals 31–38 `own`, `a_meaning` | Module and exact name bytes | Last matching `means` except imports from NOWHERE. A later such marker leaves an earlier binding visible. | Search.own |
| Globals 41–49 `is_nowhere`, `exported` | Module and name | Any matching NOWHERE import or export respectively, even alongside a different binding. | Search |
| Globals 51–54 `used_by` | Using module | Every used module in order, with repetitions. | Search.used_by |
| Globals `walk`, `resolve`, `from_used`, `if_unknown`, `any_partial`, `is_partial` | Module, name, the places the search comes from, remaining depth, same view throughout | Own meaning first. Follow imports, including renaming. Otherwise combine all exporters in order with `agreed`. A place that the search comes from offers nothing. Preserve clashes, incomplete images, ELSEWHERE and depth exhaustion. The caller normally allows 20 steps. | Names.resolved |
| Globals `source`, `had_from` | Module and name, prefix | The place that `walk` ends at: none if several places give one constant. For diagnostics an immediate import wins. Otherwise use the first exporter that resolves, that exporter itself for a constant, the source if known for other bindings. | Names.origin, provider |
| Globals `closed_by`, `latest_of` | The whole prefix: the order of events about several names | Which imports closed a circle, and which of some names got a meaning last. Only the owner of a name without a meaning, a binding's kind and a warning need them. | None: `Names.indexed` takes them as they stand in Globals |
| Bindings 28–71 `said`, `found_by_using`, `partition_row`, `module_of_row` | Module and name, prefix | Local classification first, otherwise resolved meaning and origin. Export bit separate. The row asks `meaning` first and may stop. | Names.partition, using_eq |
| Directory 18–51 `lookup_directory`, `is_exported`, `names_row` | Module, prefix, then name within that directory | First directory, first matching entry's flag. Enumeration filters in binding order. These flags are separate from `exports` events. | Search.lookup_directory, Local.flag_eq |

`meaning`, `defined_with` and `place_of_global` use the prefix (Globals
125–169, 250–263). Declarations, generic creation, imports and type
diagnostics also consult `own` on the full log (Globals 283–316, Define
46–54, 380–385, 680–709). `fresh_function` and `one_match` use the full
log too (Matching 26–39, 79). Use `Search.whole` in these cases.

## Types, modules and local tables

| Definition and location | Key and range | What survives | Index |
|---|---|---|---|
| Lists 8–15, Types 205–206 `decl`, 232 `wrapper`, 246 `super_of`, 322 `can_be_made`, 335 `declared_types` | Type number, all declarations | Exact position. A repeated name has no priority. A non-named term has no `decl`. A missing slot gives `none`. | Slots.lookup, Types.decl_eq |
| Verbs 200–234 `known_by`, `is_vacant`, `awaited`, `number_of_new`, `with_type`, `numbers_of_new`, `with_types` | First name in fixed Known.in_core, then type number | Only a Core definition can fill an existing empty-name slot. Otherwise append at length. Process each batch in order. | Local.known_eq, Catalog |
| Types 234–246, 269–270 `late_super`, `late_types`, `types_given` | Type number, full events | First matching late event, including an empty field list. Explicit parent wins. Use late fields only for an empty type list with nonempty field names. | Search, Types.super_eq, fields_eq |
| Define 349–355, 433–455 `has_super`, private `has_body` | Type number, full events and declaration | Presence of any matching event, with the declaration checks intact. Missing declarations count as already set. | Types.has_super_eq, set_body_eq |
| Fields 226–248 `is_function`, `singleton_name` | Type number, module and name, full events | Any qualifying constant binding of the singleton, and no field-type event for this number. | Types.function_eq |
| Fields 256–266, 445 `hint_of` | Type number, full events | First matching reference. The mutable hint bytes live in its cells. | Search.hint_of |
| Globals 206 `module_name`, TypeRows 158 `module_text`, Runtime 294 `jl_module_parent`, Record 167–172 `in_main`, `is_new` | Module number, all modules | Exact pair by position. Follow parents toward Main with the given bound. | Slots.lookup, Types.in_main_eq |
| Types 259–262, 338–345 `field_names`, `place_of`; Fields 68–71, 318–319, 395; TypeRows 682–693; Runtime 257; Tasks 77, 89; Code 377 | Field name or number within a particular type | First equal text plus the supplied offset. Numeric field requests start at one. Named tuple names come from the type arguments. Keep the local index with the actual list. | Local.place_eq, Slots.lookup |
| Fields 350–355, 426 `has_number`; Define 357–384 `one_of` | Field number in atomics or consts, or name in a fixed list | Any match. | Local.has_eq, one_eq |
| Fields 420–438 `changing`, `settable`, TypeRows 660–663 `field_made` | Zero-based field position | Use the actual list. These read field names, instantiated field types and the raw `types_given` list respectively. | Slots.lookup, Types.fields_eq |
| Calls 262–275, 551–559 `entered`, `builtin_of`, `has_builtin`, `run_call`, Intrinsics 280–282 `intrinsic_of` | Intrinsic number in Names.intrinsics or type number in declarations | Try the intrinsic first, then the declaration’s builtin, then dispatch. A failed choice can ask whether a reserved type is vacant. | Slots.lookup, Types.decl_eq, Catalog.vacant_eq |
| Code 106–108, 128–129 `foreign_named` | Name in fixed Names.foreigns | First match or `other x`. | Local.foreign_eq |

Other direct `nth D.types` sites share `Slots.lookup`. They are Choice
227, 1139 (leaf and abstract tests), Define 159, 350, 394, 416, 440, 451,
616, 664, 666 (naming, completion and equivalence), Fields 149, 172, 271
(reflection), Layout 107, 186, 199 (boxing and layout), Matching 29
(freshness), Record 172, 200 (ownership and parameters) and TypeRows
175–176, 366, 457, 661 (ordering, naming and field checks). Define
643–651 uses provisional type tables. Index each with `Catalog.add_types`
from the original table. Discard its cache when leaving that snapshot.

## Methods and bodies

| Definition and location | Key and range | What survives | Index |
|---|---|---|---|
| Choice 1118–1126 `removed`, `among` | Prefix for dispatch, full for reflection | All removed event numbers, including duplicates. Any match excludes that position, even for an unusual history. | Methods.gone_eq, Local.among_eq |
| Choice 1141–1189 `another`, `candidates`, `picked`, `winner`, `choose` | World, lookup types including callee, full hierarchy | In order, default table additions passing the function and removal tests. First doubt takes precedence. Otherwise no fit, sole fit, or first candidate beating all others. Preserve uncertainty during comparison and ambiguity if none wins. | Dispatch.all_eq, named_eq, lookup_eq |
| Choice 1191–1200 `fit_one`; Calls 278 `invoked` | Absolute event number, actual argument types | Refit just that addition, regardless of removal or world. A missing or non-add event gives `nobody`. | Methods.fit_eq |
| Calls 109–112 `method_or_nothing`, 248–260 `entered` | Absolute event number | Exact event. Only `adds` carries a method. Use its optional body, otherwise consult its generator. No separate body list. | Slots.lookup, Methods.method_eq, body_eq |
| Fields 322–336 `method_at`, `method_field` | Method object reference, full events | First equal reference, even if removed. Return its original event number and method. Primary world is one plus that number. | Methods.method_at_eq |
| Define 169–180, 269–274 `replaced`, `method_row` | Table, signature, judge and definitions, full events | Compute the suffix first. Keep all same-table equal signatures in order, testing `same_ty` then `equal_types`. A removal drops only the first matching number from the suffix result. | Methods.replaced_eq |
| Matching 58–63, 71–109 `possible`, `all_calls` | Fresh function number, full events | All runtime additions in the default table still present and not ruled unrelated. Positions become worlds by adding one. The row requires the latest world and handles only a restricted query. | Methods.matches_eq |
| Step 39–42, 197, 250, 285 `slot_name`, `static_name`, `does_statement`, `put_value`, `spot_of` | Slot, static or program counter within a body | Exact one-based position in slots, statics, code or lines. Zero and out-of-range give `none`. | Local.body_eq |

## Where the index stops

* The frame, call or task supplies the world (Step 186–213, Calls 424,
  458, 466). `applicable` and ordinary dispatch use `looked_up` on the
  values. `invoke` chooses against requested types, then refits on
  actual types. `jl_gf_invoke_lookup` clamps its world and takes the
  types from the supplied tuple (Calls 218–221, 278, 449–474).
* Definitions give a reference for a mutable binding or hint. Live
  cells, generated code, and the bound cells of `matching_methods`
  require the current heap (Globals 134–168, Fields 261–266, Code
  374–397 and 424–444, Matching 68–90). Never cache their effects here.
* An index over definitions does not search temporary argument lists,
  environments, stack values or heap objects. In particular TypeRows
  716–720 searches supplied tuple values by `same_val`. This differs
  from looking up field name bytes in a declaration.
