const DATA_URL = "./sites.json";
const grid = document.querySelector("#project-grid");
const filters = document.querySelector("#filters");
const search = document.querySelector("#search");
let data = { sites: [], categories: [] };
let activeCategory = "Todos";

async function loadSites() {
  try {
    const response = await fetch(`${DATA_URL}?v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Não foi possível carregar os projetos.");
    data = await response.json();
    if (!Array.isArray(data.sites) || !Array.isArray(data.categories)) throw new Error("Formato de dados inválido.");
    render();
  } catch (error) {
    grid.innerHTML = `<div class="empty-state"><h3>Não foi possível carregar os projetos</h3><p>${escapeHtml(error.message)}</p></div>`;
  }
}
function escapeHtml(value="") { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function renderFilters() {
  const names = ["Todos", ...data.categories];
  filters.innerHTML = names.map(name => `<button class="filter ${activeCategory===name?"active":""}" type="button" data-category="${escapeHtml(name)}">${escapeHtml(name)}</button>`).join("");
  filters.querySelectorAll("button").forEach(button => button.addEventListener("click", () => { activeCategory=button.dataset.category; render(); }));
}
function render() {
  const term = search.value.trim().toLocaleLowerCase("pt-BR");
  const sites = data.sites.filter(site => site.enabled !== false)
    .filter(site => activeCategory === "Todos" || site.category === activeCategory)
    .filter(site => `${site.name} ${site.description} ${site.category}`.toLocaleLowerCase("pt-BR").includes(term))
    .sort((a,b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name,"pt-BR"));
  document.querySelector("#site-count").textContent = data.sites.filter(s=>s.enabled!==false).length;
  document.querySelector("#category-count").textContent = data.categories.length;
  document.querySelector("#year").textContent = new Date().getFullYear();
  renderFilters();
  document.querySelector("#empty").hidden = sites.length !== 0;
  grid.innerHTML = sites.map((site,index) => {
    const logo = site.logo ? `<img src="${escapeHtml(site.logo)}" alt="" loading="lazy" onerror="this.remove()">` : escapeHtml((site.name||"?").trim().charAt(0).toUpperCase());
    return `<article class="project-card" style="animation-delay:${Math.min(index*45,300)}ms">
      <div class="card-top"><div class="project-logo">${logo}</div><span class="category-tag">${escapeHtml(site.category)}</span></div>
      <h3>${escapeHtml(site.name)}</h3><p>${escapeHtml(site.description)}</p>
      <a class="card-link" href="${escapeHtml(site.url)}" target="_blank" rel="noopener noreferrer"><span>Acessar projeto</span><span>↗</span></a>
    </article>`;
  }).join("");
}
search.addEventListener("input", render);
loadSites();
