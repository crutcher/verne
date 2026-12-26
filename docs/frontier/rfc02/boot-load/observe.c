// GDB calls these readers at the call and return in jl_parse_eval_all.
// Use only object headers and fields. Calling Julia reflection here can
// resolve bindings or force field types in the very world we are measuring.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <julia.h>

typedef jl_value_t V;
static FILE *out;
static void put(const char *s) { fputs(s, out); }
static void str(const char *s) {
    put("\"");
    for (const unsigned char *p = (const unsigned char *)s; *p; ++p) {
        if (*p < 32 || *p == '"' || *p == '\\') fprintf(out, "\\u%04x", *p);
        else fputc(*p, out);
    }
    put("\"");
}
static void sym(jl_sym_t *s) { str(jl_symbol_name(s)); }
static void mod(jl_module_t *m) { sym(m->name); }
static void num(long x) { fprintf(out, "%ld", x); }
static void comma(void) { put(","); }
static void value(V *v);
static void arg(void *v) { comma(); value(v); }
static void array(jl_array_t *a) {
    put("[");
    for (size_t i = 0; a && i < jl_array_len(a); ++i) {
        if (i) comma();
        value(jl_array_ptr_ref(a, i));
    }
    put("]");
}
static void svec(jl_svec_t *a) {
    put("[");
    for (size_t i = 0; a && i < jl_svec_len(a); ++i) {
        if (i) comma();
        value(jl_svecref(a, i));
    }
    put("]");
}

// Preserve type variable identities without printing machine addresses.
static jl_tvar_t *vars[65536];
static size_t nvars;
static void value(V *v) {
    if (!v) { put("null"); return; }
    jl_datatype_t *t = (jl_datatype_t *)jl_typeof(v);
    put("[");
    if (jl_is_symbol(v)) { put("\"s\","); sym((jl_sym_t *)v); }
    else if (jl_is_string(v)) { put("\"text\","); str(jl_string_data(v)); }
    else if (jl_is_expr(v)) {
        jl_expr_t *e = (jl_expr_t *)v;
        put("\"e\","); sym(e->head); comma(); array(e->args);
    } else if (jl_is_code_info(v)) {
        jl_code_info_t *c = (jl_code_info_t *)v;
        put("\"code\","); array(c->slotnames); comma(); num(c->nargs);
        comma(); num(c->isva); comma(); array(c->code);
    } else if (jl_is_globalref(v)) {
        put("\"g\","); mod(jl_globalref_mod(v)); comma(); sym(jl_globalref_name(v));
    } else if (jl_is_module(v)) { put("\"module\","); mod((jl_module_t *)v); }
    else if (jl_is_svec(v)) { put("\"sv\","); svec((jl_svec_t *)v); }
    else if (jl_is_array(v) && jl_svecref(t->parameters, 0) == (V *)jl_string_type) {
        put("\"strings\","); array((jl_array_t *)v);
    }
    else if (jl_is_array_any(v)) { put("\"array\","); array((jl_array_t *)v); }
    else if (jl_is_array(v)) {
        jl_array_t *a = (jl_array_t *)v;
        // The only other bound vector so far is the include list. Its
        // element is an inline or boxed pair of pointers. A null first
        // field denotes an unassigned element.
        V *el = jl_svecref(t->parameters, 0);
        if (!jl_is_datatype(el) || !jl_is_tuple_type(el) ||
            jl_svec_len(((jl_datatype_t *)el)->parameters) != 2 ||
            jl_tparam0(el) != (V *)jl_module_type || jl_tparam1(el) != (V *)jl_string_type) {
            put("\"unsupported vector\"");
        } else {
            put("\"files\","); value((V *)t); comma(); num(a->ref.mem->length); put(",[");
            int boxed = ((jl_datatype_t *)jl_typetagof(a->ref.mem))->layout->flags.arrayelem_isboxed;
            for (size_t i = 0; i < jl_array_len(a); ++i) {
                if (i) comma();
                V **pair = boxed ? (V **)jl_array_ptr_ref(a, i) : jl_array_ptr_data(a) + 2 * i;
                if (!pair || !pair[0]) put("null");
                else { put("["); value(pair[0]); arg(pair[1]); put("]"); }
            }
            put("]");
        }
    }
    else if (jl_is_linenode(v)) { put("\"line\","); num(jl_linenode_line(v)); arg(jl_linenode_file(v)); }
    else if (jl_is_slotnumber(v)) { put("\"slot\","); num(jl_slot_number(v)); }
    else if (jl_is_ssavalue(v)) { put("\"ssa\","); num(((jl_ssavalue_t *)v)->id); }
    else if (jl_is_gotonode(v)) { put("\"goto\","); num(jl_gotonode_label(v)); }
    else if (jl_is_gotoifnot(v)) {
        put("\"if\","); value(jl_gotoifnot_cond(v)); comma(); num(jl_gotoifnot_label(v));
    } else if (jl_is_returnnode(v)) { put("\"return\""); arg(jl_returnnode_value(v)); }
    else if (jl_is_quotenode(v)) { put("\"q\""); arg(jl_quotenode_value(v)); }
    else if (jl_is_newvarnode(v)) { put("\"newvar\","); num(jl_slot_number(v)); }
    else if (jl_is_enternode(v)) {
        put("\"enter\","); num(jl_enternode_catch_dest(v)); arg(jl_enternode_scope(v));
    } else if (v == jl_bottom_type) put("\"bottom\"");
    else if (jl_is_datatype(v)) {
        jl_datatype_t *d = (jl_datatype_t *)v;
        put("\"t\","); sym(d->name->name); comma(); svec(d->parameters); comma(); mod(d->name->module);
    } else if (jl_is_unionall(v)) {
        jl_unionall_t *u = (jl_unionall_t *)v;
        put("\"all\""); arg(u->var); arg(u->body);
    } else if (jl_is_uniontype(v)) {
        jl_uniontype_t *u = (jl_uniontype_t *)v;
        put("\"union\""); arg(u->a); arg(u->b);
    } else if (jl_is_typeeq(v) || jl_is_typeegal(v)) {
        str(jl_is_typeeq(v) ? "type" : "only"); arg(((jl_typeeq_t *)v)->T);
    } else if (jl_is_vararg(v)) {
        put("\"va\""); arg(((jl_vararg_t *)v)->T); arg(((jl_vararg_t *)v)->N);
    } else if (jl_is_typevar(v)) {
        jl_tvar_t *x = (jl_tvar_t *)v;
        size_t i = 0;
        while (i < nvars && vars[i] != x) ++i;
        if (i == nvars && i < sizeof(vars)/sizeof(*vars)) vars[nvars++] = x;
        put("\"v\","); num(i); comma(); sym(x->name); arg(x->lb); arg(x->ub);
    } else if (jl_is_debuginfo(v)) {
        jl_debuginfo_t *d = (jl_debuginfo_t *)v;
        put("\"struct\""); arg(t); put(",["); value(d->def); arg(d->linetable);
        arg(d->edges); arg(d->codelocs); put("]");
    } else if (jl_is_tuple(v) && jl_svec_len(t->parameters) == 2 &&
               jl_svecref(t->parameters, 0) == (V *)jl_int64_type &&
               jl_svecref(t->parameters, 1) == (V *)jl_int64_type) {
        put("\"struct\""); arg(t); put(",[");
        for (int i = 0; i < 2; ++i) {
            if (i) comma();
            fprintf(out, "[\"bits\",[\"t\",\"Int64\",[],\"Core\"],\"%016lx\"]", ((unsigned long *)v)[i]);
        }
        put("]");
    } else if (!strcmp(jl_symbol_name(t->name->name), "IncludeInto") ||
               !strcmp(jl_symbol_name(t->name->name), "EvalInto")) {
        put("\"struct\""); arg(t); put(",["); value(*(V **)v); put("]");
    } else if (!strcmp(jl_symbol_name(t->name->name), "DocLinkedList")) {
        // A doc record stores its source file and line in fields 4 and 5
        // of a SimpleVector. Keep these in list order, newest first.
        put("\"docs\""); arg(t); put(",[");
        for (V **node = (V **)v; node && node[0]; node = (V **)node[1]) {
            if (node != (V **)v) comma();
            jl_svec_t *doc = (jl_svec_t *)node[0];
            put("["); value(jl_svecref(doc, 0)); arg(jl_svecref(doc, 3)); arg(jl_svecref(doc, 4)); put("]");
        }
        put("]");
    } else if (!strcmp(jl_symbol_name(t->name->name), "LegacyLineInfoNode")) {
        put("\"legacy\""); arg(*(V **)v);
        comma(); num(((int32_t *)v)[2]); comma(); num(((int32_t *)v)[3]);
    } else if (t->isprimitivetype) {
        put("\"bits\""); arg(t); put(",\"");
        for (int i = t->layout->size - 1; i >= 0; --i) fprintf(out, "%02x", ((unsigned char *)v)[i]);
        put("\"");
    } else if (jl_is_binding(v)) {
        put("\"binding\""); arg(((jl_binding_t *)v)->globalref);
    } else {
        str(t->instance == v ? "singleton" : "opaque"); arg(t);
    }
    put("]");
}

static void declaration(V *v) {
    while (v && jl_is_unionall(v)) v = ((jl_unionall_t *)v)->body;
    if (!v || !jl_is_datatype(v)) { put("null"); return; }
    jl_datatype_t *t = (jl_datatype_t *)v;
    jl_typename_t *n = t->name;
    put("["); value(v); arg(t->super); comma(); svec(n->names); comma(); svec(t->types);
    comma(); str(n->abstract ? "abstract" : t->isprimitivetype ? "primitive" : n->mutabl ? "mutable" : n->mayinlinealloc ? "plain" : "boxed");
    comma(); num(t->isprimitivetype ? jl_datatype_nbits(t) : (long)(n->names ? jl_svec_len(n->names) : 0) - n->n_uninitialized);
    for (int k = 0; k < 2; ++k) {
        put(",[");
        int first = 1;
        for (size_t i = 0; n->names && i < jl_svec_len(n->names); ++i) {
            if (k ? jl_field_isatomic(t, i) : (n->mutabl && jl_field_isconst(t, i))) {
                if (!first) comma();
                num(i); first = 0;
            }
        }
        put("]");
    }
    comma(); num(n->constprop_heustic); comma(); num(n->max_methods);
    put("]");
}

// The bindings vector grows by appending. Its index and the latest
// partition together identify a changed binding in these modules.
typedef struct { jl_binding_partition_t *part; V *restriction; size_t kind; V *current; size_t len; int hint; int published; } Seen;
static Seen prior[32][4096];
static jl_module_t *modules[32];
static size_t count;
static void remember(jl_module_t *m) {
    for (size_t i = 0; i < count; ++i) if (modules[i] == m) return;
    if (count == 32) { put("[\"too many modules\"]\n"); return; }
    modules[count++] = m;
}
static void bindings(jl_module_t *m, int index) {
    jl_svec_t *a = jl_atomic_load_relaxed(&m->bindings);
    for (size_t i = 0; i < jl_svec_len(a); ++i) {
        V *v = jl_svecref(a, i);
        if (!v || jl_is_nothing(v)) continue;
        jl_binding_t *b = (jl_binding_t *)v;
        jl_binding_partition_t *p = jl_atomic_load_relaxed(&b->partitions);
        if (!p) continue;
        int published = (jl_atomic_load_relaxed(&b->flags) & BINDING_FLAG_PUBLICP) != 0;
        V *current = jl_binding_kind(p) == PARTITION_KIND_GLOBAL ? jl_atomic_load_relaxed(&b->value) : NULL;
        if (i < 4096) {
            Seen *old = &prior[index][i];
            V *r = p->restriction;
            size_t len = r && jl_is_array(r) ? jl_array_len(r) : 0;
            int hint = r && jl_is_datatype(r) ? ((jl_datatype_t *)r)->name->constprop_heustic + 256 * ((jl_datatype_t *)r)->name->max_methods : 0;
            if (old->published == published && old->len == len && old->hint == hint && old->part == p && old->restriction == p->restriction && old->kind == p->kind && old->current == current) continue;
            *old = (Seen){p, p->restriction, p->kind, current, len, hint, published};
        }
        V *r = p->restriction;
        if (r && jl_is_module(r)) remember((jl_module_t *)r);
        put("[\"bind\","); mod(m); comma(); sym(b->globalref->name); comma(); num(p->kind);
        arg(r); comma(); declaration(r); arg(current); comma(); num(published); put("]\n");
    }
}
// A using occupies four pointer words in rc1 (module.c:1588–1599).
static size_t last[32];
static void scope(jl_module_t *m, size_t i) {
    size_t signature = 1 + m->usings.len + 2 * m->istopmod;
    if (signature == last[i]) return;
    last[i] = signature;
    put("[\"scope\","); mod(m); comma(); mod(m->parent); comma(); num(m->istopmod); put(",[");
    for (size_t j = 0; j < m->usings.len; j+=4) {
        if (j) comma();
        mod((jl_module_t *)m->usings.items[j]);
    }
    put("]]\n");
}
static void snapshot(void) {
    remember(jl_core_module);
    for (size_t i = 0; i < count; ++i) { scope(modules[i], i); bindings(modules[i], i); }
    fflush(out);
}
int observe_start(const char *path) {
    out = fopen(path, "w");
    if (!out) return 0;
    snapshot();
    return 1;
}
void observe_form(jl_module_t *m, V *expr, const char *file, int line) {
    put("[\"form\","); str(file); comma(); num(line); comma(); mod(m); arg(expr); put("]\n");
}
void observe_thunk(jl_module_t *m, V *code) {
    put("[\"thunk\","); mod(m); arg(code); put("]\n");
}
void observe_method(jl_method_t *m) {
    put("[\"method\","); mod(m->module); comma(); sym(m->name); arg(m->sig);
    comma(); num(m->nargs); comma(); num(m->isva); put("]\n");
}
void observe_done(void) {
    snapshot();
    put("[\"done\"]\n");
    fflush(out);
}

// Check both endpoints from a fresh walk, including in-place changes.
void observe_final(void) {
    put("[\"snapshot\"]\n");
    memset(prior, 0, sizeof prior);
    memset(last, 0, sizeof last);
    snapshot();
}

// post_boot_hooks mutates type declarations without changing bindings.
// Read every binding again before Main's file starts.
int observe_next(const char *path) {
    fclose(out);
    memset(prior, 0, sizeof prior);
    return observe_start(path);
}

// A constructor generator can call the cold lowerer from inside Julia.
// Capture the lambda and the whole returned simple vector (ast.c:1199).
int observe_lambda(jl_module_t *m, V *expr, size_t world, int warn, V *loc) {
    if (!jl_is_expr(expr) || strcmp(jl_symbol_name(((jl_expr_t *)expr)->head), "lambda")) return 0;
    put("[\"lower\","); mod(m); arg(expr); fprintf(out, ",\"%zu\",%d", world, warn); arg(loc);
    return 1;
}
void observe_lowered(V *result) {
    arg(result); put("]\n");
    fflush(out);
}
