// Stable order for comparing attempts. The first successful proof is
// displayed. A different successful proof blocks publication.
export const snapshots=[
  "text","compact","views","display","decimal","pairseed","precision",
  "previous","fresh","words","scalars","trailing","rounded","narrow",
  "phrases","floats","estimates","showtypes","ranges","streams","buffers",
];

export function settings(name:string){
  if (!snapshots.includes(name)) throw Error("Unknown library "+name);
  const extra=["display","pairseed","precision","fresh","rounded","scalars"].includes(name)?
    [name,"extension"]:name==="text"?["extension"]:
    ["compact","views","previous"].includes(name)?[]:[name];
  return {
    extra,
    compact:name==="compact",
    views:name==="views" || name==="narrow",
    // Quoted strings and floats take many moves to print in a loop.
    fuel:["words","phrases","floats"].includes(name)?120000:60000,
    // The optional Three example requires integer addition and display.
    arithmetic:name!=="phrases",
  };
}
