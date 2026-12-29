// A stop is never an observation, even if both routes stop.
import { normal, bytes } from "../table";

type Result = {code:number,out:string,err:string};
export type Sight = {out:string, caught?:string, stop?:string};
export const stop=(s:string):Sight=>({out:"",stop:s});
export function host(r:Result):Sight {
  if (!r) return stop("missing");
  if (!r.code && !r.err) return {out:r.out};
  const m=r.err.match(/not supported by verne yet(?: \[(R\d+)\])?/);
  if (m) return {out:r.out,stop:m[1]??"unsupported"};
  if (r.code===1) {
    const kind=r.err.replace(/^ERROR: (?:LoadError: )?/,"").match(/^(\w+Error|ErrorException|InterruptException|InexactError)\b/);
    if (kind) return {out:r.out,caught:kind[1]};
    if (r.err.includes("LoadError: syntax:")) return {out:r.out,stop:"syntax diagnostic"};
    if (r.err.includes("cannot add methods to builtin function")) return {out:r.out,caught:"ErrorException"};
    if (r.err.includes("invalid subtyping in definition")) return {out:r.out,caught:"ErrorException"};
  }
  return {out:r.out,stop:r.code===1?"unclassified error":"exit "+r.code};
}
export function replay(r:Result):Sight {
  if (!r) return stop("no replay");
  const x=normal(r);
  const a=x.stop?.match(/^ended \(fell \((.*)\)\)$/);
  return a?{out:x.out,caught:bytes(a[1]!)}:x;
}
export function show(o:Sight) {
  const q=o.caught?" throws "+o.caught:"";
  const t=o.stop?"stop "+o.stop:"";
  if (!o.stop && !o.caught && !o.out) return "∅";
  return ((o.stop||o.caught)&&!o.out?"":"`"+JSON.stringify(o.out).slice(1,-1).replace(/\\n$/,"")+"` ")+t+q;
}
export function same(a:Sight,b:Sight) {
  return !a.stop && !b.stop && a.out===b.out && a.caught===b.caught;
}
