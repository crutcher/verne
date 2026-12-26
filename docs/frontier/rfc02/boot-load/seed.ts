// Print the constants installed before jl_load in src/init.c:603-619.
// Run bun seed.ts JULIA_SOURCE/src. This targets 64-bit Julia 1.14.0-rc1.
// All locations are relative to src. A type's location identifies its
// construction. Some field types are patched later in jltypes.c:4365-4393.
// The native column names a C entry point for each method installed by
// gf.c:361-398. These have one fixed argument (the callable) and Any...
// in world 1. The constant bindings start in world 0 (module.c:1895-1907).
import {join} from "node:path";

export interface Seed {
    module: string;
    name: string;
    kind: "module" | "builtin" | "intrinsic" | "type" | "alias" | "constant";
    source: string;
    exported: boolean;
    value: string;
    native: string;
}

export async function seed(src: string): Promise<Seed[]> {
    const rows: Seed[] = [];
    function add(module: string, name: string, kind: Seed["kind"], source: string,
                 exported: boolean, value: string, native = "-") {
        rows.push({module, name, kind, source, exported, value, native});
    }
    async function lines(file: string) {
        return (await Bun.file(join(src, file)).text()).split("\n");
    }
    add("Core", "Core", "module", "jltypes.c:3916,3822", true, "Core");
    add("Core", "CPU", "constant", "jltypes.c:3917,3828-3830", false, "AddrSpace{Core}(0)");
    add("Intrinsics", "Intrinsics", "module", "module.c:637 builtins.c:2958", true, "Core.Intrinsics");
    add("Core", "Intrinsics", "module", "builtins.c:2960", false, "Core.Intrinsics");

    // The enum includes aliases and hidden entries. Only the latter are unbound.
    let id = 0;
    for (const [i, line] of (await lines("intrinsics.h")).entries()) {
        const m = /^\s+(ADD_I|ADD_HIDDEN|ALIAS)\((\w+),/.exec(line);
        if (!m) continue;
        const bits = id++;
        if (m[1] !== "ADD_HIDDEN")
            add("Intrinsics", m[2]!, "intrinsic", `intrinsics.h:${i+1} builtins.c:2940-2942,2968-2971`,
                true, String(bits));
    }

    // Each ordinary builtin binds both its singleton and the singleton's type.
    for (const [i, line] of (await lines("builtin_proto.h")).entries()) {
        const m = /^\s+XX\((\w+),\s*"([^"]+)"\)/.exec(line);
        if (!m || m[1] === "intrinsic_call" || m[1] === "opaque_closure_call") continue;
        const name = m[2]!;
        const where = `builtin_proto.h:${i+1} builtins.c:2989-2992`;
        add("Core", "#" + name, "type", where + " gf.c:5664-5689", false, "#" + name);
        add("Core", name, "builtin", where, false, "#" + name, "jl_f_" + m[1]);
    }

    const types = new Map<string, string>();
    for (const [i, line] of (await lines("jltypes.c")).entries()) {
        const m = /jl_new_(?:datatype|primitivetype|abstracttype|typename_in)\((?:\(jl_value_t\*\))?jl_symbol\("(\w+)"\)/.exec(line);
        if (m) types.set(m[1]!, `jltypes.c:${i+1}`);
    }
    for (const [i, line] of (await lines("builtins.c")).entries()) {
        const m = /^\s+add_builtin\("(\w+)",/.exec(line);
        if (!m) continue;
        const name = m[1]!;
        const where = `builtins.c:${i+1}`;
        if (name === "Int") {
            if (line.includes("jl_int64_type")) add("Core", name, "alias", where, false, "Int64");
        } else if (name === "Type") {
            add("Core", name, "alias", where + " jltypes.c:3633-3636", false, "TypeEq(T) where T");
        } else if (name === "nothing") {
            add("Core", name, "constant", where + " jltypes.c:3574", false, "Nothing()");
        } else if (name === "methodtable") {
            add("Core", name, "constant", where + " jltypes.c:3453", false, "jl_method_table");
        } else if (name === "Vararg") {
            add("Core", name, "constant", where, false, "jl_wrap_vararg(NULL,NULL,0,0)");
        } else {
            const declaration = types.get(name);
            if (!declaration) throw Error("No constructor in jltypes.c for " + name);
            const native = name === "OpaqueClosure" ? "jl_f_opaque_closure_call" :
                name === "IntrinsicFunction" ? "jl_f_intrinsic_call" : "-";
            const site = name === "OpaqueClosure" ? ",2966" : name === "IntrinsicFunction" ? ",2961" : "";
            add("Core", name, "type", where + site + " " + declaration, false, name, native);
        }
    }
    add("Main", "Main", "module", "module.c:637 toplevel.c:70-71", true, "Main");
    add("Core", "Main", "module", "toplevel.c:72", false, "Main");
    add("Main", "Core", "module", "toplevel.c:73", false, "Core");
    if (rows.length !== 333 || new Set(rows.map(r => r.module + "." + r.name)).size !== 333 ||
        rows.filter(r => r.native !== "-").length !== 81)
        throw Error("Expected 333 distinct initial bindings and 81 native methods in rc1");
    return rows;
}

if (import.meta.main) {
    if (!Bun.argv[2]) throw Error("Use bun seed.ts JULIA_SOURCE/src");
    const rows = await seed(Bun.argv[2]);
    console.log("module\tname\tkind\tsource\texported\tvalue\tnative");
    for (const row of rows) console.log(Object.values(row).join("\t"));
}
