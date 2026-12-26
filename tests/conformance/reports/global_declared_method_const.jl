# A method that assigns a global declares it at its definition, before any call (#2525): a later `const`
# of the name is 1.14's error.
function f()
    global q = 1
end
const q = 2
