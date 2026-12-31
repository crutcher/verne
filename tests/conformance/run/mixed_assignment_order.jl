# A chain computes its value once, then assigns the innermost destination first.
mutable struct Cell
    data
end
Base.setindex!(v::Cell, x, i) = (print("index "); v.data = x)
function write_cells()
    a = Cell(1)
    old = a
    b = Cell(2)
    a.data = (x, y) = b[1] = (print("value "); a = Cell(3); (4, 5))
    println(old.data, " ", a.data, " ", b.data, " ", x, " ", y)
    old = a
    a.data = 10
    a.data += (a = Cell(20); 3)
    println(old.data, " ", a.data)
end
write_cells()
