// Read a condition back from the normal form that AnTT prints. A mistake here can only lose a proof: AnTT checks again that the step
// produces this very term.
export function decode(source:string):string {
  let i=0;
  function sub():string{
    let s="";
    while(i<source.length){
      const c=source[i++];
      if(c==="(")s+=sub();
      else if(c!==")")s+=c;
      else {
        const match=s.match(/^elim \(Prim\.Native\.Nat\.compare (.+)\) as \(λ \w+\. Bool\) \[ Prim\.Native\.Nat\.lt ↦ (true|false) \| Prim\.Native\.Nat\.eq ↦ true \| Prim\.Native\.Nat\.gt ↦ false \]$/);
        if(match)return `(${match[2]==="true"?"leb":"eqb"} ${match[1]})`;
        const choice=s.match(/^elim (.+) as \(λ \w+\. (ℕ|Bool) → \2 → \2\) \[ false ↦ λ x y\. y \| true ↦ λ x y\. x \]$/);
        if(choice)return `cond ${choice[1]}`;
        return "("+s+")";
      }
    }
    return s;
  }
  const s=sub();
  if(i!==source.length||!/^[abinsucoldeqtrf0-9 %()+-]+$/.test(s))
    throw Error("position: expression outside the grammar "+source.slice(0,70));
  return s;
}
