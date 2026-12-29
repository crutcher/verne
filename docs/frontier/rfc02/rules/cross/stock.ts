// Each entry describes a small calculation on an integer. The hole is
// evaluated once, in the position under test. The result is an integer
// observation that can in turn fill any other hole. Keep the input small
// when it determines a size or index. Helpers live in the case's module.
type Cell={slug:string, expr:string, setup:string, priority:number};
export const stock:Cell[]=[];
function cell(slug:string,expr:string,setup="",priority=1){
  if(expr.split("@@").length!==2) throw Error(slug);
  stock.push({slug,expr,setup,priority});
}
cell("default_skips_method","let; f(x=@@, y=x)=y; f(x::Int)=99; f(); end","",3);
cell("default_unpacked_name","let name=@@; g((name,y), z=name)=z; g((31,32)); end");
cell("tuple_of_a_type","let T=isodd(@@) ? Int : Float64; Int(on_type(T)) + Int(typeof((T,)) <: Tuple{Type{T}}); end",
  "on_type(::Type{Int})=true\non_type(::Type)=false");
cell("splat_constant_array","let; vals[1]=-1; old=max(vals...); vals[1]=@@; max(vals...)-old; end",
  "const vals = [-1,-2]",2);
cell("literal_power","Pow(@@)^2","struct Pow; n::Int; end\nBase.literal_pow(::typeof(^), p::Pow, ::Val{2})=p.n\nBase.:^(p::Pow, n::Int)=-p.n",2);
cell("chain_order","Int(0 <= @@ < 4)","",4);
cell("property_before_keyword","let a=(f=string,); length(a.f(@@; base=(a=(f=repr,); 2))); end","",3);
cell("update_index_once","let a=(i=1,), v=[1,2]; v[a.i] += (a=(i=2,); @@); v[1]-v[2]; end","",4);
cell("right_side_first","let x=4; x,y=@@,x; x-y; end","",4);
cell("store_order","let a=[0], b=[0]; t=a; t[1]=(t=b; @@); b[1]-a[1]; end","",4);
cell("unpacking_value","let x=(@@,0); z=(x,y)=x; first(z); end","",2);
cell("swap_elements","let a=[@@,4]; a[2],a[1]=a; a[2]; end","",2);
cell("field_assignment_value","let b=Box(0); y=(b.x=Float64(@@)); b.x+Int(y isa Float64); end",
  "mutable struct Box; x::Int; end",3);
cell("typed_variable_convert","let; x::UnitBox=UnitBox(@@); x.n; end",
  'struct UnitBox; n::Int; end\nBase.convert(::Type{UnitBox}, d::UnitBox)=error("unexpected conversion")',3);
cell("repeated_index_update","let x=[1]; x[[1,1]] .+= @@; x[1]; end","",4);
cell("function_in_skipped_loop","let b=@@; while b!=b; never()=1; end; b+Int(@isdefined(never)); end");
cell("outer_keeps_assignment","let i=0; for outer i in (@@,), j in 1:2; i+=1; end; i; end","",3);
cell("closures_share_outer","let; local x; fs=Any[]; for k in (1,@@); x=k; push!(fs,()->x); end; fs[1](); end","",3);
cell("return_in_finally",'(()->begin try; error("lost"); finally; return @@; end; end)()',"",4);
cell("catch_negative_length","let n=-1-mod(@@,2); try; NTuple{n,Int}; 0; catch; -n; end; end");
cell("div_and_slash","Int(div(6.0 + mod(@@,3),0.1))");
cell("length_wraps","length(typemin(Int):(typemax(Int)-mod(@@,3)))");
cell("sum_grouping","round(Int,10*sum(fill(0.1,30+mod(@@,3))))");
cell("fraction_to_float","let n=2^53+1; Int(Float64((n+mod(@@,3))//n)>1.0); end");
cell("false_times_infinity","Int(signbit(false * (isodd(@@) ? -Inf : Inf)))");
cell("tuple_of_unions","let U=Union{Int8,Int16,Int32}, x=(Int8(1),Int16(1),Int32(@@)); Int(x isa Tuple{U,U,U})+Int(Tuple{U,U,U}<:Cover); end",
  "const A=Union{Int8,Int16}\nconst B=Union{Int8,Int32}\nconst C=Union{Int16,Int32}\nconst Cover=Union{Tuple{A,A,A},Tuple{B,B,B},Tuple{C,C,C}}");
cell("empty_broadcast_type","let v=typeof(@@)[]; Int(eltype(typeof.(v)) === DataType); end");
cell("parameter_without_value","Int(hasparam(isodd(@@) ? () : (1,)))","hasparam(::Tuple{Vararg{T}}) where T = @isdefined(T)");
cell("datatype_method","which_type(isodd(@@) ? Int : Float64)","which_type(::Type{T}) where T=1\nwhich_type(::DataType)=2\nwhich_type(::Type{T}) where {T<:Integer}=3");
cell("alias_zero_length","Int(Alias{0,Int,Val{@@}} === Tuple{Tuple{},Int})","Alias{N,T,U}=Tuple{NTuple{N,T},U}",3);

cell("integer_to_float","Int(Float64(2^54 + @@))-2^54");
cell("keep_iterable","let xs=(1,@@), r=0; for x in xs; r+=x; xs=(); end; r; end","",3);
cell("keyword_type_errors","try; key(1.5; y=@@); 0; catch e; Int(e isa TypeError); end",
  "key(x::T; y::T=1) where T=y",3);
cell("local_type_each_time","let T=Int; z::T=1; T=Float64; z=@@; Int(z)+Int(z isa Float64); end","",3);
cell("skip_keeps_indices","let s=skipmissing([missing @@]); first(eachindex(s))+first(s); end","",2);
cell("comprehension_of_vectors","only(only([[@@] for i in 1:1]))","",3);
cell("mixed_arguments","mixed(1,a=@@,(3,)...; (b=4,)...)","mixed(x,y;a,b)=x+y+a+b",4);
cell("unselected_branch","(false ? (1,)[2] : @@)","",3);
cell("promotion_to_any",'try; promote(@@,"x"); 0; catch; Int(promote_type(Int,String)===Any); end');
cell("unsafe_trunc_nan","Int(unsafe_trunc(Int,NaN + Float64(@@)) isa Int)");
cell("space_after_sign",'Int(parse(Int8,string("- 0x",mod(@@,10))))');
cell("string_macro_suffix",'(@@ + suffix""2)',"macro suffix_str(s, flag); Int(flag isa Number); end");
cell("sum_missing","let a=[@@,missing]; sum(skipmissing(a))+Int(ismissing(sum(a))); end","",2);
cell("lower_bound_unbound","Int(bound(isodd(@@) ? 1 : 1.0))","bound(x::T) where {T>:Int} = @isdefined(T)");
cell("type_in_value_tuple","let p=isodd(@@) ? Int : 1; try; Val{(p,)}; 1; catch e; Int(!(e isa TypeError)); end; end");
cell("return_skips_else","(()->begin try; return @@; catch; return -1; else; return -2; end; end)()","",4);
cell("mask_shape","length([1 2; 3 4][[isodd(@@),false],1:1])");
cell("two_writes_one_index","let v=[0]; v[[1,1]]=[2,@@]; v[1]; end","",3);
cell("empty_enumerate","last(enumerate(1:(-abs(@@))))[2]");
cell("stack_columns","stack([(1,@@),(3,4)])[2,1]","",2);
cell("zip_leaves_next","let s=Iterators.Stateful((@@,2)); iterate(zip(s,1:0)); first(s); end","",2);
cell("divide_after_widening","div(typemin(Int8), -1-mod(@@,3))");
cell("one_abstract_type","Int(one(Real)*@@)");
cell("tuple_and_vector","let T=isodd(@@) ? Int : Real; Int(Tuple{T}<:Tuple{Real})+Int(Vector{T}<:Vector{Real}); end");
cell("descending_slice","[1,@@,3][3:-1:1][2]","",2);
cell("nextind_past_end",'nextind("α",1,2+mod(@@,4))');
cell("bigint_tuple_identity","let n=@@; Int((big(n),)===(big(n),)); end");
cell("semicolon_shadow","let vcat=+; [1; @@][2]; end","",2);
cell("cycle_once","sum(Iterators.cycle(Iterators.Stateful((1,@@)),2))","",2);
cell("write_after_growth","let a=[1 2], v=reshape(a,2); v[1]=@@; push!(v,3); v[1]=4; a[1]; end","",3);

export type Trial={a:string,b:string,id:string,law:string,body:string};
const law="Moving one demanded operand into a temporary preserves the answer and evaluates it once.";
export function compositions():Trial[]{
  const cases:Trial[]=[];
  for(const [i,left] of stock.entries()) for(const [j,right] of stock.entries()){
    if(i>=j) continue;
    // Prefer an assignment, default or control-flow context over a
    // plain arithmetic argument. Alternate direction in a tie.
    const [p,q]=left.priority<right.priority || (left.priority===right.priority && (i+j)%2)
      ? [left,right] : [right,left];
    const operand=p.expr.replace("@@","3");
    const inline=q.expr.replace("@@","(hits[]+=1; produce())");
    const saved=q.expr.replace("@@","tmp");
    cases.push({a:p.slug,b:q.slug,id:"save_"+p.slug+"__"+q.slug,law,
      body:[p.setup,q.setup,
        "produce()=("+operand+")",
        "direct(hits)=("+inline+")",
        "stored()=let tmp=produce(); "+saved+"; end",
        "hits=Ref(0)",
        "((direct(hits),hits[]),(stored(),1))"].filter(Boolean).join("\n")});
  }
  return cases;
}
