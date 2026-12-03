const API = (window.CENTRAL_API_URL || "").replace(/\/+$/,"");
let state = {sites:[],categories:[],theme:{accent:"#778bff"}};
let selectedFile = null;
const $ = id => document.getElementById(id);
const message = (id,text,error=false) => { const el=$(id); el.textContent=text; el.classList.toggle("error",error); };
async function api(path, options={}) {
  if (!API) throw new Error("Configure a URL da API em admin/admin.js (const CENTRAL_API_URL).");
  const response=await fetch(API+path,{credentials:"include",...options,headers:{"Content-Type":"application/json",...(options.headers||{})}});
  const body=await response.json().catch(()=>({error:"Resposta inválida do servidor."}));
  if(!response.ok) throw new Error(body.error||`Erro HTTP ${response.status}`);
  return body;
}
function showDashboard(show){$("login-panel").hidden=show;$("dashboard").hidden=!show;}
async function checkSession(){try{await api("/api/me");await refresh();showDashboard(true);}catch{showDashboard(false);}}
$("login-form").addEventListener("submit",async e=>{e.preventDefault();message("login-message","Entrando...");try{await api("/api/login",{method:"POST",body:JSON.stringify({password:$("password").value})});$("password").value="";await refresh();showDashboard(true);}catch(err){message("login-message",err.message,true);}});
$("logout").addEventListener("click",async()=>{try{await api("/api/logout",{method:"POST",body:"{}"});}finally{showDashboard(false);}});
async function refresh(){state=await api("/api/sites");render();}
function render(){
 $("total-sites").textContent=state.sites.length;
 $("category").innerHTML=state.categories.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join("");
 if(!$("category").value && state.categories.length)$("category").value=state.categories[0];
 $("accent-color").value=state.theme?.accent||"#778bff";
 $("site-list").innerHTML=state.sites.length?state.sites.slice().sort((a,b)=>(a.order??999)-(b.order??999)).map(s=>`<div class="site-row"><div class="site-initial">${s.logo?`<img src="${esc(s.logo)}" alt="">`:esc(s.name.charAt(0))}</div><div class="site-info"><strong>${esc(s.name)}</strong><small>${esc(s.category)} · ${s.enabled===false?"Oculto":"Publicado"}</small></div><div class="row-actions"><button class="secondary" data-edit="${esc(s.id)}">Editar</button><button class="secondary" data-up="${esc(s.id)}" title="Mover para cima">↑</button><button class="secondary" data-down="${esc(s.id)}" title="Mover para baixo">↓</button><button class="secondary" data-delete="${esc(s.id)}">Excluir</button></div></div>`).join(""):`<div class="empty">Nenhum site cadastrado.</div>`;
 $("category-list").innerHTML=state.categories.map(c=>`<span class="category-chip">${esc(c)} <button data-cat="${esc(c)}" aria-label="Excluir ${esc(c)}">×</button></span>`).join("");
 $("site-list").querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editSite(b.dataset.edit));
 $("site-list").querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>deleteSite(b.dataset.delete));
 $("site-list").querySelectorAll("[data-up]").forEach(b=>b.onclick=()=>moveSite(b.dataset.up,-1));
 $("site-list").querySelectorAll("[data-down]").forEach(b=>b.onclick=()=>moveSite(b.dataset.down,1));
 $("category-list").querySelectorAll("[data-cat]").forEach(b=>b.onclick=()=>removeCategory(b.dataset.cat));
}
function esc(v=""){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function resetForm(){ $("site-form").reset();$("site-id").value="";$("enabled").checked=true;$("logo-preview").hidden=true;$("cancel-edit").hidden=true;$("form-title").textContent="Adicionar site";selectedFile=null;}
function editSite(id){const s=state.sites.find(x=>x.id===id);if(!s)return;$("site-id").value=s.id;$("name").value=s.name;$("description").value=s.description;$("url").value=s.url;$("category").value=s.category;$("enabled").checked=s.enabled!==false;$("logo-preview").src=s.logo||"";$("logo-preview").hidden=!s.logo;$("form-title").textContent="Editar site";$("cancel-edit").hidden=false;selectedFile=null;window.scrollTo({top:0,behavior:"smooth"});}
$("cancel-edit").onclick=resetForm;
$("logo-file").addEventListener("change",e=>{selectedFile=e.target.files[0]||null;if(!selectedFile)return;if(selectedFile.size>1.5*1024*1024){message("form-message","Imagem maior que 1,5 MB.",true);selectedFile=null;e.target.value="";return;}const reader=new FileReader();reader.onload=()=>{$("logo-preview").src=reader.result;$("logo-preview").hidden=false;};reader.readAsDataURL(selectedFile);});
$("site-form").addEventListener("submit",async e=>{e.preventDefault();const btn=$("save-site");btn.disabled=true;message("form-message","Salvando alterações...");try{
 let logo=$("logo-preview").hidden?"":$("logo-preview").src;
 if(selectedFile){const encoded=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(",")[1]);r.onerror=reject;r.readAsDataURL(selectedFile);});const upload=await api("/api/upload",{method:"POST",body:JSON.stringify({filename:selectedFile.name,mime:selectedFile.type,data:encoded})});logo=upload.url;}
 const id=$("site-id").value||crypto.randomUUID();
 const site={id,name:$("name").value.trim(),description:$("description").value.trim(),url:$("url").value.trim(),category:$("category").value,logo,enabled:$("enabled").checked};
 const sites=state.sites.filter(s=>s.id!==id);const old=state.sites.find(s=>s.id===id);site.order=old?.order??(Math.max(0,...sites.map(s=>s.order||0))+1);sites.push(site);
 await api("/api/sites",{method:"PUT",body:JSON.stringify({...state,sites})});await refresh();resetForm();message("form-message","Site salvo e publicado no GitHub!");
 }catch(err){message("form-message",err.message,true);}finally{btn.disabled=false;}});
async function saveState(next,msgId){try{await api("/api/sites",{method:"PUT",body:JSON.stringify(next)});await refresh();message(msgId,"Alterações salvas no GitHub!");}catch(e){message(msgId,e.message,true);}}
async function deleteSite(id){const s=state.sites.find(x=>x.id===id);if(!s||!confirm(`Excluir "${s.name}"? Esta ação será registrada no GitHub.`))return;await saveState({...state,sites:state.sites.filter(x=>x.id!==id)},"form-message");}
async function moveSite(id,delta){const arr=state.sites.slice().sort((a,b)=>(a.order??999)-(b.order??999));const i=arr.findIndex(s=>s.id===id),j=i+delta;if(j<0||j>=arr.length)return;[arr[i],arr[j]]=[arr[j],arr[i]];arr.forEach((s,i)=>s.order=i+1);await saveState({...state,sites:arr},"form-message");}
$("add-category").onclick=async()=>{const name=$("new-category").value.trim();if(!name)return;if(state.categories.some(c=>c.toLowerCase()===name.toLowerCase()))return message("form-message","Essa categoria já existe.",true);await saveState({...state,categories:[...state.categories,name]},"form-message");$("new-category").value="";};
async function removeCategory(name){if(state.sites.some(s=>s.category===name))return message("form-message","Mova os sites desta categoria antes de excluí-la.",true);if(!confirm(`Excluir a categoria "${name}"?`))return;await saveState({...state,categories:state.categories.filter(c=>c!==name)},"form-message");}
$("save-theme").onclick=()=>saveState({...state,theme:{...state.theme,accent:$("accent-color").value}},"theme-message");
checkSession();
