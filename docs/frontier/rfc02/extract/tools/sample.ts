// Fixed examples for the lot. Spell both calls out independently of
// the generator. Include nonempty lists and both exits from a bind.
export const imports=`from Prim.Native.Nat use Ordering
from std.List use List
from std.Bool use true, false
from julia.Verbs use ◌>>=◌
from julia.Fields use loaded
use julia.Characters as jc
use julia.Bytes as jb
use julia.Choice as jchoice
use julia.Layout as jl
use julia.Tasks as jt
use julia.Types as jtypes
use julia.TypeRows as jr
use RattleIeee.Arithmetic as ja
use native.Compare as cmp`

const item="(record { size = 4; align = 4; inline = true; pointers = false; tagged = false } ∷ [])"
export function sample(add:(k:string,t:string,call:string,line:string)=>void){
  function plain(t:string,call:string,line:string){
    add(call,t,call,line)
  }
  function effect(call:string,line:string){
    add(call,"jverbs.Got jstate.Val","jverbs.perform me ("+call+") s","show(rows::Answer::value("+line+"));")
  }
  plain("List (ℕ × List ℕ)","jc.with_char 65 (97 ∷ 98 ∷ []) []",
    'for (n, xs) in &rows::characters_with_char(&num(65), &[num(97), num(98)], Vec::new()) { crate::tag("cons"); crate::tag("pair"); crate::nat(n); crate::numbers(xs); } crate::tag("nil");')
  plain("ℕ","ja.root_below 8 121","crate::nat(&rows::arithmetic_root_below(&num(8), &num(121)));")
  plain("jstate.Val","jknown.eqtable_pop","crate::value(&rows::known_eqtable_pop());")
  plain("jstate.Ty","jknown.Int32","crate::ty(&rows::known_Int32());")
  plain("jstate.Vals","jtypes.spread (jstate.more (jstate.typ (jstate.varargs jstate.bottom (jstate.bits jstate.bottom 2))) jstate.empty)",
    'let t = Ty::Varargs(Box::new(Ty::Bottom), Box::new(Val::Bits(Ty::Bottom, num(2)))); crate::cells(&rows::types_spread(&[Some(Val::Typ(t))]));')
  plain("Bool","cmp.is_eq Ordering.eq","crate::boolean(rows::compare_is_eq(rows::Ordering::eq));")
  effect("jt.thread_row (jstate.start 7) (jstate.named 0 jstate.empty)","rows::tasks_thread_row(&Ref::Start(7), &Ty::Named(0, Vec::new()), heap)")
  plain("ℕ","cond true 42 7","crate::nat(rows::select(true, &num(42), &num(7)));")
  plain("List (ℕ × jl.Layout) × ℕ","jl.placed "+item+" 1",
    'let (xs, end) = rows::layout_placed(&[crate::item()], &num(1)); crate::tag("pair"); for (n, l) in &xs { crate::tag("cons"); crate::tag("pair"); crate::nat(n); crate::layout(l); } crate::tag("nil"); crate::nat(&end);')
  plain("jstate.Val","jmemory.FIRST","crate::value(&rows::memory_FIRST());")
  plain("ℕ","jbits.sdiv 8 251 2","crate::nat(&rows::bits_sdiv(&num(8), &num(251), &num(2)));")
  plain("jverbs.Got (List jstate.Val)","jverbs.perform me (jruntime.all_there (Some (jstate.typ jstate.bottom) ∷ [])) s",
    "crate::values(&rows::runtime_all_there(&[Some(Val::Typ(Ty::Bottom))]));")
  plain("Bool","jchoice.among 2 (1 ∷ 2 ∷ [])","crate::boolean(rows::choice_among(&num(2), &[num(1), num(2)]));")
  plain("ℕ","jb.shifted 9 7","crate::nat(&rows::bytes_shifted(&num(9), &num(7)));")
  plain("Bool","jl.all_plain "+item,"crate::boolean(rows::layout_all_plain(&[crate::item()]));")
  plain("ℕ × List (Option jstate.Ty)","jr.taken_in jstate.bottom 3 (Some jstate.bottom ∷ None ∷ [])",
    'let (n, ts) = rows::typerows_taken_in(&Ty::Bottom, &num(3), &[Some(Ty::Bottom), None]); crate::tag("pair"); crate::nat(&n); crate::optional(&ts);')
  plain("List jstate.Ty","jtypes.tys_of (jstate.typ jstate.bottom ∷ jstate.bits jstate.bottom 5 ∷ [])",
    'for t in &rows::types_tys_of(&[Val::Typ(Ty::Bottom), Val::Bits(Ty::Bottom, num(5))]) { crate::tag("cons"); crate::ty(t); } crate::tag("nil");')
  effect('jrows.not_yet "no rule"','rows::stop_not_yet("no rule")')
  for(const [i,j] of [[0,2],[1,2],[0,1],[0,9]]){
    effect("jverbs.cell (jstate.start 7) "+i+" >>= λ c. loaded c >>= λ _. jverbs.cell (jstate.start 7) "+j+" >>= loaded",
      "extract::trial::pair(&Ref::Start(7), "+i+", "+j+", heap)")
  }
}
