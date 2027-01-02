// Writes lemmas/Operators.antt: the laws of the built-in operators over the ten integer types, `Bool` and `Char`.
export const KINDS=["u8k","i8k","u16k","i16k","u32k","i32k","u64k","i128k","u128k"];
export const TYPES=["int64",...KINDS.map(k=>`(sized ${k})`)];
type Ty="T"|"int64";
type Op={name:string,val:string,bytes:string,args:[string,Ty][],fits?:boolean,signed?:boolean,answers?:boolean,res:string,wrap:"T"|"bool"|"",proof:(t:string,k:string)=>string,only?:(k:string)=>boolean};
const both=(w:string,s:string)=>(t:string)=>t==="int64"?w:s.replaceAll("$T",t);
const ops:Op[]=[
 {name:"plus",val:"bu.plus",bytes:"+",args:[["x","T"],["y","T"]],res:"num T (x +ℤ y)",wrap:"T",proof:both("n.sum-is 64 refl omega x y","n.plus-is $T x y")},
 {name:"minus",val:"bu.minus",bytes:"-",args:[["x","T"],["y","T"]],res:"num T (x -ℤ y)",wrap:"T",proof:both("n.difference-is 64 refl omega x y","n.minus-is $T x y")},
 {name:"times",val:"bu.times",bytes:"*",args:[["x","T"],["y","T"]],res:"num T (x *ℤ y)",wrap:"T",proof:both("n.product-is 64 refl omega x y","n.times-is $T x y")},
 {name:"negate",val:"bu.minus",bytes:"-",args:[["x","T"]],res:"num T (neg_ℤ x)",wrap:"T",proof:both("n.negation-is 64 refl omega x","n.minus-one-is $T x")},
 {name:"less",val:"bu.less",bytes:"<",args:[["x","T"],["y","T"]],fits:true,res:"bool (ltb_ℤ x y)",wrap:"bool",proof:both("n.less64-is x y a b","n.lt-is $T $T x y a b")},
 {name:"less0",val:"bu.less",bytes:"<",args:[["x","T"],["y","int64"]],fits:true,res:"bool (ltb_ℤ x y)",wrap:"bool",proof:both("n.less64-is x y a b","n.lt-is $T int64 x y a b")},
 {name:"more0",val:"bu.less",bytes:"<",args:[["x","int64"],["y","T"]],fits:true,res:"bool (ltb_ℤ x y)",wrap:"bool",proof:both("n.less64-is x y a b","n.lt-is int64 $T x y a b")},
 {name:"most",val:"bu.at_most",bytes:"<=",args:[["x","T"],["y","T"]],fits:true,res:"bool (leb_ℤ x y)",wrap:"bool",proof:both("n.most64-is x y a b","n.le-is $T $T x y a b")},
 {name:"most0",val:"bu.at_most",bytes:"<=",args:[["x","T"],["y","int64"]],fits:true,res:"bool (leb_ℤ x y)",wrap:"bool",proof:both("n.most64-is x y a b","n.le-is $T int64 x y a b")},
 {name:"most1",val:"bu.at_most",bytes:"<=",args:[["x","int64"],["y","T"]],fits:true,res:"bool (leb_ℤ x y)",wrap:"bool",proof:both("n.most64-is x y a b","n.le-is int64 $T x y a b")},
 {name:"equal",val:"bu.equal",bytes:"==",args:[["x","T"],["y","T"]],fits:true,res:"bool (eqb_ℤ x y)",wrap:"bool",answers:true,proof:both("n.equal64-is x y a b","n.eq-is $T $T x y a b")},
 {name:"equal0",val:"bu.equal",bytes:"==",args:[["x","T"],["y","int64"]],fits:true,res:"bool (eqb_ℤ x y)",wrap:"bool",answers:true,proof:both("n.equal64-is x y a b","n.eq-is $T int64 x y a b")},
 {name:"equal1",val:"bu.equal",bytes:"==",args:[["x","int64"],["y","T"]],fits:true,res:"bool (eqb_ℤ x y)",wrap:"bool",answers:true,proof:both("n.equal64-is x y a b","n.eq-is int64 $T x y a b")},
 {name:"cadd",val:`(intr "add_int")`,bytes:"Core.Intrinsics.add_int",args:[["x","T"],["y","T"]],res:"num T (x +ℤ y)",wrap:"T",proof:both("n.word-sum-is int64 x y","n.word-sum-is $T x y")},
 {name:"csub",val:`(intr "sub_int")`,bytes:"Core.Intrinsics.sub_int",args:[["x","T"],["y","T"]],res:"num T (x -ℤ y)",wrap:"T",proof:both("n.word-difference-is int64 x y","n.word-difference-is $T x y")},
 {name:"cmul",val:`(intr "mul_int")`,bytes:"Core.Intrinsics.mul_int",args:[["x","T"],["y","T"]],res:"num T (x *ℤ y)",wrap:"T",proof:both("n.word-product-is int64 x y","n.word-product-is $T x y")},
 {name:"itself",val:"bu.plus",bytes:"+",args:[["x","T"]],res:"num T x",wrap:"T",proof:both("refl","refl")},
 {name:"cneg",val:`(intr "neg_int")`,bytes:"Core.Intrinsics.neg_int",args:[["x","T"]],res:"num T (neg_ℤ x)",wrap:"T",proof:both("n.minus-one-is int64 x","n.minus-one-is $T x")},
 {name:"cflip",val:`(intr "flipsign_int")`,bytes:"Core.Intrinsics.flipsign_int",args:[["x","T"],["y","T"]],fits:true,res:"num T (cond (ltb_ℤ y (pos 0)) (neg_ℤ x) x)",wrap:"T",signed:true,proof:(t,k)=>/u/.test(k)?"":`n.flipsign-is (width ${t}) (n.halves ${t}) (n.half-pos ${t}) x y b`},
 {name:"ctpop",val:`(intr "ctpop_int")`,bytes:"Core.Intrinsics.ctpop_int",args:[["x","T"]],res:"num T (pos (cs.popcount (width T) (modulo x (2 ^ width T))))",wrap:"T",proof:both("refl","refl")},
 {name:"ctlz",val:`(intr "ctlz_int")`,bytes:"Core.Intrinsics.ctlz_int",args:[["x","T"]],res:"num T (pos (cs.leading (width T) (modulo x (2 ^ width T))))",wrap:"T",proof:both("refl","refl")},
 {name:"cttz",val:`(intr "cttz_int")`,bytes:"Core.Intrinsics.cttz_int",args:[["x","T"]],res:"num T (pos (cs.trailing (width T) (modulo x (2 ^ width T))))",wrap:"T",proof:both("refl","refl")},
 {name:"bitnot",val:"(function 69 (bytes \"~\"))",bytes:"~",args:[["x","T"]],res:"num T (negsuc 0 -ℤ x)",wrap:"T",proof:both("n.flip64-is x","n.flip-is $T x")},
];
const lit=(v:string)=>v.replace(/\(intr "(\w+)"\)/,(_,n)=>`(intrinsic (bytes "${n}"))`);
/** One builtin call's proof: most operators see only their arguments (`operator`), `ifelse` is among those that are given the process (`answered`). */
const by=(f:string,args:string,bytes:string,res:string,out:string)=> bytes==="ifelse" ? `bu.answered bs w p (${f}) (${args}) (bytes "${bytes}") (${res}) (λ m. dr.same) (dr.same-path dr.same)` : `bu.operator bs w p (${f}) (${args}) (bytes "${bytes}") (${res}) (λ m. dr.same) dr.same refl ${out}`;
const val=(t:string)=>(x:[string,Ty])=>`num ${x[1]==="T"?t:"int64"} ${x[0]}`;
export function op(o:Op):string{
  const N=o.name[0]!.toUpperCase()+o.name.slice(1)+"_is"; const bs=o.args.map(a=>a[0]).join(" ");
  const fits=o.fits?o.args.map((a,i)=>["a","b","c"][i]).join(" "):""; const fitT=o.fits?o.args.map(a=>`In ${a[1]} ${a[0]} → `).join(""):"";
  const list=(t:string)=>o.args.map(val(t)).join(" ∷ ")+" ∷ []";
  const line=(t:string,i:number)=>{const k=i?KINDS[i-1]!:""; if(o.signed&&/u/.test(k)) return `    (λ e ${bs}${fits&&" "+fits}. cc_no e)`; const pf=o.proof(t,k); const res=o.res.replace(/\bT\b/g,t);
    const w=o.wrap==="T"?(i?`fixed ${k} z`:"int z"):o.wrap==="bool"?"bool z":"";
    const ans=`(ap (λ z. (filled (bytes "${o.bytes}") (${list(t)}) (eq_answer (verdict z)), cl.hush p)) (${pf}) ∙ ap (λ z. (z, cl.hush p)) (answers (${list(t)}) (eqb_ℤ x y)))`;
    return `    (λ ${o.signed?"e ":""}${bs}${fits&&" "+fits}. bu.operator bs w p (literal ${lit(o.val)}) (${list(t)}) (bytes "${o.bytes}") (${res}) (λ m. dr.same) dr.same refl ${o.answers?ans:w?`(ap (λ z. (done (${w}), cl.hush p)) (${pf}))`:pf})`};
  return `  abbrev pub ${N} : IntType → Type 1\n  ${N} T = ${o.signed?"signed T ≡ true → ":""}(${bs} : ℤ) → ${fitT}cl.Calls bs w p p (literal ${lit(o.val)}) (${list("T")}) (${o.res}) 0 0\n  pub ${o.name} : (T : IntType) → ${N} T\n  unfolding running\n  ${o.name} = by_type ${N}\n${TYPES.map(line).join("\n")}\n`;
}
// The operators on `Bool` and `Char`, and those that hand their arguments on.
const call=(name:string,binds:string,f:string,args:string,res:string,lines:[string,string,string,string][],bytes:string,out="refl")=>
  `  pub ${name} : ${binds} → cl.Calls bs w p p (${f}) (${args}) (${res}) 0 0\n  unfolding running\n`+lines.map(([l,a,r,o])=>`  ${name} ${l} = ${by(f,a,bytes,r,o||out)}\n`).join("");
const bools=["true","false"], pairs2=bools.flatMap(a=>bools.map(b=>[a,b] as const));
const onBools=(name:string,f:string,bytes:string,res:string,val:(a:boolean,b:boolean)=>boolean)=>call(name,"(x y : Bool)","literal "+f,"bool x ∷ bool y ∷ []",`bool (${res})`,
  pairs2.map(([a,b])=>[`${a} ${b}`,`bool ${a} ∷ bool ${b} ∷ []`,`bool ${val(a==="true",b==="true")}`,""]),bytes);
const onChars=(name:string,f:string,bytes:string,res:string,out:string)=>call(name,"(x y : ℕ)","literal "+f,"chr x ∷ chr y ∷ []",`bool (${res})`,[["x y","chr x ∷ chr y ∷ []",`bool (${res})`,out]],bytes);
const each=(name:string,binds:string,lam:string,type:(t:string)=>string,f:string,args:(t:string)=>string,res:(t:string)=>string,bytes:string)=>
  `  abbrev ${name}_type : IntType → Type 1\n  ${name}_type T = ${binds} → ${type("T")}\n  pub ${name} : (T : IntType) → ${name}_type T\n  unfolding running\n  ${name} = by_type ${name}_type\n`+
  TYPES.map(t=>`    (λ ${lam}. ${by(f,args(t),bytes,res(t),"refl")})\n`).join("");
const choose=(name:string,b:string,r:string)=>each(name,"(x y : ℤ)","x y",t=>`cl.Calls bs w p p (literal choice) (bool ${b} ∷ num ${t} x ∷ num ${t} y ∷ []) (num ${t} ${r}) 0 0`,"literal choice",t=>`bool ${b} ∷ num ${t} x ∷ num ${t} y ∷ []`,t=>`num ${t} ${r}`,"ifelse");
const plain=[
  onBools("less_bool","bu.less","<","not x && y",(a,b)=>!a&&b), onBools("most_bool","bu.at_most","<=","not x || y",(a,b)=>!a||b), onBools("equal_bool","bu.equal","==","beq x y",(a,b)=>a===b),
  onBools("both_bool","both_f","&","x && y",(a,b)=>a&&b),
  onChars("less_chr","bu.less","<","ltb x y","refl"), onChars("most_chr","bu.at_most","<=","leb x y","(ap (λ z. (done (bool z), cl.hush p)) (n.not-below x y))"),
  onChars("equal_chr","bu.equal","==","eqb x y",'(ap (λ z. (z, cl.hush p)) (answers (chr x ∷ chr y ∷ []) (eqb x y)))'),
  choose("choose_yes","true","x"), choose("choose_no","false","y"),
  "  pub choose : (T : IntType) (b : Bool) (x y : ℤ) → cl.Calls bs w p p (literal choice) (bool b ∷ num T x ∷ num T y ∷ []) (num T (cond b x y)) 0 0\n  choose T true x y = choose_yes T x y\n  choose T false x y = choose_no T x y\n",
  call("choose_chr","(b : Bool) (x y : ℕ)","literal choice","bool b ∷ chr x ∷ chr y ∷ []","chr (cond b x y)",[["true x y","bool true ∷ chr x ∷ chr y ∷ []","chr x",""],["false x y","bool false ∷ chr x ∷ chr y ∷ []","chr y",""]],"ifelse"),
  call("choose_bool","(b x y : Bool)","literal choice","bool b ∷ bool x ∷ bool y ∷ []","bool (cond b x y)",[["true x y","bool true ∷ bool x ∷ bool y ∷ []","bool x",""],["false x y","bool false ∷ bool x ∷ bool y ∷ []","bool y",""]],"ifelse"),
  each("pair","(x y : ℤ)","x y",t=>`cl.Calls bs w p p (global core (bytes "tuple")) (num ${t} x ∷ num ${t} y ∷ []) (tuple (of_list (num ${t} x ∷ num ${t} y ∷ []))) 0 0`,'global core (bytes "tuple")',t=>`num ${t} x ∷ num ${t} y ∷ []`,t=>`tuple (of_list (num ${t} x ∷ num ${t} y ∷ []))`,"tuple"),
  call("pair_bool","(x y : Bool)",'global core (bytes "tuple")',"bool x ∷ bool y ∷ []","tuple (of_list (bool x ∷ bool y ∷ []))",[["x y","bool x ∷ bool y ∷ []","tuple (of_list (bool x ∷ bool y ∷ []))",""]],"tuple"),
  call("empty",'(x : ℕ)','global core (bytes "tuple")',"[]","tuple vnil",[["x","[]","tuple vnil",""]],"tuple").replace("(x : ℕ) → ","").replace("empty x","empty"),
].join("");
export const operatorsText=`-- Written by families.ts: the built-in operators' laws, each for all ten integer types.
from Prim.Native.Nat use ℕ, ◌^◌
from native.Bool use eqb, leb, ltb
from std.Bool use Bool, beq, cond, false, not, true, ◌&&◌, ◌||◌
from std.List use List, [], ◌∷◌
from std.Path use ap, refl, ◌∙◌, ◌≡◌
from text.TextBytes use bytes
from RattleIntegers.Integer use ℤ, eqb_ℤ, leb_ℤ, ltb_ℤ, modulo, neg_ℤ, negsuc, pos, ◌+ℤ◌, ◌-ℤ◌, ◌*ℤ◌
from Rattle.base.specs use Value, bool, chr, int, module_v, of_list, fixed, function, instance, symbol, tuple, typ, ty_a, vcons, vnil, u8k, i8k, u16k, i16k, u32k, i32k, u64k, i128k, u128k
from Rattle.ir.specs use core, global, literal
from Rattle.eval.specs.Code use Code
use Rattle.eval.specs.Casts as cs
from Rattle.eval.specs.Builtins use eq_answer, verdict
from Rattle.eval.specs.Process use Process
from Rattle.eval.specs.Store use Version
from Rattle.facts.specs.Lemmas.State use done
use Rattle.lower.specs.Lemmas.Calls as cl
use Rattle.lower.specs.Lemmas.Drive as dr
from Rattle.lower.specs.Lemmas.Drive use filled
from Rattle.lower.specs.Lemmas.Opened use running
use Rattle.prelude_laws.specs.Lemmas.Builtins as bu
from Rattle.prelude_laws.specs.Lemmas.Integers use IntType, In, by_type, int64, num, sized, signed, width
use Rattle.prelude_laws.specs.Lemmas.Integers as n

abbrev pub intrinsic : List ℕ → Value
intrinsic n = instance 190 (bytes "Core.IntrinsicFunction") (tuple (vcons (symbol n) vnil))
abbrev pub both_f : Value
both_f = function 57 (bytes "&")
abbrev pub flip_f : Value
flip_f = function 69 (bytes "~")
abbrev pub convert_f : Value
convert_f = function 92 (bytes "convert")
abbrev pub getglobal_f : Value
getglobal_f = function 146 (bytes "getglobal")
-- Core.ifelse, which Base's ifelse calls.
abbrev pub choice : Value
choice = function 189 (bytes "Core.ifelse")
abbrev pub missing_v : Value
missing_v = instance 229 (bytes "Missing") (tuple vnil)
abbrev pub core_v : Value
core_v = module_v 2 (bytes "Core")
abbrev pub bool_t : Value
bool_t = typ (ty_a 6) (bytes "Bool")
abbrev pub typeof_f : Value
typeof_f = function 87 (bytes "typeof")
abbrev pub isa_f : Value
isa_f = function 88 (bytes "isa")
abbrev pub sizeof_f : Value
sizeof_f = function 182 (bytes "Core.sizeof")
abbrev pub integer_t : Value
integer_t = typ (ty_a 2) (bytes "Integer")
-- The type as a value.
abbrev pub ty : IntType → Value
ty int64 = typ (ty_a 10) (bytes "Int64")
ty (sized u8k) = typ (ty_a 12) (bytes "UInt8")
ty (sized i8k) = typ (ty_a 7) (bytes "Int8")
ty (sized u16k) = typ (ty_a 13) (bytes "UInt16")
ty (sized i16k) = typ (ty_a 8) (bytes "Int16")
ty (sized u32k) = typ (ty_a 14) (bytes "UInt32")
ty (sized i32k) = typ (ty_a 9) (bytes "Int32")
ty (sized u64k) = typ (ty_a 15) (bytes "UInt64")
ty (sized i128k) = typ (ty_a 11) (bytes "Int128")
ty (sized u128k) = typ (ty_a 16) (bytes "UInt128")

-- No unsigned type is signed.
pub cc_no {ℓ} : {A : Type ℓ} → false ≡ true → A
cc_no e = cc
pub cc_yes {ℓ} : {A : Type ℓ} → true ≡ false → A
cc_yes e = cc

answers : (vs : List Value) (z : Bool) → filled (bytes "==") vs (eq_answer (verdict z)) ≡ done (bool z)
answers vs true = refl
answers vs false = refl

mod _ (bs : List Code) (w : Version) (p : Process) where
${ops.map(op).join("\n")}
${plain}`;
