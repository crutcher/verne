# Two closed types, each binding its own T. Ask about a field under that T.
const A = Tuple{T,T} where T
const B = Tuple{T,T} where T

function constrained(x, y)
    Base._fieldtypes_constrain_typevars(Any[y.var], Core.svec(x.body))
end

t001() = A === B
t002() = A.var === B.var
t003() = Base.has_typevar(A.body, B.var)
t004() = Base.has_typevar(B.body, A.var)
t005() = constrained(A, A)
t006() = constrained(A, B)
t007() = constrained(B, A)
t008() = constrained(B, B)
t009() = Base.has_other_free_typevars(A.body, (B.var,))
t010() = Base.has_other_free_typevars(A.body, (A.var,))

# The first two callers should disagree. The next two ask through Base.
samevar(x, y) = x.var === y.var
occurs(x, y) = Base.has_typevar(x.body, y.var)
t011() = samevar(A, A)
t012() = samevar(A, B)
t013() = occurs(A, A)
t014() = occurs(A, B)

# One shared outer variable hides two distinct inner ones.
const V = TypeVar(:V)
const L = UnionAll(V, Tuple{V,A,V})
const R = UnionAll(V, Tuple{V,B,V})
t015() = L === R
t016() = L.body.parameters[2].var === R.body.parameters[2].var

# Keep independent references to both variables in the image.
const AV = A.var
const BV = B.var
t017() = A.var === AV
t018() = B.var === BV
t019() = AV === BV

# The caller supplies a Boolean. The only difference in the control
# is the spelling of the variable in the second type.
const C = Tuple{S,S} where S
branch(p::Bool) = (p ? A : B).var === AV
opposite(p::Bool) = (p ? B : A).var === AV
control(p::Bool) = (p ? A : C).var === AV

t020() = branch(true)
t021() = branch(false)
t022() = opposite(true)
t023() = opposite(false)
t024() = control(true)
t025() = control(false)
