const fs=require("node:fs");
const path=require("node:path");
const base=__dirname;
const client=path.join(base,"dist","client");
const server=path.join(base,"dist","server");
const source=[path.join(client,"stage-settings.js"),path.join(client,"catalog-state.js"),path.join(client,"guide-state.js"),path.join(base,"worker","runtime.mjs"),path.join(base,"worker","notebook-runtime.mjs")].map(file=>fs.readFileSync(file,"utf8")).join("\n");
const seedPath=path.join(client,"guide-seed.json");
const seed=JSON.parse(fs.readFileSync(seedPath,"utf8"));
delete seed.base.settings.placeReadiness;
seed.base.settings.shotReadiness={};
seed.groups=seed.groups.filter(group=>!group.fields.some(field=>field.id.startsWith("ready-")));
seed.groups.push({
  category:"ช็อต",
  title:"สถานะเช็กสถานที่รายช็อต",
  fields:seed.base.scout.scenes.map(([location,code,title],index)=>({
    id:"ready-shot-"+(index+1),
    p:["settings","shotReadiness",String(index+1)],
    label:(code || String(index+1))+" · "+title,
    type:"choice",
    choices:[["no","รอเช็กสถานที่"],["yes","พร้อมถ่าย"]],
    value:"no"
  }))
});
fs.writeFileSync(seedPath,JSON.stringify(seed));
const entries={
  "index.html":"text/html; charset=utf-8", "edit.html":"text/html; charset=utf-8",
  "style.css":"text/css; charset=utf-8", "editor.css":"text/css; charset=utf-8",
  "guide-seed.json":"application/json; charset=utf-8",
  "guide-start.js":"application/javascript", "guide-state.js":"application/javascript",
  "catalog-state.js":"application/javascript", "notebook.js":"application/javascript", "notebook.css":"text/css; charset=utf-8",
  "lighting-sim.js":"application/javascript", "lighting-sim.css":"text/css; charset=utf-8",
  "stage-settings.js":"application/javascript", "stage-ui.js":"application/javascript", "stage-ui.css":"text/css; charset=utf-8",
  "production-ui.css":"text/css; charset=utf-8", "guide-editor.js":"application/javascript", "app.js":"application/javascript", "icons.js":"application/javascript"
};
const fallback=Object.fromEntries(Object.entries(entries).map(([file,mime])=>[
  "/"+file,[mime,fs.readFileSync(path.join(client,file),"utf8")]
]));
const entrypoint=source+"\nconst fallback="+JSON.stringify(fallback)+";\n"+String.raw`
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname==="/notebook-api") return handleNotebookApi(request,env.DB);
    if(url.pathname==="/guide-api.php"){
      return handleGuideApi(request,env.DB,async()=>JSON.parse(fallback["/guide-seed.json"][1]));
    }
    if(!["GET","HEAD"].includes(request.method)) return new Response("Method not allowed",{status:405});
    if(env.ASSETS){
      const asset=await env.ASSETS.fetch(request);
      if(asset.status!==404 || !fallback[url.pathname==="/"?"/index.html":url.pathname]) return asset;
    }
    const file=fallback[url.pathname==="/"?"/index.html":url.pathname];
    if(!file) return new Response("Not found",{status:404});
    return new Response(request.method==="HEAD"?null:file[1],{headers:{"Content-Type":file[0],"X-Content-Type-Options":"nosniff"}});
  }
};
`;
fs.writeFileSync(path.join(server,"index.js"),entrypoint);
fs.writeFileSync(path.join(server,"wrangler.json"),JSON.stringify({
  name:"mueang-nang-fa-location-scout",main:"index.js",compatibility_date:"2026-06-15",
  assets:{directory:"../client",binding:"ASSETS",html_handling:"none",not_found_handling:"none"},
  d1_databases:[{binding:"DB",database_name:"guide-content",database_id:"00000000-0000-4000-8000-000000000000"}]
}));
