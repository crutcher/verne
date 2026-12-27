import { run } from "./driver";

// Public witnesses only. Report what the older release actually did.
const code = String.raw`
s = "\xa5\xc3"
r = reverse(s)
println("reverseind equation / result / has preimage ",
        (s[reverseind(s,1)] == r[1], r, any(==(r[1]),s)))
q = filter(!isvalid,"\xc3x\xa5")
println("filter once / twice ", (q, filter(!isvalid,q)))
if isdefined(Base,:StringView)
    for b in (0x01:0x00, 0x61:0x62, view(b"ab",1:2))
        t = Base.StringView(b)
        @assert ""*t == t*"" == t
        @assert prod(typeof(t)[]; init="") == ""
        for (op,arg) in ((one,t), (prod,typeof(t)[]))
            try
                println(op," ",repr(op(arg)))
            catch e
                e isa MethodError || rethrow()
                println(op," ",typeof(e)," attempted ",e.f," arguments ",e.args)
            end
        end
    end
else
    println("StringView absent")
end
`;
export function versions() {
  for (const v of ["1.10.11","1.13.5","1.14.0-rc2"]) run("witness",code,v);
}
