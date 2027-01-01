#!/usr/bin/env python3
"""Writes src/Names.antt: every builtin and intrinsic that rc2's C sources define, and the C functions that `Base` was seen to call.

    tools/names.py RC2_SRC SURFACE > src/Names.antt

RC2_SRC is the `src` folder of Julia 1.14.0-rc2. SURFACE has a line `c NAME programs tests` for each C function that ran.
"""
import os
import re
import sys

src, surface = sys.argv[1:]
proto = open(f"{src}/builtin_proto.h").read()
builtins = re.findall(r'XX\((\w+), *"([^"]+)"\)', proto)
intr = open(f"{src}/intrinsics.h").read()
intrinsics = re.findall(r"(?:ADD_I|ALIAS|ADD_HIDDEN)\((\w+), *\w+\)", intr.split("enum intrinsic")[0])
# What no program of ours called, and a kernel with tasks, atomics on locks and reflection needs all the same.
more = """jl_set_next_task jl_switch jl_task_get_next jl_get_next_task jl_process_events jl_set_task_tid jl_get_task_tid
jl_set_task_threadpoolid jl_get_task_threadpoolid jl_threadpoolid jl_wakeup_thread jl_finalize_th jl_gc_collect jl_gc_enable jl_gc_is_enabled jl_gc_is_in_finalizer malloc calloc realloc strdup free jl_fs_write jl_cpu_pause jl_ptr_to_array_1d jl_ptr_to_array jl_eval_globalref jl_field_index jl_gc_live_bytes
jl_exit jl_hrtime jl_module_import jl_module_using utf8proc_tolower utf8proc_totitle utf8proc_islower utf8proc_isupper jl_get_field_offset jl_field_isdefined jl_new_structv jl_matching_methods
jl_ptr_to_genericmemory jl_rethrow jl_rethrow_other jl_is_task_started jl_get_excstack jl_get_backtrace memrchr jl_cpu_suspend
jl_set_zero_subnormals jl_get_zero_subnormals jl_eqtable_pop jl_eqtable_nextind jl_idset_pop jl_type_morespecific
jl_new_method_table jl_gc_safepoint jl_enter_threaded_region jl_exit_threaded_region jl_in_threaded_region jl_throw
jl_sigatomic_begin jl_sigatomic_end jl_iolock_begin jl_iolock_end jl_generating_output jl_is_debugbuild jl_is_assertsbuild
jl_is_char_signed jl_ver_major jl_ver_minor jl_getuid jl_gettimeofday jl_load_ jl_set_istopmod jl_prepend_cwd jl_uv_puts jl_uv_putb jl_uv_flush jl_module_exports_p""".split()
ran = [l.split()[1] for l in open(surface) if l.startswith("c ")]
seen, foreign = set(), []
for n in ran + more:
    n = n.replace("global:", "").replace(".", "_")
    if n not in seen:
        seen.add(n)
        foreign.append(n)

def data(name, what, names, extra=()):
    print(f"-- {what}")
    print(f"pub data {name} : Type 0 where")
    line = []
    for n in names:
        print(f"  {n} : {name}")
    for e in extra:
        print(f"  {e}")
    print()

print("-- The names of the primitives, written by tools/names.py from the sources of Julia 1.14.0-rc2. table.tsv says what each does and may touch, and which file here has its row.")
print("from Prim.Native.Nat use ℕ")
print("from std.List use List, [], ◌∷◌\nfrom std.Option use Option, none, some")
print("from text.TextBytes use bytes\n")
data("Builtin", "Functions that no program can extend. `egal` is `===`, and `subtype` is `<:`.",
     [{"is": "egal", "issubtype": "subtype"}.get(c, c) for c, _ in builtins])
data("Intrinsic", "The operations on bits, in the order of their numbers, which are their values in Julia.", intrinsics)
print("-- An intrinsic is a value of a primitive type; its bits are its place in this list.")
print("abbrev pub intrinsics : List Intrinsic")
print("intrinsics = [")
for i in range(0, len(intrinsics), 8):
    print("  " + ", ".join(intrinsics[i:i + 8]) + ("," if i + 8 < len(intrinsics) else ""))
print("]\n")
data("Foreign", "The C functions and globals that `Base` calls by name.", foreign, ["other : List ℕ → Foreign  -- any other, by its name: not supported"])
print("-- by their names, for code that is read while the program runs")
print("abbrev pub foreigns : List (List ℕ × Foreign)")
print("foreigns = [")
print(",\n".join(f'  (bytes "{n}", {n})' for n in foreign))
print("]")
print("\nabbrev pub name_of : Foreign → List ℕ")
for n in foreign:
    print(f'name_of {n} = bytes "{n}"')
print("name_of (other x) = x")
b = [{"is": "egal", "issubtype": "subtype"}.get(c, c) for c, _ in builtins]
print("\n-- the same for the other two, as Julia writes them: for messages")
print("abbrev pub builtin_name : Builtin → List ℕ")
for n, (c, j) in zip(b, builtins):
    print(f'builtin_name {n} = bytes "{j}"')
print("\nabbrev pub intrinsic_name : Intrinsic → List ℕ")
for n in intrinsics:
    print(f'intrinsic_name {n} = bytes "{n}"')

# how many arguments each takes: tools/arity.tsv has it from rc2 for the builtins, and rc1's intrinsics.h for the others
counts = {l.split("\t")[0]: l.rstrip("\n").split("\t")[1:] for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "arity.tsv"))}
print("\n-- how many arguments a builtin takes: at least, and at most if there's a limit")
print("abbrev pub arity : Builtin → ℕ × Option ℕ")
for n, (c, j) in zip(b, builtins):
    lo, hi = counts.get(j, ("0", "-"))
    print(f'arity {n} = ({lo}, {"none" if hi == "-" else "some " + hi})')
header = open(f"{src}/intrinsics.h").read()
wants = dict(re.findall(r"ADD_I\((\w+), (\d+)\)", header))
wants.update({a: wants[b] for a, b in re.findall(r"ALIAS\((\w+), (\w+)\)", header) if b in wants})
print("\n-- the same for an intrinsic; `llvmcall` takes any number\nabbrev pub operands : Intrinsic → ℕ × Option ℕ")
for n in intrinsics:
    print(f"operands {n} = {'(0, none)' if n not in wants else f'({wants[n]}, some {wants[n]})'}")
