# Sourced by run.sh, in the AnTT project. For each operator in `operators`: run map(op, A) at length 3, take from the log how many moves
# it is to the first check of a read and from the storage of the result to the loop, and write a module that claims this route for any
# type parameters and captured values of the operator, all words and any first reply. If a number is wrong, AnTT refuses the module.
mapfile -t ops < <(cut -d' ' -f1 operators)
{
  echo 'from Prim.Native.Nat use ℕ'
  echo 'from std.List use List'
  echo 'from openbase.Log use probe'
  echo 'use openbase.World as B'
  for key in "${ops[@]}"; do
    printf '\nabbrev pub %s : List (ℕ × (ℕ × ℕ))\n%s = probe B.%s\n' "$key" "$key" "$key"
  done
} >src/Samples.antt
library
cat >Ports.tmp <<'HEAD'
from Prim.Native.Nat use ℕ
from std.Path use refl, ◌≡◌
from std.Bool use true, false
from native.Bool use ltb
from openbase.Fill use room
from openbase.Spool use Law
from julia.State use Val, Vals, struct
from julia.Types use looked_up
from openbase.Lap use Route
from openbase.Vector use Data
from openbase.Public use Front, ToCall, ToLoop, Result, Filled, map, positive
use openbase.World as B
HEAD
for key in "${ops[@]}"; do
  wide=$(awk -v k="$key" '$1==k {print $2}' operators)
  normal src/Samples.antt "$key" >"trace.$key"
  read -r d post < <(grep -oE '\([0-9]+, \([0-9]+, [0-9]+\)\)' "trace.$key" |
    tr -d '(),' |
    awk 'NF==3 && int($3/1000)==3001 {
      if(!load) load=$1
      else if(alloc) {print load-41,$1-alloc-197; exit}
    } NF==3 && int($3/1000)==6000 {alloc=$1}')
  [[ $d -gt 0 && $post -gt 0 ]]
  cat >>Ports.tmp <<END

mod _ (vs : Vals) where
  abbrev pub fn$key : Val
  fn$key = struct (looked_up B.$key) vs

  pub route$key : Route fn$key
  route$key = record {
    iterates = refl;
    source = λ s t fr. (4, refl);
    op = λ s t fr. (4, refl);
  }

  pub first$key : (n : ℕ) (a : Data) → ToCall fn$key $d n a
  first$key n a = (refl, refl, refl, refl, refl, refl, refl, λ y. refl)

  pub reply$key : (n : ℕ) (a out : Data) → ToLoop fn$key $d n a $post $wide out
  reply$key n a out = (refl, (refl, (8, refl)))

  pub front$key : Front fn$key $d $post $wide
  front$key = record { route = route$key; first = first$key; reply = reply$key }
END
  if [[ $wide = false ]]; then
    cat >>Ports.tmp <<END

  pub apply$key : (g : Data) → Law fn$key g → (n : ℕ) (a : Data) →
    room n ≡ true → Result fn$key g n a
  apply$key g law = map fn$key $d $post g front$key law (λ a. (540, refl))
END
  else
    cat >>Ports.tmp <<END

  pub apply$key : (g : Data) → Law fn$key g → (n : ℕ) (a : Data) →
    room n ≡ true → ltb 0 n ≡ true → Filled fn$key g true n a
  apply$key g law = positive fn$key $d $post true g front$key law
END
  fi
done
mv Ports.tmp src/Ports.antt
library
