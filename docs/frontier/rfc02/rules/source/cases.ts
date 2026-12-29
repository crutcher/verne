// Extra programs travel through the same direct, export and replay stages.
// The lot uses the exact files, including their headers.
import { join } from "node:path";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const groups: Record<string,string[]> = {
  receiver: [
    ...["a","(a)","identity(a)","get(a)"].flatMap(target=>["=","+="].map(op=>
      "mutable struct A\nx\nend\n"+(target==="get(a)"?"get(t)=t\n":"")+
      "a=A(1)\nb=a\n"+target+".x"+op+"(a=A(2);3)\nprintln(b.x)")),
    ...["a","identity(a)"].flatMap(target=>["=","+="].map(op=>
      "mutable struct A\nx\nend\nf(a)=(b=a;"+target+".x"+op+"(a=A(2);3);b.x)\nprintln(f(A(1)))")),
  ],
  mutable: [
    "mutable struct A\nx\nend\na=A(1)\nprintln(a===a)",
    "mutable struct A\nx::Float64\nend\na=A(0)\nz=(a.x=3)\nprintln(z===3)",
    "mutable struct A\nx::Float64\nend\na=A(0)\nz=(a.x=3)\nprintln(a.x===3.0)",
    "mutable struct A\nx::Int\nend\na=A(0)\nz=(a.x=3.0)\nprintln(z===3.0)",
    "mutable struct A\nx::Int\nend\na=A(0)\nz=(a.x=3.0)\nprintln(a.x===3)",
    "mutable struct A\nx::Int\nend\na=A(0)\na.x=1.5",
    "mutable struct A\nx\ny\nend\na=A(1,2)\nb=a\nb.y=7\nprintln(a.y)",
    "mutable struct A\nx\nend\na=A(0)\na.x=a\nprintln(a.x===a)",
    "mutable struct A\nx\nend\na=A(0)\nb=A(0)\na.x=1\nprintln(b.x)",
    "mutable struct A\nx\nend\na=A(1)\nb=a\na.x=(a=A(2);3)\nprintln(b.x)",
    "mutable struct A\nx\nend\na=A(1)\nb=a\na.x+=(a=A(2);3)\nprintln(b.x)",
    "mutable struct A\nx\nend\na=A(1)\nb=a\na.x+=(a=A(2);3)\nprintln(a.x)",
  ],
  pattern: [
    "x=4\nf((x,y)=(1,2),z=x)=z\nprintln(f())",
    "x=4\nf((x,y)=(1,2),z=x)=x+z\nprintln(f())",
    "x=4\nf((x,y)=(1,2),z=x)=z\nprintln(f((5,6)))",
    "x=4\nf((x,y)=(1,2),z=x)=z\nprintln(f((5,6),9))",
    "y=4\nf((x,y)=(1,2),z=y)=z\nprintln(f())",
    "y=4\nf((x,y)=(1,2),z=y)=z\nf(p)=8\nprintln(f())",
    "x=5\nf((x,y),z=x,w=z)=w\nprintln(f((1,2)))",
    "x=5\nf((x,y),z=x,w=z)=w\nprintln(f((1,2),8))",
    "f((a,b)=(2,3))=a+b\nprintln(f())",
    "f(v,(a,b)=(v,v))=a\nprintln(f(3))",
  ],
  bounds: [
    "v=[0]\ni=1\nv[i]+=(i=2)",
    "v=[0]\ni=1\nv[i+0]+=(i=2)",
    ...["i","i+0","identity(i)","(i)"].map(i=>
      "v=[0]\ni=1\nv["+i+"]+=(i=2)\nprintln(v[1])"),
    ...["i","i+0"].map(i=>
      "f(v,i)=(v["+i+"]+=(i=2))\nprintln(f([0],1))"),
    ...["i","i+0"].map(i=>
      "f(v,i)=try v["+i+"]+=(i=2) catch; -1 end\nprintln(f([0],1))"),
    "v=[0,0]\ni=1\nv[i+0]+=(i=2)\nprintln(v[1])",
    "v=[0]\ni=2\nv[i]+=(i=1)",
  ],
  view: [
    ...["[1,1]","[1,2]","[2,2,2]","[2,1]","[1,2,1]"].flatMap(indices=>[
      "x=[1,3]\nx["+indices+"] .+= 1\nprintln(x)",
      "x=[1,3]\nv=view(x,"+indices+")\nv .+= 1\nprintln(x)",
    ]),
    "x=[1,3]\nx .+= 1\nprintln(x)",
    "x=[1,3]\nv=view(x,[1,1])\nv .*= 2\nprintln(x)",
  ],
  parameter: [
    ...["()", "(4,)", "(4,6)", "(true,)", "(1.5,)", "((1,),)"].map(tuple=>
      "f(::Tuple{Vararg{S}}) where S=@isdefined(S)\nprintln(f("+tuple+"))"),
    ...["()", "(3,)", "(true,false)"].map(tuple=>
      "g(::Tuple{Vararg{T}}) where {T<:Integer}=@isdefined(T)\nprintln(g("+tuple+"))"),
    "h(::Tuple{Vararg{U}}) where U=7\nprintln(h(()))",
    "f(::Type{S}) where S=@isdefined(S)\nprintln(f(Int))",
    "f(::Type{T}) where {T<:Real}=@isdefined(T)\nprintln(f(Bool))",
  ],
  value: [
    'var".+" = -\ng=var".+"\nprintln(g(1,2))',
    'var".+" = -\nprintln(var".+" === -)',
    'var".+" = -\nprintln((var".+")(1,2))',
    'var".+" = -\nprintln(identity(var".+")(1,2))',
    'var".+" = -\nprintln(var".+"(2))',
    'var".+" = -\nprintln(var".+"(3,2,1))',
    'var".+" = -\nprintln((1 .+ 2, var".+" === -))',
    'var".+" = -\nprintln(var".+".(1,2))',
    'var".+" = -\nprintln(getfield(Main, Symbol(".+"))(1,2))',
    'var".letter" = -\nprintln(var".letter"(1,2))',
  ],
  late: [
    ...["local x", "x=0", "local x; x=0", "local x; x=1+2"].map(s=>
      "function f()\n"+s+"\nfs=Any[]\nfor i=1:2\nx=i\npush!(fs,()->x)\nend\nfs[1]()\nend\nprintln(f())"),
    ...["push!(fs,()->i)", "x=i;push!(fs,()->x)", "let x=i; push!(fs,()->x);end",
        "local x; x=i;push!(fs,()->x)"].map(s=>
      "function f()\nfs=Any[]\nfor i=1:2\n"+s+"\nend\nfs[1]()\nend\nprintln(f())"),
    ...["local x","x=0"].map(s=>
      "function f()\n"+s+"\nlocal g\nfor i=1:2\nx=i\nif i==1\ng=()->x\nend\nend\ng()\nend\nprintln(f())"),
    "function f()\nlocal x\nfs=Any[]\nfor i=1:2\nx=i\npush!(fs,()->x)\nend\nx=5\nfs[1]()\nend\nprintln(f())",
    "function f()\nx=0\nfs=Any[]\nfor outer x=1:2\npush!(fs,()->x)\nend\nfs[1]()\nend\nprintln(f())",
  ],
  binding: [
    'var".+" = -\nprintln(1 .+ 2)',
    'var".+" = -\nprintln(var".+"(1,2))',
    'var".*" = +\nprintln(2 .* 3)',
    'var".*" = +\nprintln(var".*"(2,3))',
    'var".+" = *\nprintln(2 .+ 3)',
    'var".+" = *\nprintln(1 .+ 2 .* 3)',
    'var".+" = -\nprintln(1 .+ 2 .+ 3)',
    'var".+" = -\nprintln(1 + 2)',
    'f(x,y)=(var".+" = -;x .+ y)\nprintln(f(1,2))',
    'f(x,y)=(var".+" = -;var".+"(x,y))\nprintln(f(1,2))',
  ],
  keyword: [
    ...[2,3,8,10,16].map(b=>"a=(f=string,)\nprintln(a.f(10; base="+b+"))"),
    ...[2,3,8,10,16].map(b=>"a=(f=string,)\nprintln(a.f(10; base=(a=(f=repr,);"+b+")))"),
  ],
  specific: [
    ...["Int","Bool","Integer","Float64","String"].map(t=>
      "f(::Type{T}) where T=1\nf(::DataType)=2\nprintln(f("+t+"))"),
    ...["Int","Bool","Integer","Float64","String"].map(t=>
      "f(::DataType)=2\nf(::Type{T}) where {T<:Integer}=3\nprintln(f("+t+"))"),
  ],
  dot: [
    'var".+"(x,y)=9\nprintln(1 .+ 2)',
    'var".*"(x,y)=9\nprintln(2 .* 3)',
    'var".+"(x,y)=9\nprintln(var".+"(1,2))',
    'var".+"(x,y)=9\nprintln((.+)(1,2))',
    'var".+"(x,y)=9\nprintln(1 + 2)',
    'println(1 .+ 2 .+ 3)',
    'println(2 .* 3 .+ 4)',
    'println(1 .+ (2 * 3))',
    'println(1 + (2 .* 3))',
    'println((1 .+ 2) .* 3)',
  ],
  index: [
    ...["i","i+0","identity(i)","(i)","Int(i)"].map(i=>"v=[0,0]\ni=1\nv["+i+"]+=(i=2;1)\nprintln(v[1])"),
    "v=[0,0]\ni=1\nv[i]+=(i=2;1)\nprintln(v[2])",
    "v=[0,0]\ni=1\nv[i]+=(i=2)\nprintln(v[1])",
    "v=[1,2]\ni=1\nv[i]*=(i=2;3)\nprintln(v[2])",
    "f(v,i)=(v[i]+=(i=2;1);v[1])\nprintln(f([0,0],1))",
    "f(v,i)=(v[i+0]+=(i=2;1);v[1])\nprintln(f([0,0],1))",
    "v=[0,0]\na=(i=1,)\nv[a.i]+=(a=(i=2,);1)\nprintln(v[1])",
    "v=[0]\na=v\nv[1]+=(v=[2];1)\nprintln(a[1])"
  ],
  loop: [
    ...["false","true","1==2","1==1","!(2==2)","!(2==1)"].map(c=>"while "+c+"\nglobal f()=1\nbreak\nend\nprintln(isdefined(Main,:f))"),
    "while false\nglobal f(x)=x\nend\nprintln(isdefined(Main,:f))",
    "while false\nglobal f()=error(\"lost\")\nend\nprintln(isdefined(Main,:f))",
    "f()=2\nwhile false\nglobal f()=1\nend\nprintln(f())",
    "while true\nglobal g(x)=x+1\nbreak\nend\nprintln(g(2))"
  ],
  closure: [
    "f(x)=()->x\nprintln(f(3)())",
    "f(x)=y->x+y\nprintln(f(2)(3))",
    "f(x)=(g(y)=x+y;g)\nprintln(f(2)(3))",
    "f(x)=(g()=x;x=2;g)\nprintln(f(1)())",
    "f(x)=(g()=(x+=1);g)\ng=f(2)\nprintln(g(),g())",
    "f(x)=(a=()->x;b=()->(x+=1);b();a())\nprintln(f(1))",
    "f(x)=(a=()->x;b=()->(x=4);b();a())\nprintln(f(1))",
    "f(x)=(a=()->x;let x=3;a();end)\nprintln(f(1))",
    "f(x)=(a=()->x;for i=1:2;x=i;end;a())\nprintln(f(0))",
    "f()=(()->3)()\nprintln(f())"
  ],
  broadcast: [
    "println(identity.([1,2]))","println([1,2] .+ 2)","println(2 .* [2,3])",
    "println([1] .+ [2,3])","println([1,2] .+ [2,3])","println(identity.((1,2)))",
    "println(identity.(2))","println(eltype(identity.(Int[])))",
    "println(eltype((x->Int).(Int[])))","println(eltype((x->Int).([1])))",
    "println(1 .+ 2)","println(1 .+ 2 .* 3)"
  ],
  finally: [
    "f()=try 1 finally return 2 end\nprintln(f())",
    "f()=try return 1 finally return 2 end\nprintln(f())",
    "f()=try error(\"x\") finally return 3 end\nprintln(f())",
    "f(n)=try error(\"x\") finally return n end\nprintln(f(7))",
    "f(n)=try n+1 finally return n+2 end\nprintln(f(7))",
    "f()=try print(1) finally print(2); return 3 end\nprintln(f())",
    "f()=try print(1);error(\"x\") finally print(2);return 3 end\nprintln(f())",
    "f()=try return (print(1);2) finally return 3 end\nprintln(f())",
    "g()=error(\"x\")\nf()=try g() finally return 2 end\nprintln(f())",
    "f()=try error(\"x\") finally return error(\"y\") end\nprintln(f())"
  ],
  catch: [
    "f()=try 1 catch; 2 end\nprintln(f())",
    "f()=try error(\"x\") catch; 2 end\nprintln(f())",
    "f(n)=try div(3,n) catch; 42 end\nprintln(f(0))",
    "f(n)=try div(3,n) catch; 42 end\nprintln(f(1))",
    "f()=try return 1 catch; return 2 end\nprintln(f())",
    "f()=try return error(\"x\") catch; return 2 end\nprintln(f())",
    "f()=try print(1);error(\"x\") catch; print(2);3 end\nprintln(f())",
    "g()=error(\"x\")\nf()=try g() catch; 2 end\nprintln(f())",
    "f(n)=try NTuple{n,Int};true catch; false end\nprintln(f(0))",
    "f(n)=try NTuple{n,Int};true catch; false end\nprintln(f(-2))"
  ],
  alias: [
    "F{T}=Tuple{T}\nprintln(F{Int}===Tuple{Int})",
    "F{T}=Tuple{T,T}\nprintln(F{Int}===Tuple{Int,Int})",
    "F{T,U}=Tuple{U,T}\nprintln(F{Int,Bool}===Tuple{Bool,Int})",
    "F{T,U}=Tuple{U,T}\nprintln(F{Int,Bool}===Tuple{Int,Bool})",
    "F{N,T}=NTuple{N,T}\nprintln(F{0,Int}===Tuple{})",
    "F{N,T}=NTuple{N,T}\nprintln(F{2,Int}===Tuple{Int,Int})",
    ...[0,1,2].map(n=>"F{N,T,U}=Tuple{NTuple{N,T},U}\nprintln(F{"+n+",Int,Bool}===Tuple{NTuple{"+n+",Int},Bool})"),
    "F{N,T,U}=Tuple{NTuple{N,T},U}\nprintln(F{0,Bool,Int}===Tuple{Tuple{},Bool})"
  ],
  ratio: [
    ...["1//3","0//1","-1//3","1//0","-1//0","(2^53+1)//1","(2^53+3)//1",
      "(2^53+2)//(2^53+1)","(2^53+1)//(2^53+2)","typemax(Int)//3",
      "typemin(Int)//3","3//typemax(Int)"].map(x=>"println(Float64("+x+"))")
  ],
  parent: [
    "struct Any<:Any end", "struct Real<:Real end", "struct X<:X end",
    "struct Int<:Int end", "mutable struct Number<:Number end",
    "struct Number<:Base.Number end", "struct X<:Number end",
    "struct Signed<:Signed end", "struct IO<:IO end",
    "mutable struct Real\nx::Real\nend\nprintln(fieldtype(Real,1)===Real)",
    "struct Integer<:Integer end", "struct Function<:Function end"
  ],
  named: [
    "a=(i=2,)\nprintln(a.i)", "a=(x=2,y=3)\nprintln(a.y-a.x)",
    "a=(x=1,)\nb=(x=2,)\nprintln(a.x+b.x)", "println((i=false,).i)",
    "println((i=1,j=true).j)", "a=(s=\"ok\",)\nprintln(a.s)",
    "a=(f=identity,)\nprintln(a.f(4))", "f(a)=a.x\nprintln(f((x=7,)))",
    "a=(i=1,)\nv=[2,3]\nprintln(v[a.i])",
    "a=(i=1,)\nv=[1,2]\nv[a.i]+=(a=(i=2,);2)\nprintln(v[1])",
    "a=(i=1,)\nv=[1,2]\nv[a.i]+=(a=(i=2,);2)\nprintln(v[2])",
    "i=0\na=(x=(global i+=1),y=(global i+=1))\nprintln(a.x,a.y)"
  ],
  splat: [
    "println(max([1,2]...))", "println(min([1,2]...))",
    "a=[2,1]\nprintln(max(a...))", "a=[2,1]\na[2]=3\nprintln(max(a...))",
    "f(a)=+(a...)\nprintln(f([1,2]))", "f(a,b)=a-b\nprintln(f([1,2]...))",
    "println((1,2)...)","println(max((1,2)...))",
    "a=(1,2)\nprintln(+(a...))","println(identity([7]...))",
    "const a=[1,2]\nf()=max(a...)\nprintln(f())","println(max([1,2,3]...))"
  ],
  update: [
    "a=[1]\na[1]+=2\nprintln(a[1])", "a=[1]\nprintln(a[1]+=2)",
    "a=[1,2]\ni=1\na[i]+=(i=2;4)\nprintln(a[1],a[2])",
    "a=[1]\nb=a\na[1]+=(a=[2];3)\nprintln(b[1])",
    "a=[1]\na[1]+=(a[1]=5;3)\nprintln(a[1])",
    "a=[3]\na[1]-=1\nprintln(a[1])", "a=[3]\na[1]*=4\nprintln(a[1])",
    "a=[2,3]\na[1]+=a[2]\nprintln(a[1])",
    "a=[2,3]\na[1]+=(a[2]+=1)\nprintln(a[1])",
    "a=[1]\ni()=(print(1);1)\na[i()]+=(print(2);3)\nprintln(a[1])"
  ],
  scope: [
    "const Vararg=Tuple\nf(x::Vararg{Int})=1\nf(x)=2\nprintln(f((1,)))",
    "mutable struct Int\nx::Int\nend\nprintln(fieldtype(Int,1)===Int)",
    "struct Number <: Number end",
    "f(var\"#self#\")=var\"#self#\"===f\nprintln(f(1))",
    "f(_)=_",
    "f((x,y),x)=x",
    "const g=typeof\ng()=0\nprintln(g())",
    "const Vararg=Tuple\nf(x::Int...)=length(x)\nprintln(f(1))",
    "f((x,x))=x\nprintln(f((1,2)))",
    "f(x=2)=x\nf()=7\nprintln(f())"
  ],
  struct: [
    "struct A end\nprintln(A() === A())",
    "mutable struct A end\nprintln(A() === A())",
    "struct A\nx\nend\nprintln(A(5).x)",
    "struct A\nx::Int\nend\nprintln(getfield(A(3),:x))",
    "struct A\nx::Int\nend\nprintln(A(2.0).x)",
    "struct Pair2\nx\ny::Int\nend\nprintln(Pair2(2,3).y)",
    "mutable struct A\nx\nend\na=A(1)\na.x=3\nprintln(a.x)",
    "mutable struct A\nx::Int\nend\na=A(1)\nb=a\nb.x=5\nprintln(a.x)",
    "mutable struct A\nx::Int\nend\na=A(1)\nprintln((a.x=2.0,a.x))",
    "mutable struct A\nx::Int\nend\na=A(1)\ny=(a.x=2.0)\nprintln((y,a.x))",
    "struct A\nx\nend\nf(x::A)=x.x\nprintln(f(A(4)))",
    "struct A\nx::Int\nend\nprintln(A(1) === A(1))"
  ],
  type: [
    "f(::Type{Int})=1\nprintln(f(Int))",
    "f(::Type{Bool})=2\nprintln(f(Bool))",
    "f(::Type{Float64})=3\nprintln(f(Float64))",
    "f(t::Type{Int})=t===Int\nprintln(f(Int))",
    "f(x)=0\nf(::Type{Int})=1\nprintln(f(Bool))",
    "f(x)=0\nf(::Type{Int})=1\nprintln(f(Int))",
    "f(::Type{Int},x)=x\nprintln(f(Int,4))",
    "f(::Tuple{Int,Int})=1\nprintln(f((1,2)))",
    "f(x)=0\nf(::Tuple{Type{Int}})=1\nprintln(f((Int,)))",
    "f(::Type{Tuple{Int}})=3\nprintln(f(Tuple{Int}))",
    "f(::Type{T}) where T = 1\nprintln(f(Int))",
    "f(::Type{T}) where {T<:Integer} = 4\nprintln(f(Int))"
  ],
  rest: [
    "f(xs...)=length(xs)\nprintln(f())",
    "f(xs...)=length(xs)\nprintln(f(3))",
    "f(xs...)=xs\nprintln(f(1,2))",
    "f(x,xs...)=x\nprintln(f(2))",
    "f(x,xs...)=xs[1]\nprintln(f(1,2,3))",
    "f(xs::Int...)=1\nprintln(f())",
    "f(xs::Int...)=length(xs)\nprintln(f(1,2))",
    "f(xs::Vararg{Int})=1\nprintln(f(1,2))",
    "f(xs::Vararg{Int,2})=1\nprintln(f(1,2))",
    "f(xs...)=2\nf(x::Int)=1\nprintln(f(4))",
    "f(xs::Int...)=1\nf(xs...)=2\nprintln(f(1))",
    "f(xs::Vararg{T,N}) where {T,N}=N\nprintln(f(1,2))"
  ],
  unpack: [
    "f((x,y))=x\nprintln(f((1,2)))",
    "f((x,y))=x+y\nprintln(f((1,2)))",
    "f((x,y),z)=y+z\nprintln(f((1,2),3))",
    "f((x,y),z=4)=x+z\nprintln(f((1,2)))",
    "x=5\nf((x,y),z=x)=z\nprintln(f((1,2)))",
    "y=6\nf((x,y),z=y)=z\nprintln(f((1,2)))",
    "x=3\nf((x,y),z=x+1)=z\nprintln(f((1,2)))",
    "x=4\nf((x,y),z=x)=z\nprintln(f((1,2),9))",
    "f((x,y),(a,b))=x+b\nprintln(f((1,2),(3,4)))",
    "f((x,y)=(1,2))=y\nprintln(f())",
    "f(a,(x,y),z=a)=z\nprintln(f(8,(1,2)))",
    "function f((x,y))\nx*y\nend\nprintln(f((2,3)))"
  ],
  vector: [
    "println([7])", "println([2,3])", "println([1,2,3])",
    "a=[2,3]\nprintln(a[2])", "a=[5]\na[1]=9\nprintln(a)",
    "a=[3,8]\na[2],a[1]=a\nprintln(a)",
    "f(vect) = [vect,2]\nprintln(f(4))",
    "x=0\nprintln([(x+=1)+0,(x+=1)+0])",
    "println(length([]))", "println([1,2.0])",
    "a=[1,2]\nb=a\nb[2]=3\nprintln(a)",
    "println([1,2] === [1,2])"
  ],
  tuple: [
    "println((1.0,))", "println((0.0,-0.0))", "println((0.1,1.5))",
    "println((1.0,2.0,3.0))", "println((1.0,Inf,NaN))",
    "println((false * Inf,0 * Inf))", "println((div(1.0,0.2),1.0/0.2))",
    "println((1,2,3))", "println((true,false,true))","println((1,))",
    "println((1.0,2))", "println((true,1.0))"
  ],
  method: [
    "f(x=3)=x\nprintln(f())", "f(x=3)=x\nprintln(f(9))",
    "f(x,y=2)=x+y\nprintln(f(4))", "f(x=2,y=x)=y\nprintln(f())",
    "f(x=2,y=x+1)=y\nprintln(f(4))", "f(x=1,y=2,z=x+y)=z\nprintln(f())",
    "f(x::Int=4)=x\nprintln(f())", "f(x=1)=x\nf(x::Int)=8\nprintln(f())",
    "f(x=1,y=3)=y\nf(x::Int)=4\nprintln(f())",
    "f(x=1,y=x)=y\nf(x::Int)=4\nprintln(f())",
    "f(x=1,y=x)=y\nf(x::Int)=4\nprintln(f(2))",
    "f(x=1,y=x)=y\nf(x::Int,y::Int)=5\nprintln(f())"
  ]
};
const main = process.env.MAIN!;
const dest = join(process.env.EVAL_WORK!,process.argv[2] || "cases");
mkdirSync(dest,{recursive:true});
const files = readFileSync(join(import.meta.dir,"lot.txt"),"utf8").trim().split("\n")
  .map((p,i)=>({slug:"lot"+(i+1),file:join(main,p)}));
const focus=process.argv[2]==="focus";
const requested=new Set(process.argv.slice(3));
if (process.argv[2]) files.length=0;
for (const [group,programs] of Object.entries(groups)) {
  if (process.argv[2] ? !focus && !requested.has(group) : !["vector","tuple","method"].includes(group)) continue;
  programs.forEach((program,i)=>{
    const slug=group+(i+1), file=join(dest,slug+".jl");
    if (focus && !requested.delete(slug)) return;
    writeFileSync(file,program+"\n");
    files.push({slug,file});
  });
}
if (focus && requested.size) throw Error("Unknown cases "+[...requested]);
writeFileSync(join(dest,"files.json"),JSON.stringify(files,null,2)+"\n");
