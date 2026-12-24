async function loadProjects() {
  const list = document.getElementById("project-list");
  try {
    const res = await fetch("projects.json");
    const projects = await res.json();
    list.innerHTML = projects.map(p => `
      <li>
        <a class="project-item" href="${escapeHtml(p.url)}" target="_blank" rel="noopener">
          <span class="project-num"></span>
          <div class="project-body">
            <h3>${escapeHtml(p.name)}</h3>
            <p>${escapeHtml(p.description)}</p>
            <div class="project-tags">
              ${(p.tags || []).map(t => `<span>${escapeHtml(t)}</span>`).join("")}
            </div>
          </div>
          <span class="project-cta">Open →</span>
        </a>
      </li>
    `).join("");
  } catch (err) {
    list.innerHTML = `<li style="padding:1.5rem 0;color:#8b3a2f">Failed to load projects.json</li>`;
    console.error(err);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

document.getElementById("year").textContent = new Date().getFullYear();
loadProjects();