"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { DatabaseSync } = require("node:sqlite");
const root = path.join(__dirname, "website");
const client = path.join(root, "dist", "client");
const archive = path.join(__dirname, "backup");
const dbFile = path.join(__dirname, "storyboard.sqlite");
const types = {
  ".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8",
  ".css":"text/css; charset=utf-8", ".json":"application/json; charset=utf-8",
  ".jpg":"image/jpeg", ".jpeg":"image/jpeg", ".png":"image/png", ".webp":"image/webp",
  ".svg":"image/svg+xml", ".woff2":"font/woff2", ".zip":"application/zip",
  ".docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pptx":"application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".csv":"text/csv; charset=utf-8", ".txt":"text/plain; charset=utf-8"
};

async function main() {
  const workerText = fs.readFileSync(path.join(root, "dist", "server", "index.js"));
  const worker = (await import("data:text/javascript;base64," + workerText.toString("base64"))).default;
  const db = new DatabaseSync(dbFile);
  db.exec("PRAGMA busy_timeout=5000");
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const name of fs.readdirSync(path.join(root,"drizzle")).filter(n=>n.endsWith(".sql")).sort()) {
      db.exec(fs.readFileSync(path.join(root,"drizzle",name),"utf8"));
    }
    if (!db.prepare("SELECT id FROM guide_content WHERE id=1").get()) {
      const saved = JSON.parse(fs.readFileSync(path.join(archive,"guide-live.json"),"utf8"));
      db.prepare("INSERT INTO guide_content(id,revision,edits) VALUES(1,?,?)")
        .run(saved.revision,JSON.stringify(saved.edits));
      const notes = JSON.parse(fs.readFileSync(path.join(archive,"notebook.json"),"utf8"));
      const insert = db.prepare("INSERT INTO shoot_notebook_entries(id,scope,target,kind,author,body,created_at,updated_at,revision) VALUES(?,?,?,?,?,?,?,?,?)");
      for (const item of notes) insert.run(item.id,item.scope,item.target,item.kind,item.author,item.body,item.created_at,item.updated_at,item.revision);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  const bindings = {
    DB: {prepare(sql) {
      const statement = db.prepare(sql);
      const bind = (...args) => ({
        first:async()=>statement.get(...args),
        all:async()=>({results:statement.all(...args)}),
        run:async()=>({meta:statement.run(...args)})
      });
      return {...bind(),bind};
    }},
    ASSETS:{async fetch(request) {
      const url = new URL(request.url);
      let name;
      try {name = decodeURIComponent(url.pathname);} catch {return new Response(null,{status:400});}
      if (name === "/") name = "/index.html";
      const filename = path.resolve(client,"."+name);
      if (!filename.startsWith(client + path.sep) || name.includes(":") || name.includes("\0")) return new Response(null,{status:403});
      const stat = fs.statSync(filename,{throwIfNoEntry:false});
      if (!stat?.isFile()) return new Response(null,{status:404});
      return new Response(fs.readFileSync(filename),{headers:{
        "Content-Type":types[path.extname(filename).toLowerCase()]||"application/octet-stream",
        "X-Content-Type-Options":"nosniff"
      }});
    }}
  };
  let origin;
  const server = http.createServer(async (req,res)=>{
    try {
      if (req.headers.host !== new URL(origin).host || (req.headers.origin && req.headers.origin !== origin)) {
        res.writeHead(403); res.end(); return;
      }
      const parts = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size>700000) {res.writeHead(413); res.end(); return;}
        parts.push(chunk);
      }
      const request = new Request(origin+req.url,{method:req.method,headers:req.headers,body:parts.length ? Buffer.concat(parts) : undefined});
      const response = await worker.fetch(request,bindings);
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(req.method==="HEAD" ? undefined : Buffer.from(await response.arrayBuffer()));
    } catch (err) {
      console.error(err.message);
      if (!res.headersSent) res.writeHead(500);
      res.end("Local server error");
    }
  });
  const quiet = process.argv.includes("--test");
  let port = quiet ? 0 : 18783;
  server.on("error",err=>{
    if (err.code==="EADDRINUSE" && port!==0) {port=0;server.listen(0,"127.0.0.1");return;}
    console.error(err.message);process.exitCode=1;
  });
  server.on("listening",()=>{
    origin = "http://127.0.0.1:"+server.address().port;
    const url = origin+"/#story";
    console.log("Storyboard ready   "+url);
    console.log("Keep this window open while using the site. Press Ctrl+C to stop.");
    if (process.platform==="win32" && !quiet) {
      const opener=spawn("rundll32.exe",["url.dll,FileProtocolHandler",url],{windowsHide:true,stdio:"ignore"});
      opener.on("error",()=>console.log("Open the address above in a browser."));
      opener.unref();
    }
  });
  server.listen(port,"127.0.0.1");
  const close = ()=>server.close(()=>{db.close();process.exit(0);});
  process.on("SIGINT",close);
  process.on("SIGTERM",close);
}
main().catch(err=>{console.error(err.message);process.exitCode=1;});
