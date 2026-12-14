const notebookScopes = new Set(["shot", "location", "general"]);
const notebookKinds = new Set(["note", "comment"]);
const notebookTargetPattern = /^[A-Za-z0-9_-]{1,64}$/;
const notebookIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const notebookPageSize = 40;

function notebookJson(value, status = 200) {
  return Response.json(value, {status, headers:{
    "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff"
  }});
}

async function readNotebookPayload(request) {
  const limit = 18000;
  if (!request.headers.get("Content-Type")?.startsWith("application/json") ||
      Number(request.headers.get("Content-Length")) > limit || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > limit) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, {stream:true});
  }
  try { return JSON.parse(text + decoder.decode()); } catch { return null; }
}

function notebookDraft(payload) {
  if (!payload || !notebookKinds.has(payload.kind) ||
      typeof payload.body !== "string" || typeof payload.author !== "string") return null;
  const body = payload.body.trim();
  const author = payload.author.trim();
  return body.length >= 1 && body.length <= 3000 && author.length <= 48
    ? {author,body,kind:payload.kind}
    : null;
}

async function listNotebookEntries(request, db, scope, target) {
  const cursor = new URL(request.url).searchParams.get("before");
  let boundary;
  if (cursor !== null) {
    const [timestamp, id, ...extra] = cursor.split(":");
    const time = Number(timestamp);
    if (extra.length || !Number.isSafeInteger(time) || time < 1 || !notebookIdPattern.test(id)) {
      return notebookJson({error:"ตัวชี้หน้าถัดไปไม่ถูกต้อง"}, 400);
    }
    boundary = [time, time, id];
  }
  const sql = "SELECT id, kind, author, body, created_at, updated_at, revision FROM shoot_notebook_entries WHERE scope = ? AND target = ?";
  const condition = boundary ? " AND (created_at < ? OR (created_at = ? AND id < ?))" : "";
  const {results} = await db.prepare(sql + condition + " ORDER BY created_at DESC, id DESC LIMIT ?")
    .bind(scope,target,...(boundary || []),notebookPageSize+1).all();
  const items = results.slice(0,notebookPageSize);
  const last = items.at(-1);
  return notebookJson({items, next:results.length > notebookPageSize ? last.created_at + ":" + last.id : null});
}

export async function handleNotebookApi(request, db) {
  const {searchParams, origin} = new URL(request.url);
  const scope = searchParams.get("scope");
  const target = searchParams.get("target");
  if (!notebookScopes.has(scope) || !target || !notebookTargetPattern.test(target)) {
    return notebookJson({error:"กรุณาเลือกหน้าสมุดที่ต้องการ"}, 400);
  }
  if (!db) return notebookJson({error:"ฐานข้อมูลสมุดกองถ่ายยังไม่พร้อม"}, 503);
  if (request.method !== "GET" && request.method !== "POST") {
    return notebookJson({error:"คำขอนี้ใช้ไม่ได้"}, 405);
  }
  const requestOrigin = request.headers.get("Origin");
  if (request.method === "POST" && requestOrigin && requestOrigin !== origin) {
    return notebookJson({error:"เปิดหน้าสมุดกองถ่ายจากเว็บนี้เพื่อบันทึก"}, 403);
  }
  try {
    if (request.method === "GET") return await listNotebookEntries(request,db,scope,target);
    const payload = await readNotebookPayload(request);
    const action = payload?.action;
    if (!["add","edit","delete"].includes(action)) {
      return notebookJson({error:"อ่านรายการที่ส่งมาไม่ได้"}, 400);
    }
    const draft = action === "delete" ? null : notebookDraft(payload);
    if (action !== "delete" && !draft) {
      return notebookJson({error:"กรอกข้อความ 1–3,000 ตัว และชื่อไม่เกิน 48 ตัว"}, 422);
    }
    const now = Date.now();
    if (action === "add") {
      const id = crypto.randomUUID();
      await db.prepare("INSERT INTO shoot_notebook_entries(id, scope, target, kind, author, body, created_at, updated_at, revision) VALUES(?, ?, ?, ?, ?, ?, ?, ?, 1)")
        .bind(id,scope,target,draft.kind,draft.author,draft.body,now,now).run();
      return notebookJson({item:{id,...draft,created_at:now,updated_at:now,revision:1}}, 201);
    }
    const {id,revision} = payload;
    if (typeof id !== "string" || !notebookIdPattern.test(id) || !Number.isSafeInteger(revision) || revision < 1) {
      return notebookJson({error:"ไม่พบรายการที่ต้องการแก้ไข"}, 400);
    }
    const key = [scope,target,id,revision];
    if (action === "delete") {
      const result = await db.prepare("DELETE FROM shoot_notebook_entries WHERE scope = ? AND target = ? AND id = ? AND revision = ?")
        .bind(...key).run();
      return result.meta.changes ? notebookJson({id}) : notebookJson({error:"รายการนี้เปลี่ยนไปแล้ว โหลดหน้าสมุดแล้วลองอีกครั้ง"}, 409);
    }
    const item = await db.prepare("UPDATE shoot_notebook_entries SET kind = ?, author = ?, body = ?, updated_at = ?, revision = revision + 1 WHERE scope = ? AND target = ? AND id = ? AND revision = ? RETURNING id, kind, author, body, created_at, updated_at, revision")
      .bind(draft.kind,draft.author,draft.body,now,...key).first();
    return item ? notebookJson({item}) : notebookJson({error:"รายการนี้เปลี่ยนไปแล้ว โหลดหน้าสมุดแล้วลองอีกครั้ง"}, 409);
  } catch (error) {
    console.error("Notebook database request failed", error instanceof Error ? error.message : "unknown error");
    return notebookJson({error:"ติดต่อฐานข้อมูลสมุดกองถ่ายไม่ได้ ลองอีกครั้งได้จากหน้านี้"}, 503);
  }
}

