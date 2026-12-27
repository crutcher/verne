
-- This part is appended to Translate to use its private statements helper.
-- Offsets and starting position are arbitrary. No client uses an SSA index.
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
