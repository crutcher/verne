# The tasks print, and so does check(); each goes on after it. Both orders are right.
f() = (print(1); 1)
g() = (print(2); 1)
const tasks = (f, g)
check() = (print(3); true)
