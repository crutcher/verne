// Trace the official x86-64 binary at src/toplevel.c:915-917. The inner
// file gets its own pairs of form/done. Optionally continue into Base, or
// into the calls of calls.jl.
import {join, resolve} from "node:path";
import {copyFileSync} from "node:fs";
import * as find from "../evaluator/find";

function given(name:string,what:string) {
    const path=process.env[name];
    if (!path) throw Error("Set "+name+" to "+what);
    return resolve(path);
}
export type Then = "base" | "calls" | undefined;     // what follows boot.jl
export const work = given("EVAL_WORK","an empty scratch folder");
export const source = given("JULIA_SRC","the source of Julia 1.14.0-rc1");
const home = resolve(process.env.JULIA_HOME ?? join(find.julia(),"../.."));
const lib = join(home,"lib/julia/libjulia-internal.so");

function run(cmd:string[], cwd=work) {
    const r = Bun.spawnSync(cmd,{cwd, env:{...process.env,TMPDIR:work}});
    if (!r.success) throw Error(cmd[0]+" failed\n"+r.stdout.toString().slice(-700)+r.stderr.toString().slice(-700));
    return r.stdout.toString();
}

// The file that rc1 loads after boot.jl.
export const driver = (then:Then) => work+(then==="base" ? "/Base_compiler.jl" : then ? "/calls.jl" : "/empty.jl");

export async function capture(then?:Then) {
    const base=then==="base";
    if (!/^[\w./-]+$/.test(work)) throw Error("Use a simple directory name for EVAL_WORK");
    run(["cc","-Wall","-O1","-shared","-fPIC","-I"+home+"/include/julia",join(import.meta.dir,"observe.c"),
        "-o",work+"/observe.so","-L"+home+"/lib","-ljulia"]);
    const asm = run(["objdump","-d","--disassemble=jl_parse_eval_all",lib]);
    const start = parseInt(asm.match(/^(\w+) <jl_parse_eval_all>:/m)![1]!,16);
    const site = asm.match(/^\s*(\w+):.*call.*<jl_toplevel_eval_flex>\n\s*(\w+):/m)!;
    const ret = asm.match(/^\s*(\w+):\s+c3\s+ret\b/m)!;
    const at = (pc:string) => "(char*)jl_parse_eval_all+"+(parseInt(pc,16)-start);
    let script = `set pagination off
set confirm off
set debuginfod enabled off
set disable-randomization off
set breakpoint pending on
set breakpoint always-inserted on
handle SIGSEGV nostop noprint pass
tbreak ijl_load
run
set $reader = (void*)dlopen("${work}/observe.so",2)
if !$reader || !(int)observe_start("${work}/cold.jsonl")
  quit 1
end
set $depth = 0
set $stage = 0
`;
    function watch(entry:string, action:string) {
        script += "break *"+entry+"\ncommands\nsilent\n"+action+"\ncontinue\nend\n";
    }
    const begin="call (void)observe_form((void*)$rdi,(void*)$rsi,*(char**)$r8,*(int*)$r9)";
    const done="call (void)observe_done()";
    watch("jl_parse_eval_all",`if $depth == 0 && $stage == 1
  if !(int)observe_next("${work}/${then??"base"}.jsonl")
    quit 1
  end
end
set $depth = $depth + 1`);
    // Base_compiler.jl is one `module` form, whose statements are watched below.
    const outer=base ? 1 : 0;
    watch(at(site[1]!),"if $stage == 0 || $depth > "+outer+"\n"+begin+"\nend");
    watch(at(site[2]!),"if $stage == 0 || $depth > "+outer+"\n"+done+"\nend");
    if (base) {
        const lo=run(["objdump","-d","--disassemble=ijl_lower",lib]);
        const startLower=parseInt(lo.match(/^(\w+) <ijl_lower>:/m)![1]!,16);
        const endLower=parseInt(lo.match(/^\s*(\w+):\s+c3\s+ret\b/m)![1]!,16);
        script+="set $lambda = 0\n";
        watch("ijl_lower",`if $stage == 1 && $depth == 2 && $ecx == 0
  set $lambda = (int)observe_lambda((void*)$rdi,(void*)$rsi,$rdx,$ecx,(void*)$r8)
end`);
        watch("(char*)ijl_lower+"+(endLower-startLower),`if $lambda
  call (void)observe_lowered((void*)$rax)
  set $lambda = 0
end`);
        const inner=run(["objdump","-d","--disassemble=jl_eval_toplevel_stmts",lib]);
        const origin=parseInt(inner.match(/^(\w+) <jl_eval_toplevel_stmts>:/m)![1]!,16);
        const pair=inner.match(/^\s*(\w+):.*call.*<jl_toplevel_eval_flex>\n\s*(\w+):/m)!;
        const addr=(pc:string)=>"(char*)jl_eval_toplevel_stmts+"+(parseInt(pc,16)-origin);
        watch(addr(pair[1]!),"if $stage == 1 && $depth == 1\n"+begin+"\nend");
        watch(addr(pair[2]!),"if $stage == 1 && $depth == 1\n"+done+"\nend");
    }
    watch("ijl_eval_thunk","call (void)observe_thunk((void*)$rdi,(void*)$rsi)");
    watch("ijl_method_table_insert","call (void)observe_method((void*)$rsi)");
    watch(at(ret[1]!),`set $depth = $depth - 1
if $depth == 0
  call (void)observe_final()
  if $stage == ${then?1:0}
    echo Completed_boot\\n
    quit
  end
  set $stage = 1
end`);
    await Bun.write(work+"/cold.gdb",script+"continue\n");
    const path=driver(then);
    if (then==="calls") copyFileSync(join(import.meta.dir,"calls.jl"),path);
    else {
        const text=(await Bun.file(source+"/base/Base_compiler.jl").text()).split("\n").slice(0,168).join("\n")+"\n";
        await Bun.write(path,base ? text+"end\n" : "");
    }
    const log = run(["gdb","-nx","-batch","-x",work+"/cold.gdb","--args",home+"/bin/julia",
        "-O1","--startup-file=no","--threads=1","-C","x86-64","--output-ji",work+"/cold.ji",path],source+"/base");
    if (!log.includes("Completed_boot")) throw Error("Incomplete trace\n"+log.slice(-600));
}
if (import.meta.main) await capture(Bun.argv.includes("--base") ? "base" : Bun.argv.includes("--calls") ? "calls" : undefined);
