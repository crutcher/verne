plain(t) = t isa DataType && isempty(t.parameters) && !(t <: Type) &&
           !(t <: Tuple) && (isconcretetype(t) || isabstracttype(t))
function ordinary(m)
    t = m.sig
    return t isa DataType && !m.isva && 2 <= length(t.parameters) <= 5 &&
           all(plain, t.parameters[2:end])
end
