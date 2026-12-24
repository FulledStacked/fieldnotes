const DB_NAME = "fieldnotes";
const STORE = "notes";
let db = null;
let currentId = null;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains(STORE)) {
        database.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function tx(mode) { return db.transaction(STORE, mode).objectStore(STORE); }
function getAllNotes() {
  return new Promise((resolve, reject) => {
    const req = tx("readonly").getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}
function getNote(id) {
  return new Promise((resolve, reject) => {
    const req = tx("readonly").get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function putNote(note) {
  return new Promise((resolve, reject) => {
    const req = tx("readwrite").put(note);
    req.onsuccess = () => resolve(note);
    req.onerror = () => reject(req.error);
  });
}
function deleteNote(id) {
  return new Promise((resolve, reject) => {
    const req = tx("readwrite").delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function escapeHtml(str) {
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function formatDate(ts) {
  return new Date(ts).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
function toMarkdown(note) {
  const title = note.title?.trim() || "Untitled";
  const date = new Date(note.updated).toISOString();
  return `# ${title}\n\n_${date}_\n\n${note.body || ""}\n`;
}
function download(filename, content) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
function slugify(text) {
  return (text || "untitled").toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "").slice(0, 60) || "untitled";
}

const els = {
  list: document.getElementById("note-list"),
  search: document.getElementById("search"),
  empty: document.getElementById("empty-state"),
  pane: document.getElementById("editor-pane"),
  title: document.getElementById("note-title"),
  body: document.getElementById("note-body"),
  meta: document.getElementById("note-meta"),
  newBtn: document.getElementById("new-note"),
  exportAllBtn: document.getElementById("export-all"),
  exportOneBtn: document.getElementById("export-one"),
  deleteBtn: document.getElementById("delete-note"),
};

async function renderList(filter = "") {
  const notes = await getAllNotes();
  const f = filter.trim().toLowerCase();
  const filtered = notes
    .filter(n => !f || (n.title || "").toLowerCase().includes(f) || (n.body || "").toLowerCase().includes(f))
    .sort((a, b) => b.updated - a.updated);
  if (filtered.length === 0) {
    els.list.innerHTML = `<li style="padding:1rem;color:var(--ink-mute);font-size:.85rem">No notes yet. Create one to start writing.</li>`;
    return;
  }
  els.list.innerHTML = filtered.map(n => `
    <li class="note-item ${n.id === currentId ? "active" : ""}" data-id="${escapeHtml(n.id)}">
      <h4>${escapeHtml(n.title || "Untitled")}</h4>
      <p>${escapeHtml((n.body || "").slice(0, 60) || "No content")}</p>
    </li>
  `).join("");
  els.list.querySelectorAll(".note-item").forEach(item => {
    item.addEventListener("click", () => openNote(item.dataset.id));
  });
}

async function openNote(id) {
  const note = await getNote(id);
  if (!note) return;
  currentId = id;
  els.title.value = note.title || "";
  els.body.value = note.body || "";
  els.meta.textContent = `Updated ${formatDate(note.updated)}`;
  els.empty.hidden = true;
  els.pane.hidden = false;
  els.title.focus();
  await renderList(els.search.value);
}

function closeEditor() {
  currentId = null;
  els.title.value = ""; els.body.value = ""; els.meta.textContent = "";
  els.pane.hidden = true; els.empty.hidden = false;
}

async function createNote() {
  const now = Date.now();
  const note = { id: uid(), title: "", body: "", created: now, updated: now };
  await putNote(note);
  await renderList(els.search.value);
  await openNote(note.id);
}

async function saveCurrent() {
  if (!currentId) return;
  const existing = await getNote(currentId);
  if (!existing) return;
  const note = { ...existing, title: els.title.value, body: els.body.value, updated: Date.now() };
  await putNote(note);
  els.meta.textContent = `Updated ${formatDate(note.updated)}`;
  await renderList(els.search.value);
}

els.newBtn.addEventListener("click", createNote);
els.search.addEventListener("input", (e) => renderList(e.target.value));
let saveTimer = null;
function debouncedSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveCurrent, 400); }
els.title.addEventListener("input", debouncedSave);
els.body.addEventListener("input", debouncedSave);

els.exportOneBtn.addEventListener("click", async () => {
  if (!currentId) return;
  const note = await getNote(currentId);
  if (!note) return;
  download(`${slugify(note.title)}.md`, toMarkdown(note));
});

els.exportAllBtn.addEventListener("click", async () => {
  const notes = await getAllNotes();
  if (notes.length === 0) return;
  const combined = notes.sort((a, b) => a.created - b.created).map(toMarkdown).join("\n\n---\n\n");
  download(`fieldnotes-export-${new Date().toISOString().slice(0, 10)}.md`, combined);
});

els.deleteBtn.addEventListener("click", async () => {
  if (!currentId) return;
  if (!confirm("Delete this note? This cannot be undone.")) return;
  await deleteNote(currentId);
  closeEditor();
  await renderList(els.search.value);
});

(async function init() {
  document.getElementById("year").textContent = new Date().getFullYear();
  db = await openDB();
  await renderList();
})();
