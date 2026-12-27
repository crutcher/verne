
-- This part is appended to Translate to use its private statements helper.
-- Offsets and starting position are arbitrary. The original linear clients use no SSA indices.
client_code : (ops : List Op) (offsets : List ℕ) (i : ℕ) →
  statements offsets i (client.listing ops) ≡ give (client.script ops)
client_code [] offsets i = refl
client_code (bump ∷ ops) offsets i = rw (client_code ops offsets (suc i))
client_code (reset b ∷ ops) offsets i = rw (client_code ops offsets (suc i))
client_code (add n ∷ ops) offsets i = rw (client_code ops offsets (suc i))
client_code (say ∷ ops) offsets i = rw (client_code ops offsets (suc i))

pub client_image : (s : State) (n : ℕ) (ops : List Op) →
  translate s [] (client.code n ops) ≡ some (thunk (client.body n ops), s)
client_image s n ops = rw (client_code ops (starts 1 (client.code n ops).code) 2)

-- Each instruction of a block occupies one statement in the target.
-- The generic translator can expand a statement. Check its actual offsets.
single : (l : Line) (i : ℕ) (ss : List ir.Stmt) →
  starts (suc i) (source l ∷ ss) ≡ suc i ∷ starts (two i) ss
single (plain bump) i ss = refl
single (plain (reset b)) i ss = refl
single (plain (add n)) i ss = refl
single (plain say) i ss = refl
single (check n) i ss = refl
single (branch n j) i ss = refl
single (skip j) i ss = refl
single exit i ss = refl

local : (a : Op) (t : List ℕ) (i : ℕ) →
  statement t (suc i) (source (plain a)) ≡ give [ target (plain a) ]
local bump t i = refl
local (reset b) t i = refl
local (add n) t i = refl
local say t i = refl

mod _ (t : List ℕ) where
  abbrev Mark : ℕ → Type 0
  Mark i = at1 t (suc i) ≡ some (suc i)

  abbrev Layout : ℕ → List ir.Stmt → Type 0
  Layout i ss = drop i t ≡ starts (suc i) ss

  abbrev Done : ℕ → List ir.Stmt → List S.Stmt → Type 0
  Done i ss ds = Mark i × (statements t (suc i) ss ≡ give ds)

  spot : (l : Line) (i : ℕ) (ss : List ir.Stmt) → Layout i (source l ∷ ss) →
    Mark i × Layout (suc i) ss
  spot l i ss e =
    let z = client.cursor t i (suc i) (starts (two i) ss) (e ∙ single l i ss) in
    (z.1, z.2)

  prepend : (l : Line) (i : ℕ) (ss : List ir.Stmt) (ds : List S.Stmt) →
    Mark i → statement t (suc i) (source l) ≡ give [ target l ] → Done (suc i) ss ds →
    Done i (source l ∷ ss) (target l ∷ ds)
  prepend l i ss ds h e d = (h, rw (e, d.1))

  jumping : (i j : ℕ) → Mark j → statement t (suc i) (source (skip j)) ≡ give [ target (skip j) ]
  jumping i j h = rw h

  branching : (i j : ℕ) → Mark i → Mark j →
    statement t (two i) (source (branch i j)) ≡ give [ target (branch i j) ]
  branching i j h k = rw (h, k)

  -- Pass offsets forward, then pass translated suffixes and label facts
  -- backward. At a branch we need both the else label and the join label.
  block : (p : Block) (i : ℕ) (ss : List ir.Stmt) (ds : List S.Stmt) →
    Layout i (emit source p i ss) →
    Layout (after p i) ss ×
    (Done (after p i) ss ds → Done i (emit source p i ss) (emit target p i ds))
  block pass i ss ds e = (e, λ d. d)
  block (act a p) i ss ds e =
    let l = plain a in
    let x = emit source p (suc i) ss in
    let y = emit target p (suc i) ds in
    let f = spot l i x e in
    let z = block p (suc i) ss ds f.1 in
    (z.0, λ d. prepend l i x y f.0 (local a t i) (z.1 d))
  block (test n p q r) i ss ds e =
    let h = after p (two i) in
    let j = suc h in
    let l = after q j in
    let sr = emit source r l ss in
    let dr = emit target r l ds in
    let sq = emit source q j sr in
    let dq = emit target q j dr in
    let sg = source (skip l) ∷ sq in
    let dg = target (skip l) ∷ dq in
    let sp = emit source p (two i) sg in
    let dp = emit target p (two i) dg in
    let f = spot (check n) i (source (branch i j) ∷ sp) e in
    let g = spot (branch i j) (suc i) sp f.1 in
    let left = block p (two i) sg dg g.1 in
    let z = spot (skip l) h sq left.0 in
    let right = block q j sr dr z.1 in
    let shared = block r l ss ds right.0 in
    (shared.0, λ d.
      let tail = shared.1 d in
      let other = right.1 tail in
      let over = prepend (skip l) h sq dq z.0 (jumping h l tail.0) other in
      let first = left.1 over in
      let jump = prepend (branch i j) (suc i) sp dp g.0 (branching i j f.0 other.0) first in
      prepend (check n) i (source (branch i j) ∷ sp) (target (branch i j) ∷ dp) f.0 refl jump)

  linked : (p : Block) → Layout 1 (emit source p 1 [ source exit ]) →
    statements t 2 (emit source p 1 [ source exit ]) ≡ give (emit target p 1 [ target exit ])
  linked p e =
    let z = block p 1 [ source exit ] [ target exit ] e in
    (z.1 ((spot exit (after p 1) [] z.0).0, refl)).1

pub flow_image : (s : State) (x : ℕ) (p : Block) →
  translate s [] (flow.code x p) ≡ some (thunk (flow.body x p), s)
flow_image s x p = rw (linked (starts 1 (flow.code x p).code) p refl)
