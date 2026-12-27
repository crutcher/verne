// Generate workers from the roots and the feature frontier. Reach a
// callee at a concrete type before emitting code for it.
import {mkdirSync,writeFileSync,readFileSync} from "node:fs"
import {T,j,head,nat,bool,list,option,unit,tail,reach,un,raw} from "../../same-state/gen/core"
import {imports, mods} from "../../same-state/gen/types"
import {supported,base,judge,effect,rt} from "./data"
import {make, Job, stop, short, state, val, ref, argName} from "./terms"
import {Lower} from "./lower"
import {operations,conversions,unary} from "./operation"
import {emitWords,nextWords} from "./words"
import {coverage} from "./coverage"
import {others} from "./other"
import {support,selected} from "./dispatch"

const home=process.env.EMIT_TO??import.meta.dir+"/.."
const initial=`
Maps.side Maps.side_nat Maps.get Maps.put Maps.same_ref
Lists.nth Lists.at1 Lists.or_else Lists.len Lists.all_of Lists.set Lists.set1 Lists.join Lists.each Lists.from Lists.upto
Step.move Step.is_main Step.task_ends Step.settled Step.with_record Step.with_thread Step.outcome Step.after Step.left_frame
Step.running Step.attempt Step.complete Step.handler Step.restore Step.leave_scope Fields.set_scope Fields.current_scope Fields.scope_index
Known.Int16 Tasks.unbound Verbs.FLOOR Verbs.issue Verbs.offered Verbs.site Memory.flat_all Memory.deep Memory.deep_all Memory.digits
Calls.prepared Calls.numeric_operand Calls.parameters Choice.is_yes Choice.joined Choice.news_fit Choice.stands_once Choice.ours_below
Step.delivered Step.here Step.does Step.does_statement Step.done Step.operand Step.next_of Step.put_value
Step.evaluated Step.with_top Step.left_behind Step.forgotten Step.oldest Step.scope_of
Types.typeof Types.looked_up Types.pack Types.decl
Known.Symbol Known.Tuple′ Known.Bool Known.UInt64 Known.Int64 Known.Nothing Rows.unit Rows.int Rows.bool Rows.svec Rows.tuple_of
TypeRows.tuple_row Calls.builtin_of Calls.builtin Calls.run_call Calls.wants Names.arity Intrinsics.intrinsic_of
TypeRows.typeof_row TypeRows.ifelse_row Types.alike
Verbs.find_cell Verbs.find_head Verbs.head_of Verbs.obj_set Verbs.next_name Verbs.maker Verbs.nobody
Verbs.cell Verbs.write Verbs.new Verbs.head Verbs.whose Verbs.starts Verbs.defines Verbs.definitions
Verbs.with_new Verbs.with_task Verbs.with_maker Verbs.with_defs Verbs.more Verbs.stored Verbs.stretched
Verbs.span Verbs.address Verbs.fits Verbs.one_more Verbs.STRETCH Verbs.TOP Verbs.LEAST Verbs.share
Verbs.child_of Verbs.parent_of Verbs.find_holder Verbs.holder Verbs.holds Verbs.or_this
Calls.foreign Intrinsics.intrinsic Known.Task Known.String Known.WeakRef Known.add_weak
Calls.dispatch Calls.entered Calls.frame_of Calls.arranged Calls.padded Calls.tidied
Choice.choose Choice.candidates Choice.picked Choice.PATIENCE Choice.removed Choice.among Choice.not_abstract
Choice.first_in Choice.other_function Choice.another Choice.fit Choice.fitting Choice.is_any Choice.yes Choice.mentions
Choice.is_bound Choice.found Choice.is_kind Rows.in_table
Known.Any Known.DataType Known.UnionAll Known.Union Known.TypeofBottom Known.TypeEq Known.TypeEgal
Types.has_ty Types.same_ty Types.same_val Types.any_free Types.any_free_in Types.any_free_val Types.unbound Types.var_ref
Choice.fit_closed Choice.unknown Choice.tight Choice.tights Choice.below_by Choice.below_named Choice.tuples
Choice.open_still Choice.is_bottom Types.upper Types.lower Types.given
Written.written_ty Written.written_val Written.written_vals Written.written_place Written.written_ref Written.written_text Written.binder
Lists.same Step.branch Step.entered Step.unwound
Globals.own Globals.a_meaning Globals.resolve Globals.read_global Globals.meaning Globals.read_late Globals.later
Globals.undefined_name Globals.PASSED_ON Known.Module Known.UndefVarError Step.operands Step.called Step.defined
Step.is_there Step.is_open Step.settled_static
Globals.if_unknown Globals.from_used Globals.used_by Globals.agreed Globals.exported Globals.is_nowhere Globals.same_meaning
Globals.defined_with Globals.is_defined Globals.local_binding State.ELSEWHERE State.NOWHERE
Choice.and_then Choice.or_try Choice.or_unclear Choice.all_below Choice.counted Choice.longer
Choice.below_bound Choice.changed Choice.closing Choice.contained Choice.crooked Choice.each_way Choice.equal_by Choice.equal_var
Bytes.cut Bytes.shifted TypeRows.comes_before TypeRows.rank
Choice.below_each Memory.bitcast_row Memory.primitive_bits Memory.as_word Memory.pointed Bytes.is_pointer
Calls.as_declared Outside.outside Outside.asking Outside.answer_number Outside.same_request Runtime.runtime Runtime.bytes_at Runtime.first_byte
Choice.simply_below Choice.lowers Choice.uppers Choice.roof Step.c_arguments Step.slot_name
TypeRows.field_made TypeRows.can_be_made TypeRows.param_made TypeRows.params_made TypeRows.within_all TypeRows.is_count
TypeRows.applied_later TypeRows.with_other_names TypeRows.OTHER_NAME Types.var_name Fields.datatype_field Fields.super_field
Choice.fits_pin Choice.from_outside Choice.given_as Choice.if_so Choice.in_bounds Choice.is_sure Choice.kinds_fit Choice.meant
Choice.none_depends Choice.open_lengths Choice.or_fit Choice.or_doubtful Choice.stays_within Choice.sure_if Choice.up_to_bounds
Choice.apart Choice.aside Choice.below_var Choice.equal_open Choice.is_member Choice.mentions_val Choice.same_param Choice.is_below
Choice.below_fixed Choice.all_same Choice.as_kind Choice.verdict Choice.all_equal Choice.any_length Choice.ANY_LENGTH
Choice.is_noted Choice.reaches Choice.reaches_val
Choice.one_of_them Choice.within_kinds Choice.is_one_of Choice.many_below Choice.all_equal_to
Types.isa_type Types.kind_of Types.is_named Types.params Types.is_vararg Types.wrapper Types.is_free
Choice.any_holds Choice.may_hold Choice.leaf Choice.leaves Choice.straight Choice.with_low
Choice.is_type_type Known.AnyType Types.open_ty
Choice.renamed Choice.topmost Choice.leaf_or_var Choice.called Choice.whole Choice.wholes Choice.reaches_one Choice.alternative_vals Choice.product Choice.ANY_TYPE Choice.is_under Choice.is_low
Choice.winner Choice.beats Choice.beats_others
Choice.below_open Choice.new_name Choice.either Choice.alternatives
Choice.both_ways Globals.getglobal_row TypeRows.sizeof_row TypeRows.size_of_type
Choice.below_arms Choice.arms Choice.loose Choice.bounds_one Choice.bound_ones Choice.below_every Choice.is_one Choice.ONE_TYPE Choice.looses
Step.in_this_call Step.values_of Step.spot_of
Step.made_new Fields.new_row Fields.all_fit Fields.completed Types.is_mutable Types.pack_cells
TypeRows.subtype_row TypeRows.TYPE TypeRows.THE Rows.new_text Rows.letter_cells Known.TypeError Known.UInt8 Known.SimpleVector
Code.all_args Code.arg_of Code.args_of Code.body_of Code.expression Code.expression_rhs Code.expression_stmt Code.field_of
Code.first_number Code.head_from Code.items Code.items_from Code.named_global Code.names_of Code.no_meaning Code.number_of
Code.return_of Code.rhs_of Code.stmt_of Code.stmts_of Code.value_from Code.values Code.branch_of Code.only_one Code.static_from
Known.Argument Known.CodeInfo Known.EnterNode Known.Expr Known.GlobalRef Known.GotoIfNot Known.GotoNode Known.LineNumberNode
Known.NewvarNode Known.ReturnNode Known.SlotNumber Known.SSAValue Known.QuoteNode Known.NamedTuple′
Memory.read_cells Types.field_names Types.field_types Types.symbols Types.place_of Types.as_params Types.declared_types Types.types_given Types.late_types
Known.BoundsError Rows.out_of_bounds TypeRows.at_place TypeRows.fieldtype_in TypeRows.fieldtype_row TypeRows.last_vararg TypeRows.own_field
Types.super_of Types.late_super Types.put_ty Types.put_var Types.put_val Types.put_vals Types.bind Types.put_place
Types.spread Types.both Types.drop Types.ty_of_val Types.stands_for Types.copies Types.union_of Types.no_repeats Types.members
Known.IntrinsicFunction Names.intrinsics Names.operands Calls.run_intrinsic
Types.isa_type TypeRows.isa_row TypeRows.is_type TypeRows.the_type Rows.settle TypeRows.typeassert_row
Intrinsics.two_values Intrinsics.on_two Intrinsics.is_shift Intrinsics.width Intrinsics.bits_of Intrinsics.is_primitive Intrinsics.as_bits
Intrinsics.one_value Intrinsics.on_one Intrinsics.DIVIDE Known.DivideError
Layout.concrete Layout.concretes
Memory.egal Memory.egal_all
TypeRows.apply_type_row TypeRows.tuple_params TypeRows.fit_param TypeRows.no_more TypeRows.is_empty_type TypeRows.is_vararg Types.tys_of
TypeRows.applied TypeRows.applied_from TypeRows.tidy TypeRows.tidy_val TypeRows.tidy_all TypeRows.pair_fits TypeRows.unfit TypeRows.within TypeRows.fit_params
TypeRows.names_own TypeRows.is_whole TypeRows.counts_in TypeRows.counts_in_params TypeRows.body_of_all
Fields.getfield_row Fields.field_of Fields.order_after Fields.getfield_at Fields.is_empty Fields.part Fields.index Fields.is_index Types.unpack
TypeRows.unwrapped Known.FieldError Rows.type_error
`
const allow=new Set([...initial.trim().split(/\s+/), ...support].map(j))
const startup=`
Run.booted Run.booted_with Run.LOW Run.HIGH Tasks.new_cells Tasks.first_values Tasks.found_value Tasks.or_nothing Tasks.task_cells
Layout.pointer Layout.up_to Layout.aligned Layout.natural_align Layout.placed Layout.widest Layout.any_pointers
Layout.struct_layout Layout.largest Layout.all_plain Layout.union_layout Layout.by_kind Layout.every_one Layout.lay_named
Layout.lay Layout.layout_of Layout.DEEP Layout.is_kind Layout.concrete Layout.concretes
Bytes.fresh Bytes.of_number Bytes.of_number_in Bytes.fields_of Bytes.is_pointer
Known.Ptr′ Known.LLVMPtr′ Known.Cstring Known.Cwstring
`
for(const k of startup.trim().split(/\s+/))allow.add(j(k))
const cases=new Set([...operations,...conversions,...unary,...selected,"sizeof","getglobal","have_fma","cpu_supports"].map(x=>j("Names."+x)))
function active(k:string,c:string){
    if(k==j("TypeRows.can_be_made")&&c==j("State.every"))return false
    if(k==j("TypeRows.names_own")&&c.startsWith('"julia.State.')&&!["every","named","typ","bits","sym"].includes(tail(c)))return false
    if([j("Runtime.runtime"),j("Outside.outside")].includes(k)&&c.startsWith('"julia.Names.'))return ["jl_fs_write","jl_symbol_n"].includes(tail(c))
    if(k==j("TypeRows.size_of_type")&&c.startsWith('"julia.State.')&&tail(c)!="primitive")return false
    if(k==j("TypeRows.sizeof_row")&&c.startsWith('"julia.State.')&&!["typ","named","bits","sym","def","ref","struct"].includes(tail(c)))return false
    if(k==j("TypeRows.pair_fits")&&c.startsWith('"julia.State.')&&!["type","bottom","named","more","empty","typ"].includes(tail(c)))return false
    if(k==j("TypeRows.counts_in")&&c.startsWith('"julia.State.')&&!["type","typ","named","var","bottom","empty","more","every","union","vararg","varargs","only","tvar","bits","sym"].includes(tail(c)))return false
    if(k==j("TypeRows.within")&&c.startsWith('"julia.State.')&&!["typ","bits","bottom","sym","struct"].includes(tail(c)))return false
    if(k==j("Calls.builtin")&&c.startsWith('"julia.State.')&&!["struct","bits","typ","ref"].includes(tail(c)))return false
    if(k==j("Bytes.of_number_in")&&c==j("State.plain"))return false
    if(k==j("TypeRows.fieldtype_in")&&c.startsWith('"julia.State.')&&!["named","empty","more","typ","type"].includes(tail(c)))return false
    if(k==j("TypeRows.own_field")&&c.startsWith('"julia.State.')&&!["bits","typ","sym"].includes(tail(c)))return false
    if(k==j("TypeRows.apply_type_row")&&c.startsWith('"julia.State.')&&!["typ","named","every"].includes(tail(c)))return false
    if(k==j("Choice.fits_pin")&&c.startsWith('"julia.State.')&&!["typ","bits","sym"].includes(tail(c)))return false
    if(k==j("Choice.straight")&&c.startsWith('"julia.State.')&&!["named","var","only"].includes(tail(c)))return false
    if(k==j("Choice.below_bound")&&c.startsWith('"julia.State.')&&!["named","var","typ","union","bottom","every","type","only"].includes(tail(c)))return false
    if(k==j("Choice.in_bounds")&&c.startsWith('"julia.State.')&&!["typ","var","named","type","sym","bits"].includes(tail(c)))return false
    if(k==j("Choice.all_equal")&&c.startsWith('"julia.State.')&&!["named","typ","type","bits","sym","var"].includes(tail(c)))return false
    if(k==j("Choice.equal_by")&&c.startsWith('"julia.State.')&&!["named","typ","type","var","union","every","bottom","bits","sym"].includes(tail(c)))return false
    if(c.startsWith('"julia.Names.'))return cases.has(c)
    if(k==j("Choice.fit")&&![j("State.named"),j("State.every")].includes(c))return false
    if(k==j("Choice.tuples")&&c.startsWith('"julia.State.')&&!["named","typ","type","var","vararg","only","every","union","varargs"].includes(tail(c)))return false
    if(k==j("Choice.below_by")&&c.startsWith('"julia.State.')&&!["named","typ","type","var","only","every","union","bottom"].includes(tail(c)))return false
    if(k==j("Choice.open_still")&&c.startsWith('"julia.State.')&&!["named","typ","type","var","only","every","union","bottom"].includes(tail(c)))return false
    return true
}
const jobs=new Map<string,Job>()
function add(job:Job){
    if(!allow.has(job.k)&&!job.id.startsWith("Ask_")&&job.id!="Judge_sub")stop(short(job.k))
    if(!jobs.has(job.id))jobs.set(job.id,job)
    return job.id
}
const roots=process.argv.slice(2)
for(const k of roots.length?roots:["Step.move","Verbs.issue","Calls.foreign","Intrinsics.intrinsic","Verbs.cell","Verbs.write","Verbs.head","Verbs.new","Verbs.whose","Verbs.starts","Verbs.defines","Verbs.definitions"])add(make(j(k)))
const results:Lower[]=[], lines:string[]=[]
function generate(){
for(const job of jobs.values()){
    if(results.some(g=>g.job.id==job.id))continue
    const g=new Lower(job,add,active)
    try{
        const line=g.write()
        for(const id of g.uses)if(!line.includes(id+"(depth -"))g.uses.delete(id)
        lines.push(line)
        results.push(g)
        console.log(job.id,line.split("\n").length,...g.missed)
    }catch(e){console.error(job.id);throw e}
}
}
generate()
const moveIds=new Set([...jobs.keys()])
if(!roots.length){
    add(make(j("Run.booted")))
    generate()
}
function recursive(g:Lower){
    const seen=new Set<string>(),todo=[...g.uses]
    while(todo.length){
        const id=todo.pop()!
        if(id==g.job.id)return true
        if(seen.has(id))continue
        seen.add(id)
        todo.push(...(results.find(x=>x.job.id==id)?.uses??[]))
    }
    return false
}

// Each lower layer also gets the concrete list and map instances it uses.
const owners=new Map<string,string>()
const byId=new Map(results.map((g,i)=>[g.job.id,{g,code:lines[i]}]))
function library(cr:string,roots:RegExp,extra=false){
    function collect(id:string){
        if(owners.has(id))return
        owners.set(id,cr)
        for(const dep of byId.get(id)!.g.uses)collect(dep)
    }
    for(const g of results)if((extra||cr=="startup"||moveIds.has(g.job.id))&&roots.test(g.job.id))collect(g.job.id)
    const group=results.filter(g=>owners.get(g.job.id)==cr).sort((a,b)=>a.job.id<b.job.id?-1:1)
    const lines=group.map(g=>byId.get(g.job.id)!.code)
    const deps=new Set(group.flatMap(g=>[...g.uses].map(id=>owners.get(id)!)))
    deps.delete(cr)
    if(extra){
        if(!group.length)return
        for(const part of ["src","proofs"])mkdirSync(home+"/"+cr+"/"+part,{recursive:true})
        if(lines.some(x=>x.includes("digits::")))deps.add("digits")
        if(lines.some(x=>x.includes("literals::")))deps.add("literals")
        deps.add("data")
        deps.add("storage")
        const root="//docs/frontier/rfc02/all-by-script"
        writeFileSync(home+"/"+cr+"/BUILD.bazel",`load("@rattle//bazel:rules.bzl", "rattle_library")

rattle_library(
    name = "${cr}",
    logic = "//docs/frontier/rfc02/stackless:logic",
    visibility = ["${root}:__subpackages__"],
    deps = [
${[...deps].sort().map(d=>'        "'+root+'/'+d+'",').join("\n")}
        "@rattle//library/std",
    ],
)
`)
        writeFileSync(home+"/"+cr+"/proofs/Lib.antt",readFileSync(import.meta.dir+"/Extra.antt"))
        for(const d of ["storage","data","digits","literals"])if(!group.some(g=>[...g.uses].some(id=>owners.get(id)==d)))deps.delete(d)
    }
    const types=[...supported].filter(k=>k!=option).map(base).filter(x=>lines.some(l=>l.includes(x)))
    const hdr=`#![targets("x86_64-linux")]
#![total]
#![never_panics]

//! Generated by gen/generate.ts. A refusal leaves all inputs untouched.
use std::rc::Rc;
use data::{${types.join(", ")}};
${[...deps].sort().map(x=>"use "+x+"::*;").join("\n")}
${imports().split("\n").sort().filter(x=>lines.some(l=>l.includes(x.split(" ").at(-1)!+"."))).map(x=>"ghost { "+x+" };").join("\n")}`
    writeFileSync(home+"/"+cr+"/src/lib.rt",[hdr,...lines].join("\n\n")+"\n")
    const measures=group.filter(recursive).map(({job:j})=>
        "abbrev pub "+j.id+"-size {𝓁} : g."+j.id+"-size-type {𝓁}\n"+j.id+"-size n"+" _".repeat(j.inputs.length)+" = n")
    writeFileSync(home+"/"+cr+"/proofs/Invariants.antt",`from RattleGenerated.Prelude use ThisTarget
mod invariants ⦃this_target : ThisTarget⦄ where
use Rattle.${cr}.crate.given as g

${measures.join("\n\n")}
`)
    console.log(cr,group.length,"workers",measures.length,"recursive",...deps)
}
library("trees",/^(Maps_|Types_|Known_|Written_|Lists_|Rows_(unit|int|svec|bool|tuple_of)$)/)
library("search",/^(Choice|Ask)_/)
library("storage",/^Verbs_/)
library("numbers",/^(Intrinsics|Names)_/)
library("reader",/^(Code|Memory)_/)
library("relations",/^(Judge|Fields|TypeRows|Rows)_/)
library("work",/./)
library("startup",/./)
emitWords(home)
if(!roots.length&&!process.env.ONLY_MOVE){
    nextWords("literals")
    for(const [id,row] of others(byId,active)){
        byId.set(id,row)
        results.push(row.g)
        lines.push(row.code)
    }
    library("properties",/^(Layout|Types|Known|Bytes|Bits|Characters|Unicode|Flags|Hash)_/,true)
    library("specificity",/^(Choice|Specific|Record)_/,true)
    library("objects",/^(Fields|Memory|Orders|Swaps)_/,true)
    library("declarations",/^(Define|Bindings|Globals)_/,true)
    library("reflection",/^(TypeRows|Code)_/,true)
    library("services",/./,true)
    mkdirSync(home+"/literals/src",{recursive:true})
    emitWords(home)
}
if(!roots.length)coverage(home,results.map((g,i)=>({k:g.job.k,id:g.job.id,body:lines[i]})))
