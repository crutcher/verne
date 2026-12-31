# A name on the left is read after the right side. A computed receiver runs first.
mutable struct A
    x::Int
end
function stores()
    a = A(1)
    old = a
    a.x = (a = A(2); 3)
    println(old.x, " ", a.x)
    old = a
    (print("left "); a).x = (print("right "); a = A(4); 5)
    println(old.x, " ", a.x)
    old = a
    b = A(6)
    v = (a.x = b.x = (a = A(7); 8))
    println(old.x, " ", a.x, " ", b.x, " ", v)
end
stores()
