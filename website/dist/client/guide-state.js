"use strict";

async function requestGuide(url, options = {}) {
  const response = await fetch(url,{cache:"no-store",...options});
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || "เปิดข้อมูลไม่ได้");
    error.status = response.status;
    throw error;
  }
  return data;
}

function applyGuideEdits(seed, edits) {
  composeProductionSeed(seed,edits);
  return applyComposedGuideEdits(seed,edits);
}

function applyComposedGuideEdits(seed, edits) {
  for(const {fields} of seed.groups){
    for(const {id,p,type} of fields){
      if(!Object.hasOwn(edits,id)) continue;
      const value = edits[id];
      const parent = p.slice(0,-1).reduce((record,key) => record[key],seed.base);
      parent[p.at(-1)] = type==="time"
        ? (Number(value.split(":")[0])*60 + Number(value.split(":")[1]))*30
        : value;
    }
  }
  return seed.base;
}
