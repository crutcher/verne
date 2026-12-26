// Keep import lists local even when emitting a strict subgraph for timing.
export function clean(source:string){
  const lines=source.split("\n")
  const body=lines.filter(l=>!/^(from |use |-- )/.test(l)).join("\n")
  const symbols=new Set(body.replace(/"(?:\\.|[^"\\])*"/g,"").match(/[\p{L}\p{N}_'′-]+/gu))
  function used(x:string){
    const n=x.split(" as ").at(-1)!
    if(n=="[]"||n=="◌∷◌")return body.includes("[ ")||body.includes("[]")||body.includes(" ∷ ")
    if(n.startsWith("◌"))return body.includes(" "+n.replaceAll("◌","")+" ")
    if(n=="[]ˢ")return body.includes("[]ˢ")
    return symbols.has(n)
  }
  return lines.flatMap(line=>{
    if(line.startsWith("use "))return body.includes(line.split(" ").at(-1)!+".")?[line]:[]
    const match=line.match(/^(from \S+ use )(.*)$/)
    if(!match)return [line.trimEnd()]
    const names=match[2].split(", ").filter(used)
    return names.length?[match[1]+names.join(", ")]:[]
  }).join("\n").trimEnd()+"\n"
}
