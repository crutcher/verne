// Construct source and its projection together. Only the driver predicts outcomes.
import { posix } from "node:path";
export type E = { jl: string, term: string };
type FileSet = Record<string, E[]>;
// The edition is that of the module around the first file: 13 for 1.13, 14 for 1.14.
export type Program = { family: string, root: E[], files: FileSet, edition?: number };
const cases: Program[] = [];
export const expr = (jl: string, term: string): E => ({ jl, term });
export const source = (es: E[]) => es.map(e => e.jl).join("\n");
// With PADDED, one `0` stands at the front of each `toplevel` that a macro returns, and nowhere else. The terms stay the same. It means nothing,
// but it is then the `0` that rc2 expands in the world from before the macro ran, and no other statement: the test for number 8 of DEPARTURES.md.
const padded = (es: E[]): E[] => process.env.PADDED ? [expr("0", ""), ...es] : es;
const terms = (es: E[]) => es.length ? "[ " + es.map(e => e.term).join(", ") + " ]" : "[]";
export const seq = (es: E[]) => "(seq " + terms(es) + ")";
const names = ["", "include", "eval", "Core", "Base", "@eval", "__init__", "", "K", "alias", "@pick", "X", "Y", "@change"];
/** How a number of the definition's is spelled here */
export const spelled = (n: number) => modules.get(n) ?? new Map([[14,"@emit"],[15,"transform"],[17,"@missing"],[18,"@inbounds"]]).get(n) ?? names[n];
export const file = (n: number) => posix.basename(paths[n]);
const modules = new Map([[20,"M"], [30,"A"], [40,"B"], [50,"C"]]);
const paths = ["", "part.jl", "sub/part.jl", "leaf.jl", "../leaf.jl", "tail.jl"];
export const unit = (es: E[], m = 20, std = true) =>
    expr((std ? "" : "bare") + "module " + modules.get(m) + "\n" + source(es) + "\nend",
        "unit " + std + " " + m + " " + seq(es));
export const say = (n: number) => expr("println(" + n + ")", "say " + n);
export const put = (n: number, k = 8) => expr("const " + names[k] + " = " + n, "define " + k + " (num " + n + ")");
export const see = (m = 0, k = 8) => expr("println(" + (m ? modules.get(m) + "." : "") + names[k] + ")", "see " + m + " " + k);
export const fail = expr('error("stop")', 'fail');
export const block = (es: E[]) => expr("begin\n" + source(es) + "\nend", "block " + seq(es));
export const scope = (es: E[], n = 0) => expr("let" + (n ? " K = " + n : "") + "\n" + source(es) + "\nend", "scope " + n + " " + seq(es));
export const alias = expr("const alias = include", "alias 9 1");
export const load = (k = 1, path = 1, t = 0, m = 0) => {
    const args = [];
    if (t) args.push("transform");
    if (!k) args.push(modules.get(m || 20));
    args.push(JSON.stringify(paths[path]));
    return expr((k ? names[k] : "Base.include") + "(" + args.join(", ") + ")", ["load", k, m, path, t].join(" "));
};
export const evaluate = (k: number, e: E, m = 0) => {
    const target = m ? modules.get(m) : "M";
    const jl = k === 5 ? "@eval " + (m ? target + " " : "") + e.jl
        : (k ? "eval(" : "Core.eval(" + target + ", ") + ":(" + e.jl + "))";
    return expr(jl, [k === 5 ? "at" : "evaluate", k, m, "(" + e.term + ")"].join(" "));
};
function add(family: string, root: E[], files: FileSet = {}) { cases.push({family, root, files}); }

// The same constant changes in a file, eval or @eval. Watch it inside and outside.
for (const k of [1, 9, 0, 2, 3, 5]) for (const wrap of [block, scope]) {
    const operation = [1, 9, 0].includes(k) ? load(k) : evaluate(k === 3 ? 0 : k, put(2));
    const body = [put(1), ...(k === 9 ? [alias] : []), wrap([operation, see()]), see()];
    add("views", [unit(body)], [1, 9, 0].includes(k) ? { "part.jl": [say(51), put(2)] } : {});
}

export const pick = expr("macro pick()\n    :(println($K))\nend", "define 10 (macro false nil (capture 8))");
export const call = expr("@pick", "invoke 10");
const change = expr("@change", "invoke 13");
const usingBase = expr("using Base","base");
const literal = expr("0", "num 0");
const observe = block([call, see()]);
const beginQuote = (e:E) => ":(" + e.jl + ")";
const quoted = (e:E) => e.jl.startsWith("Expr(") ? e.jl : beginQuote(e);
// top exists as the result of a macro, not the source-level Expr constructor.
function top(...es:E[]) {
    return expr("Expr(:toplevel" + padded(es).map(e => ", " + quoted(e)).join("") + ")", "top " + seq(es));
}
function defineMacro(tree:E, effects:E[] = [], escape = true, external = false) {
    const value = escape ? "esc(" + quoted(tree) + ")" : quoted(tree);
    const body = source(effects).replaceAll("Core.eval(M,", "Core.eval(__module__,") + "\n" + value;
    return expr("macro " + (external ? "emit" : "change") + "()\n" + body + "\nend",
        "define " + (external ? 14 : 13) + " (macro " + escape + " " + seq(effects) + " (" + tree.term + "))");
}
function enclose(es:E[], w:number):E[] {
    if (!w) return es;
    if (w === 1) return [block(es)];
    return [scope(es, w === 2 ? 0 : 7)];
}
const shapes = [
    top(observe,observe), block([observe,observe]), top(top(),observe,observe),
    top(literal,observe,observe), top(top(top(observe)),top(),observe),
    top(see(),observe), top(block([observe,observe]),observe),
    top(scope([observe],6),observe), scope([observe,observe],6),
    top(), top(top(),top()), top(observe,top(observe,observe)),
];
for (const tree of shapes) for (const outer of [0,1,2,3]) for (const before of [false,true])
for (const escape of [false,true]) for (const effect of [0,1,2,3]) {
    const effects = [
        [evaluate(0,put(2))], [load(0)], [load(0),evaluate(0,put(3))], [evaluate(0,put(2)),load(0)],
    ][effect];
    const files: FileSet = effect ? { "part.jl": [put(4),observe] } : {};
    const treeCall = [...(before ? [observe] : []), change, observe];
    add("worlds", [unit([put(1),pick,defineMacro(tree,effects,escape),...enclose(treeCall,outer),observe])], files);
}

const importMacro = expr("using ..A: A, @emit as @change", "block (seq [ define 30 (link 30 30), define 13 (link 30 14) ])");
const both = [see(), see(30)];
const hygienicResults = [see(), call, observe, top(observe,see()), block([see(),call]),
    scope([observe],6), top(top(),call,see()), load(), block([load(),see()]), evaluate(2,put(4))];
for (const [index, tree] of hygienicResults.entries()) for (const escape of [false,true])
for (const outer of [0,1,2,3]) for (const mutation of [0,1,2]) {
    const effects = [[],[evaluate(0,put(2))],[evaluate(0,put(3),30)]][mutation];
    const provider = unit([put(9),pick,defineMacro(tree,effects,escape,true)],30);
    const client = unit([put(1),pick,importMacro,...enclose([change,...both,call],outer),...both]);
    add("hygiene",[provider,client],index === 7 || index === 8 ? { "part.jl":[say(51),put(4),observe] } : {});
}
// Two standalone file children and two siblings in a single lowering
// iterator can differ when the first child never yields a thunk.
for (const shape of [top(),top(top()),top(literal),block([literal])])
for (const body of [[change,call],[change,observe],[change,call,call]])
for (const escape of [true,false]) for (const place of ["file","module","block","eval"]) {
    const defs = [put(1),pick,defineMacro(shape,[evaluate(0,put(2))],escape)];
    if (place === "file") add("boundary",[unit([...defs,load()])],{"part.jl":body});
    else {
        const actual = place === "block" ? [block(body)] : place === "module" ? body :
            [expr("Core.eval(M, " + top(...body).jl + ")", "evaluate 0 0 (" + top(...body).term + ")")];
        add("boundary",[unit([...defs,...actual])]);
    }
}
for (const escape of [true,false]) for (const outer of [1,2,3])
for (const tree of [load(),block([load(),see()]),scope([load(),see()]),top(load(),see())]) {
    const body = [put(1),defineMacro(tree,[],escape),...enclose([change,see(),see(20)],outer),see()];
    add("self",[unit(body)],{"part.jl":[say(51),put(4)]});
}
export const transform = (n:number) => {
    const returns = ["", "(println(81); x)", "(println(82); Expr(:toplevel, :(println(72)), x))",
        "(println(83); :(println(73)))", "(println(84); Expr(:block, x, :(println(74))))",
        "(println(K); x)", 'error("stop")'];
    return expr("transform(x) = " + returns[n], "define 15 (method nil)");
};
export const semi = (...es:E[]) => expr(es.map(e => e.jl).join("; "), "top " + seq(es));
const x = put(11,11), y = put(12,12);
const contents = [
    [put(2),see(),x], [semi(put(2),see()),x], [x,fail,y], [put(2),call,see()],
    [x,block([say(63),fail]),y], [put(2),evaluate(2,put(3)),observe], [x,see(0,11),y],
    [put(2),block([call,see()]),put(3),observe], [say(63),semi(say(64),say(65)),say(66)],
];
for (const k of [0,1,9]) for (const t of [1,2,3,4,5,6]) for (const w of [0,1,2,3])
for (const children of contents) {
    const before = [put(1),pick,transform(t),...(k === 9 ? [alias] : [])];
    add("mapper",[unit([...before,...enclose([load(k,1,t),see()],w),observe])],{"part.jl":children});
}

const leaves = [[x,say(65),put(3)], [x,fail,y], [put(3),x,see()], [say(65),y,put(4),call], [put(4),observe,fail]];
for (const k of [0,1,9]) for (const inner of [0,1,9]) for (const w of [0,1,2,3])
for (const p of [3,4]) for (const leaf of leaves) {
    const body = [put(1),pick,alias,...enclose([load(k,2),see(),load(1,5),see()],w),observe];
    const middle = [put(2),block([load(inner,p),see()]),observe];
    const files = {"sub/part.jl":middle, [p === 3 ? "sub/leaf.jl" : "leaf.jl"]:leaf, "tail.jl":[say(66),put(5)]};
    add("paths",[unit(body)],files);
}
// The file exists in the wrong directory only.
for (const k of [0,1,9]) for (const inner of [0,1,9]) for (const p of [3,4]) {
    const files = {"sub/part.jl":[x,load(inner,p),y], [p === 3 ? "leaf.jl" : "sub/leaf.jl"]:[fail]};
    add("missing",[unit([put(1),alias,load(k,2),see()])],files);
}
const importA = expr("using ..A: A","define 30 (link 30 30)");
const bind = (local:number,remote:number) => expr("using ..A: " + names[remote] + (local === remote ? "" : " as " + names[local]),
    "define " + local + " (link 30 " + remote + ")");
const provider = unit([put(9),pick],30);
const shadow = expr('include(path) = (println(55); Core.eval(M, :(const K = 5)))',
    "define 1 (method " + seq([say(55),evaluate(0,put(5))]) + ")");
export const exists = (k:number) => expr('Main.Base.println(Main.Base.Int(Core.isdefined(M, Core.Symbol("' + names[k] + '"))))', "has 0 " + k);
const inspect = [expr("Main.Base.println(Main.Base.Int(Core.isdefined(M, :M)))","has 0 20"),...[3,4,1,2,5].map(exists)];
for (const std of [true,false]) for (const base of [true,false]) for (const op of [0,1,2,5]) {
    const exercise = op === 1 ? load() : evaluate(op,put(2));
    const before = base ? [usingBase] : [];
    const body = [...before,...inspect,put(1),exercise,...inspect];
    add("defaults",[unit(body,20,std)],op === 1 ? {"part.jl":[put(2)]} : {});
}
const routes:[boolean,E[],number,number][] = [
    [false,[bind(1,1)],1,0], [false,[bind(9,1)],9,0],
    [true,[bind(9,1)],9,0], [true,[],0,30],
    [false,[shadow],1,0], [false,[shadow,expr("const alias = include","alias 9 1")],9,0],
    [false,[],1,0], [true,[],1,0],
];
for (const [std,setup,k,m] of routes) for (const w of [0,1,2,3]) for (const es of contents) {
    const body = [...(std ? [] : [usingBase]),importA,put(1),pick,...setup,...enclose([load(k,1,0,m),...both],w),...both];
    add("routes",[provider,unit(body,20,std)],{"part.jl":es});
}

const asEval = expr("using Base: @eval as @execute","define 16 (link 0 5)");
for (const w of [0,1,2,3]) for (const k of [0,2,5,16]) for (const target of [0,30])
for (const payload of [put(2),block([put(3),see()]),block([x,fail,y]),load(),block([put(4),observe])]) {
    const op = k === 16 ? expr(evaluate(5,payload,target).jl.replace("@eval","@execute"),
        "at 16 " + target + " (" + payload.term + ")") : evaluate(k,payload,target);
    const imported = k === 2 && target !== 0;
    const setup = k === 16 ? [asEval] : imported ? [usingBase,bind(2,2)] : [];
    const body = [...setup,importA,put(1),pick,...enclose([op,...both,call],w),...both];
    const files: FileSet = payload.jl === load().jl ? {"part.jl":[put(2),observe]} : {};
    add("eval",[provider,unit(body,20,!imported)],files);
}

function initializer(...es:E[]) {
    return expr("__init__() = begin\n" + source(es) + "\nend","define 6 (method " + seq(es) + ")");
}
for (const std of [false,true]) for (const via of [0,1,2,3]) for (const order of [0,1])
for (const stage of [0,1,2,3,4,5,6]) for (const during of [false,true]) {
    const init = (index:number) => initializer(say(40+index),...(stage === index ? [fail] : []));
    const child = (index:number) => unit([say(30+index),init(index),...(stage === index+3 ? [fail] : [])],index === 1 ? 40 : 50);
    const first = child(order+1), second = child(2-order);
    const files:FileSet = {};
    let children = [first,second];
    if (via === 1 || via === 2) {
        files["part.jl"] = [second];
        children = [first,via === 1 ? load() : load(0,1,0,30)];
    } else if (via === 3) children = [first,evaluate(0,second)];
    const body = [...(std ? [] : [usingBase]),importA,...(during ? [init(3)] : []),x,...children,
        ...(!during ? [init(3)] : []),say(33),...(stage === 6 ? [fail] : []),y];
    add("init",[provider,unit(body,20,std),say(90)],files);
}

// Expansion effects can commit even when earlier runtime actions in the
// same block have not yet run. Check the postmortem X and Y in each case.
const missing = expr("@missing","invoke 17");
for (const w of [0,1,2,3]) for (const effect of [0,1,2])
for (const failure of [fail,missing]) for (const place of [0,1,2]) {
    const effects = [[evaluate(0,x)],[load(0)],[say(38),evaluate(0,x)]][effect];
    const tree = [top(say(35),failure,say(36)),block([say(35),failure,say(36)]),failure][place];
    const body = [put(1),defineMacro(tree,effects),...enclose([say(33),change,say(37)],w),y];
    add("failure",[unit(body)],effect === 1 ? {"part.jl":[say(34),x]} : {});
}
// Install a previously absent binding. The next macro lookup may fail
// before the first returned print. Reading a backdated K is not involved.
const install = expr("using ..A: @pick", "define 10 (link 30 10)");
for (const tree of shapes) for (const w of [0,1,2,3]) for (const useFile of [true,false])
for (const escape of [true,false]) {
    const effects = useFile ? [load(0)] : [evaluate(0,install),say(67)];
    const body = [put(1),defineMacro(tree,effects,escape),...enclose([change,observe],w),observe];
    add("install",[provider,unit(body)],useFile ? {"part.jl":[install,say(67)]} : {});
}

// Keep the caller a file and the joined children independent. Compare both
// forms also against one another, including the committed prefix on failure.
for (const es of [...contents, ...leaves.filter((_,i) => i !== 1), [load(1,5),observe]]) for (const suffix of [[see()],[observe,y],[say(83),see()]]) {
    for (const paste of [false,true]) {
        const before = [put(1),pick,alias];
        const files: FileSet = {"part.jl":[...before,...(paste ? es : [load(1,3)]),...suffix]};
        if (!paste) files["leaf.jl"] = es;
        if (es[0].jl.includes("tail.jl")) files["tail.jl"] = [say(82),put(2)];
        add("paste",[unit([load(),say(85)])],files);
    }
}
const assign = (n:number) => expr("K = " + n,"define 8 (cell " + n + ")");
// Reading the same name in an old view can observe the first constant,
// the prior constant or the latest contents of an existing mutable cell.
for (const kind of ["first","existing","mutable"]) for (const k of [0,1,2,5,9])
for (const w of [1,2,3]) for (const double of [true,false]) {
    const write = kind === "mutable" ? assign : put;
    const init = kind === "first" ? [] : [write(1)];
    const changes = double ? [write(2),write(3)] : [write(2)];
    const file = k === 1 || k === 9;
    const op = file ? load(k) : evaluate(k,block(changes));
    add("age",[unit([...init,pick,alias,...enclose([op,exists(8),see(20),see()],w),observe])],
        file ? {"part.jl":changes} : {});
}
// The macro observes K at expansion. A read of the existing mutable cell
// and a read through an older constant binding need not behave alike.
for (const tree of shapes) for (const escape of [true,false]) for (const w of [0,1,2,3]) {
    const body = [assign(1),pick,defineMacro(tree,[evaluate(0,assign(2))],escape),
        ...enclose([change,observe],w),observe];
    add("mutable",[unit(body)]);
}
// These mutate a Base method table. Give each its own process.
const delegate = expr("function Base.include(::typeof(identity), m::Module, path::String)\n" +
    "    println(56)\n    Core.eval(m, :(const K = 5))\nend",
    "define 7 (method " + seq([say(56),evaluate(0,put(5))]) + ")");
for (const k of [1,9,0]) for (const w of [0,1,2,3]) for (const t of [0,1]) {
    const body = [put(1),alias,transform(1),delegate,...enclose([load(k,1,t),see()],w),see()];
    add("delegate",[unit(body)],{"part.jl":[say(51),put(2)]});
}
// Keep K fixed. Replace a method on the existing macro, reached either
// directly or via an import from A. Both calls use the same signature.
const fixedPick = (n:number) => expr("macro pick()\n    :(println(" + n + "))\nend",
    "define 10 (macro false nil (say " + n + "))");
for (const fromA of [false,true]) for (const tree of shapes) for (const w of [0,1,2,3])
for (const escape of [true,false]) {
    const before = fromA ? [importA,install] : [fixedPick(1)];
    const effect = load(0,1,0,fromA ? 30 : 0);
    const body = [put(7),...before,defineMacro(tree,[effect],escape),...enclose([change,observe],w),call];
    const root = [...(fromA ? [unit([fixedPick(1)],30)] : []),unit(body)];
    add("replacement",root,{"part.jl":[fixedPick(2),call]});
}

// A familiar name at the call site does not select the Base macro.
for (const [name,key] of [["@eval",5],["@inbounds",18]] as const) for (const w of [0,1,2,3])
for (const escape of [false,true]) for (const tree of [see(),call,top(see(),call)]) {
    const provider = unit([put(9),pick,defineMacro(tree,[],escape,true)],30);
    const bring = expr("using ..A: @emit as " + name,"define " + key + " (link 30 14)");
    const client = unit([put(1),pick,bring,...enclose([expr(name,"invoke " + key),see()],w)]);
    add("shadow",[provider,client]);
}
// A macro method executes outside a top-level thunk. Its own read still
// sees the old constant after @eval or a syntactic include.
for (const k of [0,1,2,5]) for (const w of [0,1,2,3])
for (const tree of [see(),top(observe,observe),block([call,see()])]) {
    const op = k === 1 ? load() : evaluate(k,put(2));
    const body = [put(1),pick,defineMacro(tree,[op,see()]),...enclose([change,observe],w),see()];
    add("inside",[unit(body)],k === 1 ? {"part.jl":[put(2),say(62)]} : {});
}
export function render(p: Program) {
    const files = { "root.jl": p.root, ...p.files };
    const edges = [];
    const dirs = [".","sub"];
    for (const [d,dir] of dirs.entries()) for (let path=1; path<paths.length; path++) {
        const name = posix.join(dir,paths[path]);
        const es = p.files[name];
        if (!es) continue;
        const child = dirs.indexOf(posix.dirname(name));
        if (child === -1) throw Error(name);
        edges.push("(" + d + ", " + path + ", " + child + ", " + terms(es) + ")");
    }
    return {
        files: Object.fromEntries(Object.entries(files).map(([name, es]) => [name, source(es) + "\n"])),
        term: terms(p.root) + " " + (edges.length ? "[ " + edges.join(", ") + " ]" : "[]"),
    };
}
export default cases;
