// Propose one frame per instruction. Verify each edge with the real
// semantics and arbitrary process fields outside the three lookups.
export function walk(defs:string,entry:string) {
  const lt='env.base (bytes "<")', sub='env.base (bytes "-")';
  const a="int x.a2", b="int x.a3", ab="int (i.sub x.a2 x.a3)", ba="int (i.sub x.a3 x.a2)";
  const writes:Record<number,string> = {
    3:lt,4:a,5:"bool flag",6:"5 nothing",8:"4",9:lt,10:b,11:a,12:"bool flag",
    14:sub,15:a,16:b,17:ab,18:"2 "+ab,19:"6 "+ab,21:a,22:"4 "+a,
    23:sub,24:b,25:a,26:ba,27:"2 "+ba,28:a,29:"3 "+a,30:"6 "+a,
    31:ab,33:"nothing",34:b,131:a,
  };
  const calls:Record<number,[string,string,string,string]> = {
    5:["less",lt,"0","x.a2"],12:["less",lt,"x.a3","x.a2"],
    17:["minus",sub,"x.a2","x.a3"],26:["minus",sub,"x.a3","x.a2"]
  };
  const pre = (j:number) => j===21 ? 13 : j===33 ? 7 : j===131 ? 30 : j===31 ? 20 : j-1;
  const pc = (j:number)=>j%100;
  const branch = (j:number)=>[6,7,13].includes(j);
  function fr(j:number,flag="true") {
    return `(r${j} x o${branch(j)?" "+flag:""})`;
  }
  function write(j:number,t:string) {
    const val = writes[j];
    if (!val) return t;
    if (/^[0-9]/.test(val)) {
      const slot = val[0], v = val.length===1 ? "none" : `(some (${val.slice(2)}))`;
      return `(e.put_slot ${slot} ${v} (mach ${t})).frame`;
    }
    return `(e.put_value ${pc(j)} (${val}) (mach ${t})).frame`;
  }
  let states = `
abbrev core : Process
core = (first 0).process

abbrev mach : e.Frame → e.Machine
mach r = record { process = quiet_p core; frame = r }

abbrev ins : ℕ → XStmt
ins j = elim (e.stmt_at body j) [ | some i ↦ i | none ↦ julia unreachable ]

abbrev r3 : X → Old → e.Frame
r3 x o = record (cold x o 0).m.frame { at = world }
`;
  for (const j of [...Array.from({length:32},(_,i)=>4+i),131,132]) {
    const k=pre(j), t=fr(k,[21,33].includes(j)?"false":j===7?"flag":"true");
    states+=`abbrev r${j} : X → Old → ${branch(j)?"Bool → ":""}e.Frame
r${j} x o${branch(j)?" flag":""} = ${write(k,t)}
`;
  }
  const state = (j:number,f:string,flag="true")=>`(foot.point core address ${pc(j)} ${f} ${fr(j,flag)})`;
  defs=defs.replace("abbrev pub head",states+"\nabbrev pub head")
    .replace("head x o f = cold x o f","head x o f = "+state(3,"f"))
    .replace(/abbrev branch :[^]*?(?=abbrev pub same)/,"")
    .replace(/test(\d)b(\d) x o f b = .*pay (\d+) f \}/g,(_,i,j,n)=>
      `test${i}b${j} x o f b = ${state(j==="0"?7:13,"(pay "+n+" f)","b")}`)
    .replace(/play(\d) x = .*/g,(_,i)=>`play${i} x = (r${i==="0"?32:132} x blank)`);
  const ticket=`pub record Ticket : Type 1 where
  pub access : env.Access proc world
  pub present : e.has_bodies bs ≡ true
  pub code : (ci : XCode) → e.code_at ci bs address ≡ some body
  pub less : e.read_global world (bytes "<") (quiet_p core) ≡ ok (${lt})
  pub minus : e.read_global world (bytes "-") (quiet_p core) ≡ ok (${sub})
  pub ${entry.replaceAll("\n","\n  ")}
`;
  function edge(j:number,k:number,flag:string,n:number) {
    const actual=pc(j), f=`(pay ${n} f)`;
    const bool=j===5?"(i.less 0 x.a2)":j===12?"(i.less x.a3 x.a2)":flag;
    const a=state(j,`(pay ${n+1} f)`,flag), z=k===3 ? `(foot.point core address 3 ${f} ${fr(j)})` : state(k,f,bool);
    const m=`(mach ${fr(j,flag)})`;
    let act="refl";
    if ([3,9,14,23].includes(j)) {
      const l= j===3||j===9;
      act=`(foot.fetch bs body ${j} ${m} (bytes "${l?"<":"-"}") (${writes[j]}) cert.${l?"less":"minus"})`;
    }
    if(calls[j]){
      const [op,v,x,y]=calls[j], r=writes[j]!.replace("flag",bool);
      act=`(foot.present bs cert.present (λ os. e.s_step os body ${j} (ins ${j}) ${m} ≡ (done (e.plain e.next), e.put_value ${j} (${r}) ${m})) (λ ls. foot.deliver ${j} ${m} (e.s_value_call (some ls) (${v}) [ int ${x}, int ${y} ] ${m}) (${r}) (foot.${op} ls ${m} ${x} ${y})))`;
    }
    const sc=actual+1===pc(k)?"e.next":`(e.jump ${pc(k)})`;
    const run=`foot.run (site d ci) core address ${actual} ${f} ${fr(j,flag)} fa s body (ins ${actual}) (e.plain ${sc}) ${fr(k===3?j:k,bool)} (cert.code ci) refl ${act}`;
    return {a,z,proof:`(foot.step (site d ci) ${a} ${z} refl refl (λ S fa s. ${run}))`};
  }
  function chain(label:string,nodes:number[],flag="true"){
    const n=nodes.length-1;
    const edges=nodes.slice(0,-1).map((j,i)=>edge(j,nodes[i+1]!,flag,n-i-1));
    const a=edges[0]!.a,z=edges.at(-1)!.z;
    const proof=edges.reduceRight((p,e,i)=>i===n-1 ? e.proof :
      `compose (site d ci) 1 ${n-i-1} ${e.a} ${e.z} ${z}\n    ${e.proof}\n    (${p})`,"");
    return `${label} : (d : ℕ) (ci : XCode) (x : X) (o : Old) (f : ℕ) →
  Segment (site d ci) ${n} ${a} ${z}
unfolding compute
${label} d ci x o f = ${proof}

`;
  }
  const paths=chain("outer",[3,4,5,6,7],"(i.less 0 x.a2)")+
    chain("inner",[7,8,9,10,11,12,13])+
    chain("leftPath",[13,14,15,16,17,18,19,20,31,32,3])+
    chain("rightPath",[13,21,22,23,24,25,26,27,28,29,30,131,132,3],"false")+
    chain("exitPath",[7,33],"false")+chain("finishPath",[33,34,35])+
    `exit : (d : ℕ) (ci : XCode) (x : X) (o : Old) (f : ℕ) →
  (u : e.State) × (u.pc ≡ 33) × Segment (site d ci) 1 (test0b0 x o f false) u × Ends (site d ci) false u
unfolding compute
exit d ci x o f =
  (${state(33,"(pay 15 f)")}, refl, exitPath d ci x o (pay 15 f),
    (2, ${state(35,"(pay 13 f)")}, finishPath d ci x o (pay 13 f),
      λ S fa s. ap (λ z. ended false z.0)
        (foot.run (site d ci) core address 35 (pay 12 f) ${fr(35)} fa s body (ins 35)
          (e.plain (e.returned (int x.a3))) ${fr(35)} (cert.code ci) refl refl)))
`;
  function use(proof:string){
    return paths+"\n"+proof.replace(/cert\.part([01])b([012]) d ci x o f/g,(_,i,j)=>
      j==="2" ? (i==="0"?"leftPath":"rightPath")+" d ci x o f":
      (j==="0"?"outer":"inner")+" d ci x o (pay "+((i==="0"?20:23)-(j==="0"?4:10))+" f)")
      .replaceAll("cert.out0b0end","exit").replace("cert.ready","(λ x o f. refl)");
  }
  return {defs,ticket,use};
}
