// Two list folds return a function whose argument originally had indices.
// Transport the meaning only. The code is still the ordinary list fold.
import {tab} from "./alphabet"
import {prefix,save} from "./laws"
export function indexed(){
  const code=[`
from own.Data use tState_Defs, tRows_Verdict
from terms.Small use foldList, listFold
from terms.Tuple use prod6
from terms.Term use lam
from std.Path use ap

abbrev indices : Ty → Ty
indices A = arr tState_Defs (arr (arr tState_Ty (arr tState_Ty tRows_Verdict))
  (arr (arr boolT (arr (listT (prod tState_Var natT)) (arr tState_Val (arr tState_Val tRows_Verdict)))) A))

abbrev result : Ty
result = arr (prod6 natT natT boolT boolT boolT boolT) tRows_Verdict
abbrev args : Ty
args = listT tState_Val
abbrev shape : Ty → Ty
shape R = indices (arr R (arr (arr tState_Val (arr args (arr R R))) (arr args R)))
`]
  for(const k of ["foldIndexed","foldIndexedWith"]){
    const r=k.endsWith("With")?"(arr args result)":"result"
    code.push(`
abbrev ${k}Spec : El (shape ${r})
${k}Spec = ${tab.get(k)!.rhs}

abbrev ${k}Plain : {G : Ty} → Term G (shape ${r})
${k}Plain = lam (lam (lam (foldList {A = tState_Val} {R = ${r}})))

pub ${k}Eq : {G : Ty} (g : El G) → (${k}Plain {G = G}).mean g ≡ ${k}Spec
${k}Eq g = λ i d b m z f xs. go d b m z f xs i
  where
    go : (d : El tState_Defs) (b : El (arr tState_Ty (arr tState_Ty tRows_Verdict)))
      (m : El (arr boolT (arr (listT (prod tState_Var natT)) (arr tState_Val (arr tState_Val tRows_Verdict)))))
      (z : El ${r}) (f : El (arr tState_Val (arr args (arr ${r} ${r})))) (xs : El args) →
        listFold z f xs ≡ ${k}Spec d b m z f xs
    go d b m z f [] = refl
    go d b m z f (x ∷ xs) = ap (f x xs) (go d b m z f xs)

abbrev pub ${k} : {G : Ty} → Term G (shape ${r})
${k} {G} = record {
  code = (${k}Plain {G = G}).code;
  mean = λ g. ${k}Spec;
  ok = λ g v h. subst (λ x. Eval (${k}Plain {G = G}).code v (Rep (shape ${r}) x))
    (${k}Eq {G = G} g) ((${k}Plain {G = G}).ok g v h);
}
`)
  }
  save("Indexed",prefix()+code.join("\n"))
}
