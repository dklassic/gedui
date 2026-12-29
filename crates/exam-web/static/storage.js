// The current browser keeps one learner log. A single IDB transaction writes
// progress together with the cursor that generated it. Never persist a derived %.
let db,
  sequence = 0,
  pending = null,
  queued = 0;
const writer = crypto.randomUUID();
const journal = "taiwan-drive-pending";
// A navigation can tear down the current task before an asynchronous IDB
// callback runs. Keep a tab-scoped recovery copy only while a write is pending.
globalThis.addEventListener?.("pagehide", () => {
  try {
    if (pending) {
      const target = sequence + queued;
      sessionStorage.setItem(journal, JSON.stringify({ writer, sequence, target, state: pending }));
    }
  } catch {
    /* IDB still owns the last committed version. */
  }
});
// Earlier imports accepted single-element arrays via RegExp coercion and
// malformed UTF-16 notes. Repair those local records before replaying in Wasm.
function restore(state) {
  for (const e of state?.events || []) {
    if (Array.isArray(e.item)) e.item = String(e.item);
    if (Array.isArray(e.rev)) e.rev = String(e.rev);
    if (e.type === "note") e.text = e.text.replace(/[\uD800-\uDFFF]/gu, "\uFFFD");
  }
  for (const r of state?.exams || []) {
    if (Array.isArray(r.uid)) r.uid = String(r.uid);
  }
  return state;
}
export function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("taiwan-drive", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("learner");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      db = req.result;
      const get = db.transaction("learner").objectStore("learner").get("state");
      get.onerror = () => reject(get.error);
      get.onsuccess = () => {
        sequence = get.result?.sequence || 0;
        let recovery;
        try {
          const saved = JSON.parse(sessionStorage.getItem(journal));
          // A page restored from the back/forward cache can commit more writes
          // with the same writer ID. Only recover an unfinished queue.
          if (
            saved &&
            (saved.sequence === sequence ||
              (saved.writer === get.result?.writer && saved.sequence < sequence && sequence < saved.target))
          )
            recovery = restore(saved.state);
          sessionStorage.removeItem(journal);
        } catch {
          /* Reload from the committed state. */
        }
        if (recovery) write(recovery).then(() => resolve(recovery), reject);
        else resolve(restore(get.result?.state));
      };
    };
  });
}
let chain = Promise.resolve();
export function write(state) {
  if (!db) return Promise.reject(Error("storage"));
  const snapshot = structuredClone(state);
  pending = snapshot;
  queued++;
  chain = chain.then(
    () =>
      new Promise((resolve, reject) => {
        const tx = db.transaction("learner", "readwrite");
        const store = tx.objectStore("learner");
        const current = store.get("state");
        let conflict = false;
        current.onsuccess = () => {
          if ((current.result?.sequence || 0) !== sequence) {
            conflict = true;
            tx.abort();
            return;
          }
          store.put({ writer, sequence: sequence + 1, state: snapshot }, "state");
        };
        tx.oncomplete = () => {
          sequence++;
          if (--queued === 0) pending = null;
          resolve();
        };
        tx.onabort = () => {
          if (conflict) pending = null;
          reject(Error(conflict ? "conflict" : "storage"));
        };
      }),
  );
  return chain;
}
export function readBackup(raw) {
  const obj = JSON.parse(raw);
  if (obj?.format !== "taiwan-drive/1" || !Array.isArray(obj.events) || obj.events.length > 200000)
    throw Error("format");
  return obj.events.map((e) => {
    if (
      !e ||
      typeof e.id !== "string" ||
      !/^[0-9a-f-]{20,64}$/.test(e.id) ||
      typeof e.item !== "string" ||
      !/^[CMS]\d{4}$/.test(e.item) ||
      typeof e.rev !== "string" ||
      !/^[a-f0-9]{24}$/.test(e.rev) ||
      !Number.isSafeInteger(e.at) ||
      e.at < 0 ||
      e.at > Date.now() + 86400000
    )
      throw Error("event");
    const { id, at, item, rev, type } = e;
    const base = { id, at, item, rev, type };
    // Rust strings require Unicode scalar values. The u flag allows valid surrogate pairs.
    if (
      type === "note" &&
      typeof e.text === "string" &&
      e.text.length <= 2000 &&
      !/[\uD800-\uDFFF]/u.test(e.text)
    )
      return { ...base, text: e.text };
    if (["unsure", "save"].includes(type) && typeof e.value === "boolean") return { ...base, value: e.value };
    if (["reveal", "glance"].includes(type)) return base;
    if (
      type === "grade" &&
      [1, 2, 3].includes(e.choice) &&
      ["en", "zh"].includes(e.language) &&
      typeof e.assisted === "boolean" &&
      typeof e.unsure === "boolean"
    ) {
      const { choice, language, assisted, unsure } = e;
      return { ...base, choice, language, assisted, unsure };
    }
    throw Error("event");
  });
}
export function exportFile(events, exams = []) {
  const a = document.createElement("a");
  const json = JSON.stringify({ format: "taiwan-drive/1", events, exams });
  a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  a.download = "gedui-" + new Date().toISOString().slice(0, 10) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
