(() => {
  "use strict";

  const scopes = new Set(["shot","location","general"]);
  const targetPattern = /^[A-Za-z0-9_-]{1,64}$/;
  const kindName = {note:"โน้ต",comment:"คอมเมนต์"};
  const drafts = new Map();
  const dateFormat = new Intl.DateTimeFormat("th-TH", {
    timeZone:"Asia/Bangkok",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"
  });

  function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function button(text, action, className = "") {
    const node = element("button","notebook-button " + className,text);
    node.type = "button";
    node.addEventListener("click", action);
    return node;
  }

  async function requestNotebook(scope, target, {payload, before} = {}) {
    const url = new URL("/notebook-api", location.origin);
    url.searchParams.set("scope",scope);
    url.searchParams.set("target",target);
    if (before) url.searchParams.set("before",before);
    const response = await fetch(url,payload ? {
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)
    } : {cache:"no-store"});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || "สมุดกองถ่ายยังโหลดไม่ได้");
      error.status = response.status;
      throw error;
    }
    return data;
  }

  class ShootNotebook extends HTMLElement {
    connectedCallback() {
      if (this.ready) return;
      this.scope = this.dataset.scope;
      this.target = this.dataset.target;
      if (!scopes.has(this.scope) || !targetPattern.test(this.target || "")) return;
      this.ready = true;
      this.key = this.scope + "/" + this.target;
      this.entries = [];
      this.next = null;
      this.readSequence = 0;
      this.classList.add("shoot-notebook");
      this.innerHTML = [
        '<details class="notebook-panel">',
        '<summary class="notebook-summary"><span>สมุดกองถ่าย</span><span class="notebook-summary-sub">โน้ตและคอมเมนต์</span></summary>',
        '<div class="notebook-inner">',
        '<div class="notebook-toolbar"><p>รายการที่ทีมเปิดอ่านและแก้ร่วมกันได้</p><button type="button" class="notebook-button notebook-reload">โหลดล่าสุด</button></div>',
        '<form class="notebook-composer">',
        '<p class="notebook-compose-title">เขียนรายการใหม่</p>',
        '<div class="notebook-fields"><label>ประเภท<select name="kind"><option value="note">โน้ต</option><option value="comment">คอมเมนต์</option></select></label>',
        '<label>ชื่อผู้จด <small>(ใส่หรือเว้นได้)</small><input name="author" autocomplete="nickname" maxlength="48" placeholder="ชื่อในกองถ่าย"></label></div>',
        '<label>ข้อความ<textarea name="body" rows="3" maxlength="3000" required placeholder="จดมุมกล้อง พร็อป หรือสิ่งที่ต้องคุยกับทีม"></textarea></label>',
        '<div class="notebook-compose-actions"><button class="notebook-button notebook-primary" type="submit">บันทึก</button><button class="notebook-button notebook-cancel" type="button" hidden>ยกเลิกแก้ไข</button></div>',
        '</form><p class="notebook-status" aria-live="polite"></p>',
        '<div class="notebook-feed"></div><button type="button" class="notebook-button notebook-more" hidden>ดูรายการก่อนหน้า</button>',
        '</div></details>'
      ].join("");
      this.panel = this.querySelector("details");
      this.status = this.querySelector(".notebook-status");
      this.feed = this.querySelector(".notebook-feed");
      this.more = this.querySelector(".notebook-more");
      this.form = this.querySelector("form");
      this.fields = this.form.elements;
      this.formTitle = this.form.querySelector(".notebook-compose-title");
      this.cancel = this.form.querySelector(".notebook-cancel");
      this.save = this.form.querySelector("[type=submit]");
      this.restoreCompose();
      this.form.addEventListener("input", () => {
        if (!this.editing) drafts.set(this.key,this.readCompose());
      });
      this.form.addEventListener("submit", event => {
        event.preventDefault();
        this.submitNote();
      });
      this.cancel.addEventListener("click", () => this.restoreCompose(true));
      this.querySelector(".notebook-reload").addEventListener("click", () => this.load());
      this.more.addEventListener("click", () => this.load({append:true}));
      this.panel.addEventListener("toggle", () => {
        if (this.panel.open && !this.loaded && !this.reading) this.load();
      });
    }

    readCompose() {
      return {
        kind:this.fields.kind.value,
        author:this.fields.author.value,
        body:this.fields.body.value
      };
    }

    restoreCompose(focus = false) {
      const draft = drafts.get(this.key);
      this.editing = null;
      this.fields.kind.value = draft?.kind || "note";
      this.fields.author.value = draft?.author || "";
      this.fields.body.value = draft?.body || "";
      this.formTitle.textContent = "เขียนรายการใหม่";
      this.save.textContent = "บันทึก";
      this.cancel.hidden = true;
      if (focus) this.fields.body.focus();
    }

    showStatus(message) {
      this.status.textContent = message;
    }

    async load({append=false,success=""} = {}) {
      if (this.writing && !success || append && (this.reading || !this.next)) return;
      const sequence = ++this.readSequence;
      this.reading = true;
      this.more.disabled = true;
      this.showStatus("กำลังโหลดสมุดกองถ่าย…");
      try {
        const result = await requestNotebook(this.scope,this.target,{before:append ? this.next : null});
        if (sequence !== this.readSequence) return;
        this.loaded = true;
        if (append) {
          const existing = new Set(this.entries.map(item=>item.id));
          this.entries.push(...result.items.filter(item=>!existing.has(item.id)));
        } else {
          this.entries = result.items;
        }
        this.next = result.next;
        this.renderEntries();
        this.showStatus(success);
      } catch (error) {
        if (sequence === this.readSequence) this.showStatus(error.message);
      } finally {
        if (sequence === this.readSequence) {
          this.reading = false;
          this.more.disabled = false;
        }
      }
    }

    async submitNote() {
      if (this.writing) return;
      const draft = this.readCompose();
      if (!draft.body.trim()) {
        this.showStatus("กรอกข้อความก่อนบันทึก");
        this.fields.body.focus();
        return;
      }
      const item = this.editing;
      const payload = item
        ? {action:"edit",id:item.id,revision:item.revision,...draft}
        : {action:"add",...draft};
      this.setWriting(true);
      this.showStatus("กำลังบันทึก…");
      try {
        const result = await requestNotebook(this.scope,this.target,{payload});
        if (!item) drafts.set(this.key,{kind:draft.kind,author:draft.author,body:""});
        this.restoreCompose();
        if (item) this.entries = this.entries.map(entry => entry.id === item.id ? result.item : entry);
        else this.entries.unshift(result.item);
        this.renderEntries();
        const savedMessage = item ? "บันทึกการแก้ไขแล้ว" : "เพิ่มรายการแล้ว";
        if (!this.loaded) await this.load({success:savedMessage});
        else this.showStatus(savedMessage);
      } catch (error) {
        if (error.status === 409) {
          await this.load({success:"รายการนี้มีการแก้ไขแล้ว ข้อความที่พิมพ์ยังอยู่ในช่อง"});
          const latest = this.entries.find(entry => entry.id === item?.id);
          if (latest) this.editing = latest;
          else if (item) {
            drafts.set(this.key,draft);
            this.restoreCompose();
          }
        } else {
          this.showStatus(error.message);
        }
      } finally {
        this.setWriting(false);
      }
    }

    setWriting(writing) {
      this.writing = writing;
      if (writing && this.reading) {
        this.readSequence += 1;
        this.reading = false;
        this.more.disabled = false;
      }
      this.save.disabled = writing;
      this.cancel.disabled = writing;
      for (const name of ["body","author","kind"]) this.fields[name].disabled = writing;
    }

    startEdit(item) {
      if (this.writing) return;
      if (!this.editing) drafts.set(this.key,this.readCompose());
      this.editing = item;
      this.fields.kind.value = item.kind;
      this.fields.author.value = item.author;
      this.fields.body.value = item.body;
      this.formTitle.textContent = "แก้ไข" + kindName[item.kind];
      this.save.textContent = "บันทึกการแก้ไข";
      this.cancel.hidden = false;
      this.fields.body.focus();
    }

    askDelete(item, actions) {
      if (this.writing) return;
      const confirm = button("ยืนยันลบ",async () => {
        if (this.writing) return;
        this.setWriting(true);
        confirm.disabled = true;
        try {
          await requestNotebook(this.scope,this.target,{
            payload:{action:"delete",id:item.id,revision:item.revision}
          });
          this.entries = this.entries.filter(entry=>entry.id !== item.id);
          if (this.editing?.id === item.id) this.restoreCompose();
          this.renderEntries();
          this.showStatus("ลบรายการแล้ว");
          this.querySelector(".notebook-reload").focus();
        } catch (error) {
          if (error.status === 409) await this.load({success:error.message});
          else this.showStatus(error.message);
        } finally {
          this.setWriting(false);
          confirm.disabled = false;
        }
      },"notebook-danger");
      actions.replaceChildren(element("span","","ลบรายการนี้?"),confirm,
        button("ยกเลิก", () => {
          this.entryActions(item,actions);
          actions.querySelector("button").focus();
        }));
      confirm.focus();
    }

    entryActions(item, actions) {
      const edit = button("แก้ไข", () => this.startEdit(item));
      edit.setAttribute("aria-label","แก้ไข" + kindName[item.kind]);
      const remove = button("ลบ", () => this.askDelete(item,actions),"notebook-danger");
      remove.setAttribute("aria-label","ลบ" + kindName[item.kind]);
      actions.replaceChildren(edit,remove);
    }

    renderEntries() {
      const cards = this.entries.map(item => {
        const entry = element("article","notebook-entry");
        const header = element("div","notebook-entry-head");
        const identity = element("div","notebook-identity");
        const when = element("time","notebook-time",dateFormat.format(item.updated_at));
        when.dateTime = new Date(item.updated_at).toISOString();
        identity.append(element("span","notebook-kind",kindName[item.kind]),
          element("strong","notebook-author",item.author || "ทีมกองถ่าย"));
        header.append(identity,when);
        const actions = element("div","notebook-entry-actions");
        this.entryActions(item,actions);
        entry.append(header,element("p","notebook-body",item.body),actions);
        return entry;
      });
      this.feed.replaceChildren(...(cards.length ? cards : [element("p","notebook-empty","ยังไม่มีโน้ตหรือคอมเมนต์ในหน้านี้")]));
      this.more.hidden = !this.next;
    }
  }

  if (!customElements.get("shoot-notebook")) customElements.define("shoot-notebook",ShootNotebook);
  window.ShootNotebook = {
    markup(scope,target) {
      const key = String(target);
      return scopes.has(scope) && targetPattern.test(key)
        ? '<shoot-notebook data-scope="' + scope + '" data-target="' + key + '"></shoot-notebook>'
        : "";
    }
  };
})();

