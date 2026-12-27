// Rebuild both projects in scratch space. The adapter binds the old
// proof parameters to proposals. AnTT checks the resulting sources.
import {strict as assert} from "node:assert"
import {mkdirSync, readFileSync, writeFileSync} from "node:fs"
import {propose} from "./budget"
import {project, work} from "../setup.ts"
process.chdir(import.meta.dir)
const again = Bun.argv.includes("exp")
const w = work() + (again ? "/again/src/" : "/second/src/")
mkdirSync(w, {recursive:true})
const read = (path:string)=>readFileSync(path,"utf8")
const original = (name:string)=>read("../src/"+name+".antt")
const files = ["Typed","Words","Image"]
function emit(name:string, text:string) {
    files.push(name)
    writeFileSync(w+name+".antt",text)
}
function include(...names:string[]) {
    for (const name of names) emit(name,read("src/"+name+".antt"))
}
function edit(text:string, ...pairs:[string,string][]) {
    for(const [a,b] of pairs) {assert(text.includes(a),a); text=text.replaceAll(a,b)}
    return text
}
function end() {
    writeFileSync(w+"Lib.antt",files.map(x=>"pub mod "+x+"\n").join(""))
}
const typed=again ? original("Typed") : read(w+"Typed.antt")
const b=propose(typed,again ? original("Words") : read(w+"Words.antt"))
assert.equal(b.binary,!again)
const h=b.radius+" // 1000000000000", units=(n:bigint)=>n+" // 1000000000000000000000"
// Parameters common to both functions. Only the base-two case
// below needs a new interpretation of the unscaled argument.
const costs:[string,string][]=[
    ["2412 // 1000000000000000000000",units(b.approx)],
    ["18 // 1000000000000000000000",units(b.tail)],
    ["243 // 100000000000000000000",units(b.approx+b.tail)],
    ["274 // 100000000000000000000",units(b.kernel)],
    ["44 // 10000000000000000000",units(b.total)],
    ["305 // 100000000000000000000",units(b.local)],
    ["3041 // 10000000000000000000000",(10n*b.reduction+1n)+" // 10000000000000000000000"],
    ["61 // 100000000000000000000",units(b.last)],
    ["42 // 100000000000000000000",units(b.table)],
    ["54 // 100",b.normal+" // 100000"],
    ["27 // 100",b.normal+" // 200000"],
    ["77 // 100",b.gradual+" // 100000"]]
function old(name:string) {
    let s=original(name)
    if(name==="Table") s=edit(s,[")) 419",")) "+(b.table-1n)],["nat 420","nat "+b.table])
    // Match the complete fraction so that neither a suffix nor a
    // number inserted for an earlier parameter can be replaced.
    const replacements=new Map(costs)
    return s.replace(/\b\d+ \/\/ \d+\b/g, x=>replacements.get(x) ?? x)
}
const swaps:[string,string][]=[]
const orig = [...old("Round").matchAll(/P.lit (\d+) (\d+)/g)]
const hex = [...old("Round").matchAll(/lit (0x[0-9a-f]+)/g)].reverse()
for(let i=0;i<4;++i){
    const {n,d}=b.coeff[i]
    swaps.push([hex[i][1],b.bits[i]],[orig[i][1]+" // "+orig[i][2],n+" // "+d],
        [orig[i][1]+" "+orig[i][2],n+" "+d])
}
const instantiate=(s:string)=>edit(s,...swaps.filter(([a])=>s.includes(a)))
for(const name of ["Table","Ops","LogStep","Scale"]) emit(name,old(name))
emit("Round",edit(instantiate(old("Round")),["677 // 500000",h],["31 // 100000000000000000000",units(b.rounding)]))
if(again) {
    writeFileSync(w+"../antt-project.json",project())
    for(const name of ["Image","Typed","Words"]) writeFileSync(w+name+".antt",original(name))
    for(const name of ["Bytes","Index","Exp","Ulp","Gradual","Source","Range","All",
        "Machine","Link","Certificate"]) emit(name,old(name))
    for(const name of ["Combine","Kernel","Restore"]) emit(name,edit(old(name),["677 // 500000",h]))
    emit("Reduce",edit(old("Reduce"),["677 // 500000",h],["304 //",b.reduction+" //"],["303 //",b.residual+" //"]))
    end()
    process.exit()
}
emit("Original",old("Bytes"))
emit("Bytes",edit(old("Bytes"),["    -- Only forward",`    (op 4 0x660f57d2, wr 4 2 (of_bits binary64 0)) ▹
    (op 4 0xc5e157db, wr 4 3 (of_bits binary64 0)) ▹
    (op 5 0xc4e2f1a9da, wr 5 3 (F.mul_add binary64 (x 1) (x 3) (x 2))) ▹
    (op 5 0xc4e2e1a915, load im.3 (rip im (p + 5)) λ w.
       wr 9 2 (F.mul_add binary64 (x 3) (x 2) (of_bits binary64 w))) ▹
    (op 4 0xc5e359d2, wr 4 2 (F.mul binary64 (x 3) (x 2))) ▹
    -- Only forward`]))
include("Blocked")
emit("Kernel",edit(instantiate(old("Kernel")),
    ["natural exponential","base-two exponential"],
    ["from RattleFloats.Solve.Real","from own.LogStep use hi, lo\nfrom RattleFloats.Solve.Real"],
    ["h = rat (677 // 500000)",`h = rat (${h})\n\nabbrev pub slope : ℝ\nslope = whole 256 * (rat hi + rat lo)`],
    ["- series x","- series (x * slope)"],["exp x","exp (x * slope)"],
    ["Past h 6","Past (h * slope) 6"],
    ["exp_remainder 6 x h b past","exp_remainder 6 (x * slope) (h * slope) (lin b (reify atom) unfold follows in tt) past"]))
emit("Combine", edit(old("Combine"),["distance, kernel","distance, kernel, slope"],["𝟙, ◌+◌","𝟙, ◌*◌, ◌+◌"],
    ["677 // 500000",h],["exp (rat (val r))","exp (rat (val r) * slope)"]))
const bitPairs:[string,string][]=[
    ["0x40771547652b82fe","0x4070000000000000"],
    ["0x4086232bdd7abcd2","0x408ff00000000000"],
    ["0x40862e42fefa39f0","0x4090000000000000"],
    ["0xc0874910d52d3052","0xc090cc0000000000"],
    ["0xbf662e42fef80000","0xbf70000000000000"],
    ["0xbd31cf79abc9e3b4","0x0000000000000000"]]
swaps.push(...bitPairs)
const basis="from own.Basis use target, mono\n"
include("Basis","Miss","Reach","Double")
emit("Index",basis+edit(instantiate(old("Index")),
    ["from own.Combine use lift\n",""],
    ["provides extra room at", "allows equality at"],
    ["nat 746","nat 1075"],["3115560397004393 // 4398046511104","nat 1022"],
    ["3248660424278399 // 8796093022208","nat 256"],
    ["rat (val x) +r","target (val x) +r"],["room : rat {R = ℝ} (1 // 100000000000000)","room : whole 0"],
    ["ceiling = S.lin (lift _ _ small","ceiling = S.lin (mono _ _ (sides _ _ small).1"],
    ["room = S.lin (lift _ _ small","room = S.lin (mono _ _ (sides _ _ small).0"]))
const reduce = instantiate(old("Reduce")).split("abbrev pub miss")[0]
emit("Reduce",`-- The product by -1/256 is exact. The second addition is by zero.
from own.Basis use target
from own.Kernel use slope
` + edit(reduce.slice(reduce.indexOf("use Prim.")),
    ["hi, lo, log_bound","log_bound"],["product, ",""],["ErrorFree use Good","ErrorFree use Good, Held-val"],
    ["rat-add, ",""],["Value use step","Value use fl, step"],["Path use ◌≡◌","Path use ap, ◌∙◌, ◌≡◌"],
    ["neg hi","neg (1 // 256)"],["neg lo","0 // 1"],["11908177887","1"],["1032","1066"],
    ["2 ^ 42","2 ^ 8"],["rat x -r","target x -r"])
+ `abbrev pub miss : ℚ
miss = ${units(b.reduction)}

lift_error : (x n r : ℚ) → abs x ≤ nat 1075 → n ≤± nat 275521 →
    r - (x - n * (1 // 256)) ≤± ${units(b.residual)} →
    rat r *r slope -r ideal x n ≤±r rat miss
lift_error x n r size short close =
    let err = lift _ _ (magnitude _ _ close) in
    S.lin (≤±-mul _ _ _ _ (lift _ _ size) log_bound
         & ≤±-mul _ _ _ _ (lift _ _ (magnitude _ _ short)) log_bound & err
         & S.of_≡ (rat-sub r (x - n * (1 // 256))) & S.of_≡ (rat-sub x (n * (1 // 256)))
         & S.of_≡ (rat-mul n (1 // 256))) (reify atom) unfold follows in tt

` + edit(old("Reduce").slice(old("Reduce").indexOf("pub reduce")).split("    let little")[0],
    ["nat 746","nat 1075"],["677 // 500000",h],["rat (val r) -r","rat (val r) *r slope -r"])
+ `    let zero : Held binary64 (n * val lower) = Held-of_Multiple binary64 1074 _
          (0, 0, lin (multiple n constants.3) (reify atom) unfold follows in tt)
          (magnitude _ _ (lin (multiple n constants.3) (reify atom) unfold follows in tt)) in
    let same : b ≡ val (first f u x) = lin (multiple n constants.3 & exact l _ zero)
        (reify atom) unfold follows in tt in
    let (H, B) = evaluate l y lower (first f u x) idx.good constants.2 G
        (lin together (reify atom) unfold follows in tt) (lin (together & same) (reify atom) unfold follows in tt) in
    let all = together & (B ∙ ap (fl binary64) same ∙ Held-val _ G) in
    (H, magnitude _ _ (lin all (reify atom) unfold follows in tt),
     lift_error _ _ _ size idx.small (lin all (reify atom) unfold follows in tt))
`)
emit("Restore","from own.Kernel use slope\n"+edit(old("Restore"),
    ["≤q 677 // 500000 → rat (val r) -","≤q "+h+" → rat (val r) * slope -"],
    ["local_error _ t _ (lift _ _ short)","local_error (rat (val r) * slope) t _ (lin (lift _ _ short) (reify atom) unfold follows in tt)"]))
const target = "from own.Basis use target\n"
emit("Exp",target+`from native.Decide use dec_le
from native.Nat use lt_of_not-le
from RattleFloats.Proofs.Rounding use fl_mono
from RattleFloats.Value use fl
from RattleFloats.Tracking use tests
from RattleFloats.Proofs.Real use rat_mono
use RattleFloats.Solve.Rat as Q
from reals.Rational.RatLaws use ≤_antisymm, ≤_dec
from std.Logic use inl, inr
`+edit(instantiate(old("Exp")),
    ["Float64 exp.","Float64 exp2."],
    ["rat x +","target x +"],["rat (val x)","target (val x)"],
    ["already far enough above 1, even at the cutoff.","at least one, with equality at the cutoff."],
    ["rat {R = ℝ} (1 // 100000000000000) ≤","whole 0 ≤"],
    ["e ≡ 2 → nat 1 ≤q p","e ≡ 2 → whole 1 ≤ y"],
    ["rat_reflects _ _ (lin (of_≡ (exp-add","(lin (of_≡ (exp-add"],
    ["pub record Near",read("src/Clip.inc")+"\npub record Near"],
    ["let p = own.Restore.before","let v = own.Restore.before"],
    ["let caps = ceilings",`let (p, lo, hi, same, near, bottom) = clip e v (root j * exp t) idx.range.0 rest.near
        rest.positive rest.upper (edge d (val x) n e j v idx.split short.room rest.near) in
    let caps = ceilings`],
    ["short.ceiling rest.near","short.ceiling near"],
    ["rest.positive rest.upper rest.value\n        (edge d (val x) n e j p idx.split short.room rest.near)","lo hi (rest.value ∙ same) bottom"],
    ["nonneg ✕ rest.near","nonneg ✕ near"]))
const D=1n<<43n
for (const [was,now] of [[6231120794008786n,1022n*D],[6243314768165360n,1024n*D],
    [6554261109157970n,1075n*D]]) {
    for (const d of [-1n,0n,1n]) swaps.push([String(was+d),String(now+d)])
}
swaps.push(["3277130554578985 // 4398046511104","1075 // 1"],["nat 709","nat 1024"],
    ["rat (val x)","target (val x)"],["rat {R = ℝ} (val x)","target (val x)"])
for (const name of ["Ulp","Gradual","Source","Range","All"]) {
    let s = instantiate(old(name))
    if(name==="Gradual"||name==="Range") s=basis+s
        .replace("from RattleFloats.Proofs.Real use rat_mono\n","").replace(", rat_mono, ",", ")
        .replaceAll("rat_mono ","mono ").replaceAll("rat q","target q")
        .replace("-- nextfloat(MIN_EXP) through prevfloat(-SUBNORM_EXP), inclusive.",
            "-- On the common grid the lower bound is conservative.")
    else s=target+s
    emit(name,name==="Gradual" ? s.replace("from reals.Dedekind use ℝ\n","") : s)
}
emit("Machine","-- Intermediate expression with names from the original exp proof.\n"+
    instantiate(old("Machine")).replace(/^--.*\n--.*\n/,"").replaceAll(/  -- .*/g,"").replaceAll(/^--.*\n/gm,""))
emit("Link",instantiate(old("Link")))
emit("Certificate",edit(instantiate(old("Certificate").split("-- On each differing")[0]),
    ["Image, gaps, host, rc1, rc2","Image, sample, host"],["eqb, ",""],[", ◌&&◌, ◌||◌",""],
    ["from own.Words use words\nfrom RattleFloats.Tracking use tests\n",""],["from std.List use List, [], ◌∷◌\n",""],
    ["Decoded rc1 false × Decoded rc2 false × Decoded host true","Decoded sample false × Decoded host true"],
    ["(λ _ _ _ _ _. refl, λ _ _ _ _ _. refl, λ _ _ _ _ _. refl)","(λ _ _ _ _ _. refl, λ _ _ _ _ _. refl)"],
    ["Certified rc1 false × Certified rc2 false × Certified host true","Certified sample false × Certified host true"],
    ["(certify rc1 false images.0, certify rc2 false images.1, certify host true images.2)","(certify sample false images.0, certify host true images.1)"]))
end()
