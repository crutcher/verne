// Render observations. Only normal exits with exact streams can agree.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { read, rows, work, type Row } from "./common";

type Result = {code:number,out:string,err:string};
type Finding = {out:string, stop?:string, unknown?:boolean};
const print = (s:string) => "`"+s.replaceAll("|","&#124;").replaceAll("\n","\\n")+"`";
const failed = (stop:string):Finding => ({out:"",stop,unknown:true});
function record(r:Row, name:string) {
  const path = join(work,r.slug,name+".json");
  return existsSync(path)?JSON.parse(read(path)):null;
}
const exports:Record<string,string> = {
  sum_grouping:"sum", empty_broadcast_type:"eltype", catch_negative_length:"NTuple",
  parameter_without_value:"Vararg", fraction_to_float:"//",
};
function direct(r:Row, name:string):Finding {
  const p:Result = record(r,name);
  if (!p) return failed("missing "+name);
  if (p.code===0 && !p.err) return {out:p.out};
  const refusal = p.err.match(/^ERROR: LoadError: not supported by verne yet(?: \[(R\d+)\])?\nin expression starting at .*:(\d+)\n$/);
  if (p.code!==1 || !refusal) return failed("exit "+p.code+", see "+name+".json");
  const [,code,line] = refusal;
  let gap = code==="R1017"?"build a vector":code==="R1018"?"build Any[]":
    code==="R1580"?"dispatch f(Float64)":
    code==="R2500" && exports[r.slug]?"resolve "+exports[r.slug]:undefined;
  if (!gap) gap = "define "+read(r.file).split("\n")[Number(line)-1]?.split(" = ")[0];
  return {out:p.out,stop:(code?code+" ":"")+"L"+line+" "+gap};
}
export function bytes(s:string) {
  if (!/^(?:\d+ ∷ )*\[\]$/.test(s)) throw Error("Unknown AnTT list "+s.slice(0,90));
  const ns = (s.match(/\d+/g)??[]).map(Number);
  if (ns.some(x=>x>255)) throw Error("Expected bytes");
  return new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(ns));
}
export function normal(p:Result):Finding {
  if (p.code!==0) return failed(p.code===124?"AnTT timeout":"AnTT exit "+p.code);
  const m = p.out.trim().replace(/\s+/g," ").match(/^some \((.+), ([^,]+), ([^,]+)\)$/);
  if (!m) return failed("unknown AnTT result");
  const out = bytes(m[2]), err = bytes(m[3]);
  if (err) return {out,stop:"stderr "+print(err),unknown:true};
  if (m[1]==="ended came_back") return {out};
  const reason = m[1].match(/^ended \(stopped \((\w+) \((.*)\)\)\)$/);
  if (reason) {
    const why = bytes(reason[2]);
    return {out,stop:why.replace("a name that this image doesn't have: ","image lacks ")};
  }
  return {out,stop:m[1].startsWith("waits")?"move budget":m[1],unknown:true};
}
function image(r:Row):Finding {
  const l = record(r,"lower"), e = record(r,"export"), p = record(r,"nf");
  if (l?.code!==0 || /^CANT /m.test(l.err)) return failed("Julia lowering");
  if (e?.code!==0 || !e.out.includes("0 programs left out")) return failed("image export");
  return p?normal(p):failed("no replay");
}
function source(r:Row):Finding {
  const x = record(r,"text");
  if (!x) return failed("no source check");
  if (x.verdict==="equal" && typeof x.out==="string") return {out:x.out};
  if (x.reason) return {out:"",stop:x.reason};
  if (x.stage==="refused_form") {
    // The rejected form is the enclosing statement. Front.file drops the inner location.
    const part:Record<string,string> = {
      default_unpacked_name:"unpacked default method", splat_constant_array:"const vector",
      property_before_keyword:"named tuple", update_index_once:"named tuple", store_order:"vector",
      swap_elements:"vector", repeated_index_update:"vector", function_in_skipped_loop:"while with method",
      closures_share_outer:"method with closures", return_in_finally:"method with finally",
      catch_negative_length:"method with catch", empty_broadcast_type:"broadcast expression",
      parameter_without_value:"Vararg method", datatype_method:"first Type{T} method",
      alias_zero_length:"parametric alias",
    };
    return {out:"",stop:"lower "+(part[r.slug]??"unsupported form")};
  }
  if (x.stage==="refused_translation") {
    const part:Record<string,string> = {default_skips_method:"default methods",tuple_of_a_type:"Type{Int} signature",
      literal_power:"struct P",field_assignment_value:"mutable struct Box",typed_variable_convert:"struct D"};
    return {out:"",stop:"translate "+(part[r.slug]??"IR")};
  }
  return failed("source "+x.stage+" "+x.verdict);
}

// Identical leaves. Every full tree splits into two smaller trees at its root.
const sums:Set<number>[] = [new Set(),new Set([0.1])];
for (let n=2;n<=31;n++) {
  const s = sums[n] = new Set<number>();
  for (let k=1;k<n;k++) for (const a of sums[k]) for (const b of sums[n-k]) s.add(a+b);
}
const totals = [...sums[31]].sort((a,b)=>a-b).map(String);
export function grade(r:Row,p:Finding):string {
  if (p.stop) return p.unknown?"?":"stop";
  if (r.verdict!=="free") return p.out===r.answer+"\n"?"":"!";
  const output = p.out.slice(0,-1);
  if (!p.out.endsWith("\n")) return "!";
  switch (r.slug) {
    case "chain_order": return ["1 2 true","2 1 true"].includes(output)?"in":"!";
    case "sum_grouping": return totals.includes(output)?"in":"!";
    case "empty_broadcast_type":
      return ["DataType","Core.TypeEgal{Int64}","Type{Int64}","Type","Any"].includes(output)?"in":"?";
    default: return "?";
  }
}
function cell(r:Row,p:Finding) {
  const g = grade(r,p);
  if (p.stop) return (g==="?"?"? ":"stop ")+p.stop+(p.out?", stdout "+JSON.stringify(p.out):"");
  return (g?g+" ":"")+print(p.out.endsWith("\n")?p.out.slice(0,-1):p.out+" [no LF]");
}
if (import.meta.main) {
const names = ["rc2","rc1","recursion","machine","image","text"];
const data = (await rows()).map(r=>{
  const results = [...names.slice(0,4).map(n=>direct(r,n)),image(r),source(r)];
  const grades = results.map(p=>grade(r,p));
  return {r,results,grades,priority:grades[0]==="!"?0:grades.includes("!")?1:2};
});
const lines = [
  "# Julia rules",
  "",
  "Each backtick literal in an engine column is normal stdout with one final LF omitted. Internal LF appears as `\\n`. "+
  "Program stderr is empty on returns. A stop shows the first barrier and any stdout. "+
  "Verne also writes its unsupported diagnostic to stderr at the given file line. "+
  "Lower means the lowerer emitted unreachable in the named statement or its body. Front-end rejections carry no streams. A question mark means no classification.",
  "",
  "**!** falls outside the book. **in** belongs to a free set. Open uses rc2. "+
  "The rc1 column shows only changes. The book column gives the target, including corrections.",
  "",
  "| Rule | Book | rc2 | rc1 change | Verne recursion | Verne machine | Definition on rc2 IR | Definition on text |",
  "|---|---|---|---|---|---|---|---|"
];
for (const {r,results} of data.sort((a,b)=>a.priority-b.priority)) {
  const cells = results.map(p=>cell(r,p));
  if (cells[1]===cells[0]) cells[1]="";
  const target = r.verdict==="free"?"":" "+print(r.answer);
  lines.push("| "+[r.slug,r.verdict+target,...cells].join(" | ")+" |");
}
lines.push("","## Free sets","",
  "- The two traces are `1 2 true` and `2 1 true`.",
  "- Every binary grouping of 31 copies of Float64(0.1) gives one of "+totals.map(print).join(", ")+".",
  "- An empty broadcast may infer a type R covering the value Int64 (`Int64 isa R`). "+
  "The checker recognizes DataType, Type{Int64}, Core.TypeEgal{Int64}, Type and Any. Other spellings need review.",
  "","## Counts","","Normal returns / stops / unknowns, then returns outside the book.","");
for (const [i,n] of names.entries()) {
  const gs = data.map(x=>x.grades[i]), count = (s:string)=>gs.filter(g=>g===s).length;
  lines.push("- "+n+" "+[gs.length-count("stop")-count("?"),count("stop"),count("?")].join(" / ")+", "+count("!")+" outside");
}
console.log(lines.join("\n"));
if (data.some(x=>x.grades.includes("?"))) process.exitCode=1;
}
