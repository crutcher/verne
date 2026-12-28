// Inputs are observations. No function name reaches this program.
// Lay out one pass, attach a proof to every cut, then invoke Fold.walk.
import {readFileSync, writeFileSync} from "node:fs";
type Mark = { t:number, tag:string, j:number, value:number };
function trace(id:string) {
  const ms:Mark[] = [];
  for (const [,t,tag,j,b] of readFileSync("p"+id,"utf8").matchAll(/\((\d+), openbase.Trace\.(\w+)(?: (\d+))?(?: (\d+))?\)/g))
    ms.push({t:+t,tag,j:+j,value:+b});
  if (ms.at(-1)?.tag!=="ended" || ms.at(-1)?.j===99) throw Error("incomplete trace");
  return ms;
}
function access(ms:Mark[], pos:number) {
  const at=ms.find(m=>m.tag==="address" && m.j===pos)!;
  const tests=ms.filter(m=>m.tag==="test" && m.t<at.t);
  const gate=tests.at(tests.at(-3)!.value===0 ? -4 : -3)!, bounds=tests.at(-1)!;
  if (!bounds.value || !ms.some(m=>m.tag==="load" && m.t===at.t+1)) throw Error("not a checked load");
  return {gate,bounds,at};
}
function rows(input:string,slots:string,kept:string,it:string,aj:string,width:string,acc:string) {
  let s="f.slots", vs=`(history ${width} prev)`;
  for (const i of slots.split(",").filter(Boolean)) s=`(set1 ${s} ${i} (Slots.read ${i} prev))`;
  s=`set1 ${s} ${it} (some v)`;
  if (+aj) s=`set1 (${s}) ${aj} (some (${acc}))`;
  for (const i of kept.split(",").filter(Boolean)) vs=`(set1 ${vs} ${i} (peek f.vals ${i}))`;
  return `reset ${input} (λ f. record f {
  slots = ${s};
  vals = ${vs};
})`;
}
function imports(src:string) {
  const all = [
    ["Prim.Native.Nat","ℕ zero suc ◌+◌ ◌-◌"],["native.Bool","ltb"],
    ["std.Bool","Bool cond false true"],["std.List","[] ◌∷◌"],["std.Option","some none"],
    ["std.Path","refl sym ap ◌≡◌ ◌∙◌"],
    ["julia.State","State Val start made"],
    ["julia.Bits","lifted"],["julia.Rows","int bool unit"],["julia.Lists","set1"],
    ["julia.Verbs","give"],["openbase.Access","offset resume"],
    ["openbase.Vector","Data raw word"],["openbase.Save","peek"],
    ["openbase.Cuts","Answer see returns run final force use_fact fetch point"],
    ["openbase.Fold","fits prefix cost reduce walk no_stop"],
    ["openbase.Bridge","iterator indexed history reset choose"],
    ["openbase.Discover","join"]
  ];
  let h="";
  const words = new Set(src.split(/[^\p{L}0-9_]+/u));
  for (const [m,ns] of all) {
    const xs=ns.split(" ").filter(x=>x==="[]"?src.includes("[]"):x.startsWith("◌")?src.includes(x[1]):words.has(x));
    if(xs.length) h+=`from ${m} use ${xs.join(", ")}\n`;
  }
  for (const [m,s] of [["julia.Known","K"],["openbase.BatchFolds","B"],["openbase.Slots","Slots"],["openbase.Local","Local"]])
    if(src.includes(s+".")) h+=`use ${m} as ${s}\n`;
  return h;
}
function make(line:string) {
  const [id,,, ,it,shape,aj,law,out,width,dead,kept,throws] = line.split("\t");
  const ms=trace(id), hs=ms.filter(m=>m.tag==="ended"&&m.j===99);
  const paired=shape==="indexed", seeded=+aj>0, plus=law==="forwardSum";
  const stop=out==="every" || out==="exists", either=stop||paired;
  const first=seeded?2:1;
  if(hs.length!==4-first) throw Error("conflicting headers");
  const start=hs[0].t, lap=hs[1].t-start;
  const A=access(ms,1), B=access(ms,first+1), D=seeded?access(ms,2):A;
  const cut=A.gate, entry=seeded?D.gate.t:start;
  const lim=B.gate, before=lim.t-start, tail=ms.at(-1)!.t-hs.at(-1)!.t+24;
  const alt=either ? trace(id+"b") : [];
  const cmp=either ? ms.find(m=>m.t>=start && m.t<lim.t && m.tag.endsWith("test") &&
    alt.some(z=>z.t===m.t && z.tag===m.tag && z.j===m.j && z.value!==m.value)) : undefined;
  const q=cmp?.j, d=cmp?cmp.t-start:0;
  if (either && (!cmp || cmp.value!==+(paired?law==="high":out==="every"))) throw Error("no comparison");
  const accType=seeded?"ℕ":"Bool", init=paired?"1":plus?"(raw (a 0))":"false";
  const op=paired?"(Local.equal i n)":"(ltb (offset (suc i)) n)";
  const test=paired ? (law==="high"?"ltb (lifted 64 (raw (a (u - 1)))) (lifted 64 (raw (a (i - 1))))"
                                     :"ltb (lifted 64 (raw (a (i - 1)))) (lifted 64 (raw (a (u - 1))))")
                    :"Local.equal (raw (a (i - 1))) 0";
  const update=paired?"cond (test a i u) i u":plus?"raw (u + raw (a (i - 1)))":stop?"test a i u":"u";
  const done=stop?(out==="exists"?"test a i u":"cond (test a i u) false true"):"false";
  const value=paired?(out==="index"?"int u":"iterator (a (u - 1)) u"):plus?"int u":
      stop?"bool u":out==="unit"?"unit":"bool "+(out==="yes");
  const baseValue=paired?"iterator (a (u - 1)) u":"int u";
  const key=paired?"(raw (i + 1))":"(suc i)";
  const ptr=paired?key:"(raw (suc i + 1))";
  const taken=paired?"false":"true", left=paired?"true":"false";
  const [ending,objects] = snapshot(id);
  const pos=paired?"ltb (lifted 64 n) (lifted 64 1)":"ltb 0 n";
  const mid=A.bounds.t-cut.t, off=A.at.t-A.bounds.t, left1=entry-A.at.t-2;
  const mid2=B.bounds.t-lim.t, off2=B.at.t-B.bounds.t, left2=hs[1].t-B.at.t-2;
  const more=hs[1].t-lim.t;
  const firstTail=seeded?start-D.at.t-2:0;
  const goal=`(n : ℕ) (a : Data)`;
  let src=`
abbrev enter : ℕ → Data → State
enter = enter${id}

abbrev target : ℕ → Data → State
target n a = extend (enter n a) (${objects})

abbrev empty_case : Data → Answer
empty_case a = (${ending}, (target 0 a).heap)

pub empty_ok : (a : Data) → final ${entry+120} (enter 0 a) ≡ empty_case a
empty_ok a = refl

abbrev cut : ℕ → Data → State
cut n a = run ${cut.t} (enter n a)

abbrev gate : ℕ → Data → State
gate n a = run ${mid} (force ${cut.j} (cut n a) ${taken})

abbrev site : ℕ → Data → State
site n a = run ${off} (force ${A.bounds.j} (gate n a) true)

abbrev seed : ℕ → Data → State
seed n a = run ${left1} (resume (point (site n a) 1) (give (word (a 0))))

pub ready : ${goal} → fits n ≡ true → ltb 0 n ≡ true →
  run ${entry} (enter n a) ≡ seed n a
ready n a hn h =
  let p : ${pos} ≡ ${taken} = ${paired?"grind":"h"} in
  let e = use_fact (cut n a) ${cut.j} (${pos}) refl ${taken} p in
  let f = use_fact (gate n a) ${A.bounds.j} (ltb 0 n) refl true h in
  let g = fetch (site n a) n a 1 h refl refl refl refl in
  sym (join ${cut.t} ${entry-cut.t} (enter n a)) ∙ ap (run ${entry-cut.t}) e ∙
  sym (join ${mid} ${entry-A.bounds.t} (force ${cut.j} (cut n a) ${taken})) ∙ ap (run ${entry-A.bounds.t}) f ∙
  sym (join ${off+2} ${left1} (force ${A.bounds.j} (gate n a) true)) ∙ ap (run ${left1}) g
`;
  // An iterator checks for another element, then checks the address.
  // The back edge and entry can differ after the actual load.
  function advance(s:string,i:string,q:string,h:string,e:string,tail:number,cur:typeof B,indent:string) {
    const j=cur.gate.j, v=cur.bounds.j, passed=cur.bounds.t-cur.gate.t;
    const gap=cur.at.t-cur.bounds.t, r=tail+gap+2;
    return [
      `let s = ${s} in`,
      `let mid = run ${passed} (force ${j} s ${taken}) in`,
      `let at = run ${gap} (force ${v} mid true) in`,
      `let e = use_fact s ${j} ${q} refl ${taken} ${e} in`,
      `let f = use_fact mid ${v} (ltb (offset ${i}) n) refl true ${h} in`,
      `let g = fetch at n a ${i} ${h} refl refl refl refl in`,
      `ap (run ${r+passed}) e ∙ sym (join ${passed} ${r} (force ${j} s ${taken})) ∙ ap (run ${r}) f ∙`,
      `sym (join ${gap+2} ${tail} (force ${v} mid true)) ∙ ap (run ${tail}) g`
    ].join("\n"+indent);
  }
  if(seeded) src+=`
abbrev base : ℕ → Data → State
base n a =
  let mid = run ${D.bounds.t-D.gate.t} (force ${D.gate.j} (seed n a) ${taken}) in
  let at = run ${D.at.t-D.bounds.t} (force ${D.bounds.j} mid true) in
  run ${firstTail} (resume (point at 2) (give (word (a 1))))

pub second : ${goal} → ltb 1 n ≡ true → run ${start-entry} (seed n a) ≡ base n a
second n a h =
  let r : ${paired?"Local.equal 1 n ≡ false":"ltb 1 n ≡ true"} = ${paired?"grind":"h"} in
  ${advance("seed n a","2",paired?"(Local.equal 1 n)":"(ltb 1 n)","h","r",firstTail,D,"  ")}
`;
  const base=seeded?"(base n a)":"(seed n a)";
  src+=`
abbrev rebuild : ℕ → Data → ${accType} → State → Val → State
rebuild n a u prev v = ${rows(base,dead,kept,it,aj,width,baseValue)}

abbrev body : ℕ → Data → ℕ → ${accType} → State → State
body n a i u prev = rebuild n a u prev (${shape} (a (i - 1)) ${paired?"i":"(suc i)"})

pub init : ${goal} → ${base} ≡ body n a ${first} ${init} ${base}
init n a = refl
${either?`
abbrev test : Data → ℕ → ${accType} → Bool
test a i u = ${test}
`:""}
abbrev update : Data → ℕ → ${accType} → ${accType}
update a i u = ${update}

abbrev stop : Data → ℕ → ${accType} → Bool
stop a i u = ${done}

abbrev output : Data → ${accType} → Val
output a u = ${value}
`;
  const at=`(body n a i u prev)`, ans=`(target n a)`;
  const use=stop?"choose":"use_fact", force=stop?"Local.force":"force";
  const b0=out==="every"?"true":"false", b1=b0==="true"?"false":"true";
  const endTail=tail-before;
  const running=`(test a i u)`;
  const probe=(b:string,h:string)=>`(${use} ask ${q} ${running} refl ${b} ${h})`;
  const eq=(b:string,h:string)=>either?
    `sym (join ${d} ${before-d} ${at}) ∙ ap (run ${before-d}) ${probe(b,h)}`:"refl";
  const winner=(b:string)=>paired?(b==="b"?"(cond b i u)":b==="true"?"i":"u"):stop?b:"(update a i u)";
  const result=(b:string)=>`(returns ${ans} (output a ${winner(b)}))`;
  const cond=paired?"(cond b i u)":stop?"b":"(update a i u)";
  const selection=paired?running:b0;
  const lines=(bs:string[],emit:(b:string)=>string)=>bs.map(emit).join("\n");
  const branches=paired?["true","false"]:[b0];
  const normal=`(ltb (offset ${key}) n)`;
  const common=`fits n ≡ true → ltb 0 i ≡ true`;
  const earlystop=`(stop a i u)`;
  src+=`
mod _ ${goal} (i : ℕ) (u : ${accType}) (prev : State) where
${either?`  abbrev ask : State
  ask = run ${d} ${at}

`:""}  abbrev limit : Bool → State
  limit b = ${either?`run ${before-d} (${force} ${q} ask b)`:`run ${before} ${at}`}

  abbrev next : Bool → State
  next b =
    let mid = run ${mid2} (force ${lim.j} (limit b) ${taken}) in
    let at = run ${off2} (force ${B.bounds.j} mid true) in
    run ${left2} (resume (point at ${key}) (give (word (a (offset ${key})))))

  abbrev after : State
  after = next ${selection}

${stop?`  pub short : test a i u ≡ ${b1} → final ${tail} ${at} ≡ ${result(b1)}
  short h = sym (ap see (join ${d} ${tail-d} ${at})) ∙ ap (final ${tail-d}) ${probe(b1,"h")} ∙ refl

`:""}  pub finish : ${either?"(b : Bool) → ":""}${common} → n ≡ i → ${either?"test a i u ≡ b → ":""}
    final ${tail} ${at} ≡ ${result("b")}
${stop?`  finish ${b1} hn hi e h = short h
`:""}${lines(branches,b=>`  finish ${either?b+" ":""}hn hi e${either?" h":""} =
    let z : ${op} ≡ ${left} = grind in
    prefix ${at} (limit ${b}) ${before} ${endTail} ${tail} ${result(b)} refl
      (${eq(b,"h")})
      (ap (final ${endTail}) (use_fact (limit ${b}) ${lim.j} ${op} refl ${left} z) ∙ refl)`)}

  pub last : ${common} → n ≡ i → final ${tail} ${at} ≡ returns ${ans} (output a (update a i u))
  last hn hi e = finish ${either?running+" ":""}hn hi e${either?" refl":""}

  pub early : ${common} → ltb i n ≡ true → ${earlystop} ≡ true →
    final ${tail} ${at} ≡ returns ${ans} (output a (update a i u))
  early hn hi h z = ${stop?`let r : test a i u ≡ ${b1} = grind in
    short r ∙ ap (λ b. returns ${ans} (output a b)) (sym r)`:"no_stop z"}

  pub load : ${paired?"(b : Bool) → ":""}${normal} ≡ true → ${op} ≡ ${taken} →
    run ${more} (limit ${paired?"b":b0}) ≡ next ${paired?"b":b0}
${lines(branches,b=>`  load ${paired?b+" ":""}h r =
    ${advance("limit "+b,key,op,"h","r",left2,B,"    ")}`)}

  pub back : ${paired?"(b : Bool) → ":""}next ${paired?"b":b0} ≡
    rebuild n a ${cond.replace(/^b$/,running)} (next ${paired?"b":b0}) (${shape} (a (offset ${key})) ${ptr})
${lines(branches,b=>`  back ${paired?b+" ":""}= refl`)}

  pub advance : ${common} → ltb i n ≡ true → ${earlystop} ≡ false →
    run ${lap} ${at} ≡ body n a (suc i) (update a i u) after
  advance hn hi h z =
    let addr : offset ${key} ≡ suc i - 1 = grind in
    let plus : ${ptr} ≡ ${paired?"suc i":"suc (suc i)"} = grind in
    let inside : ${normal} ≡ true = grind in
    let gate_ok : ${op} ≡ ${taken} = grind in
    let v : ${shape} (a (offset ${key})) ${ptr} ≡ ${shape} (a (suc i - 1)) ${paired?"(suc i)":"(suc (suc i))"} = rw (addr, plus) refl in
${stop?`    let htest : test a i u ≡ ${b0} = grind in
`:""}    sym (join ${before} ${more} ${at}) ∙
    ${either?`ap (run ${more}) (${eq(selection,stop?"htest":"refl")}) ∙ `:""}load ${paired?running+" ":""}inside gate_ok ∙
    back${paired?" "+running:""} ∙ ap (rebuild n a (update a i u) after) v
`;
  const pattern=seeded?"(suc (suc k))":"(suc k)";
  const root=`(reduce (update a) (stop a) k ${first} ${init})`;
  const singleTime=entry+100;
  src+=`
abbrev pub fuel : ℕ → ℕ
fuel zero = ${entry+120}
${seeded?`fuel (suc zero) = ${singleTime}
`:""}fuel ${pattern} = ${start} + cost ${lap} ${tail} k

abbrev pub predicted : ℕ → Data → Answer
predicted zero a = empty_case a
${seeded?`predicted (suc zero) a = returns (target 1 a) (output a ${init})
`:""}predicted ${pattern} a = returns (target ${pattern} a) (output a ${root})

pub correct : ${goal} → fits n ≡ true → final (fuel n) (enter n a) ≡ predicted n a
correct zero a hn = empty_ok a
${seeded?`correct (suc zero) a hn =
  let z = use_fact (seed 1 a) ${D.gate.j} ${paired?"(Local.equal 1 1)":"(ltb 1 1)"} refl ${left} refl in
  prefix (enter 1 a) (force ${D.gate.j} (seed 1 a) ${left}) ${entry} 100 ${singleTime} (predicted 1 a) refl
    (ready 1 a hn refl ∙ z) refl
`:""}correct ${pattern} a hn =
  let n = ${pattern} in
  let p : ltb 0 n ≡ true = grind in
${seeded?`  let r : ltb 1 n ≡ true = grind in
  let e = sym (join ${entry} ${start-entry} (enter n a)) ∙ ap (run ${start-entry}) (ready n a hn p) ∙ second n a r ∙ init n a in`:`  let e = ready n a hn p ∙ init n a in`}
  prefix (enter n a) (body n a ${first} ${init} ${base}) ${start} (cost ${lap} ${tail} k) (fuel n) (predicted n a) refl e
    (walk n (target n a) (body n a) (after n a) (update a) (stop a) (output a) ${lap} ${tail}
      (last n a) (early n a) (advance n a) k ${first} ${init} ${base} hn refl omega)
`;
  const text=imports(src)+`use julia.State as S\nfrom openbase.Watch use extend\nfrom openbase.FoldProbes use enter${id}\n`+src;
  writeFileSync("src/Fold"+id+".antt",text.replace(/ +$/gm,""));
  console.log(id,shape,law,out,"head",start,"lap",lap,"tail",tail,"branch",cmp?.t??"-");
}
for (const line of readFileSync("meta","utf8").trim().split("\n")) make(line);

// Quote only a closed literal answer from the empty probe. A stable
// allocation in the wrapper may be present even on a read-only path.
function snapshot(id:string) {
  const printed=readFileSync("p"+id+"e","utf8").trim();
  if(!printed.startsWith("(std.Option.some (julia.State.") || !printed.endsWith("[])"))
    throw Error("not a closed answer");
  const parts=printed.slice(1,-1).replaceAll("julia.State.","S.").replaceAll("std.Option.","").split(", ");
  if(parts.length!==2 || !/^[a-zA-Z0-9 .,();={}∷\[\]]+$/.test(printed)) throw Error("unsupported output");
  return parts;
}
