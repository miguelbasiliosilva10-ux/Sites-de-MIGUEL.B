/**
 * Cloudflare Worker — API privada da Minha Central.
 * Secrets obrigatórios: GITHUB_TOKEN, ADMIN_PASSWORD, SESSION_SECRET.
 * Vars: GITHUB_OWNER, GITHUB_REPO, GITHUB_BRANCH, SITES_PATH, ASSETS_PATH, ALLOWED_ORIGIN.
 */
const COOKIE = "central_session";
const SESSION_SECONDS = 8 * 60 * 60;
const MAX_IMAGE_BYTES = 1572864;
const MIME_EXT = {"image/png":"png","image/jpeg":"jpg","image/webp":"webp","image/svg+xml":"svg"};

export default {
 async fetch(request, env) {
  const origin = request.headers.get("Origin");
  const allowed = env.ALLOWED_ORIGIN;
  const url = new URL(request.url);
  if (request.method === "OPTIONS") {
   if (!allowed || origin !== allowed) return new Response(null,{status:403});
   return new Response(null,{status:204,headers:corsHeaders(allowed)});
  }
  if (url.pathname.startsWith("/api/") && allowed && origin && origin !== allowed) return json({error:"Origem não autorizada."},403,allowed);
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET || !env.GITHUB_TOKEN || !env.GITHUB_OWNER || !env.GITHUB_REPO || !allowed) return json({error:"API não configurada. Verifique as variáveis do Worker."},500,allowed);
  try {
   if (url.pathname === "/api/login" && request.method === "POST") return await login(request,env,allowed);
   if (url.pathname === "/api/logout" && request.method === "POST") return json({ok:true},200,allowed,`${COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`);
   if (url.pathname === "/api/me" && request.method === "GET") { const s=await verifySession(request,env);return s?json({authenticated:true},200,allowed):json({error:"Não autenticado."},401,allowed); }
   if (url.pathname === "/api/sites" && request.method === "GET") { if(!await verifySession(request,env))return json({error:"Não autenticado."},401,allowed);const doc=await githubGet(env,env.SITES_PATH||"sites.json");return json(JSON.parse(atobUtf8(doc.content)),200,allowed); }
   if (url.pathname === "/api/sites" && request.method === "PUT") {
    if(!await verifySession(request,env))return json({error:"Não autenticado."},401,allowed);
    const body=await readJson(request,1024*1024);const clean=validateData(body);
    const path=env.SITES_PATH||"sites.json";const current=await githubGet(env,path);
    const result=await githubPut(env,path,JSON.stringify(clean,null,2)+"\n",current.sha,"Atualiza Minha Central de Sites");
    return json({ok:true,commit:result.commit?.sha},200,allowed);
   }
   if (url.pathname === "/api/upload" && request.method === "POST") {
    if(!await verifySession(request,env))return json({error:"Não autenticado."},401,allowed);
    const body=await readJson(request,2*1024*1024);const mime=String(body.mime||"").toLowerCase();if(!MIME_EXT[mime])return json({error:"Formato de imagem não permitido."},415,allowed);
    const bytes=base64ToBytes(String(body.data||""));if(!bytes.length||bytes.length>MAX_IMAGE_BYTES)return json({error:"Imagem vazia ou maior que 1,5 MB."},413,allowed);
    if(mime==="image/svg+xml" && /<script|onload\s*=|javascript:|<foreignObject/i.test(new TextDecoder().decode(bytes)))return json({error:"SVG contém conteúdo não permitido."},400,allowed);
    const safeName=String(body.filename||"imagem").normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g,"-").slice(0,70).replace(/\.[^.]+$/,"")||"imagem";
    const path=`${(env.ASSETS_PATH||"assets/logos").replace(/^\/|\/$/g,"")}/${Date.now()}-${safeName}.${MIME_EXT[mime]}`;
    let current=null;try{current=await githubGet(env,path);}catch(e){if(!String(e.message).includes("404"))throw e;}
    await githubPut(env,path,bytesToBase64(bytes),current?.sha||undefined,"Adiciona logotipo à Minha Central",true);
    const branch=env.GITHUB_BRANCH||"main";return json({ok:true,url:`https://raw.githubusercontent.com/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/${branch}/${path}`},200,allowed);
   }
   return json({error:"Rota não encontrada."},404,allowed);
  } catch(e) { return json({error:e.status===409?"O repositório foi alterado por outra operação. Atualize a página e tente novamente.":(e.message||"Erro interno.")},e.status||500,allowed); }
 }
};

function corsHeaders(origin){return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Credentials":"true","Access-Control-Allow-Methods":"GET,POST,PUT,OPTIONS","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin"};}
function json(data,status=200,origin,cookie){const h={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...(origin?corsHeaders(origin):{})};if(cookie)h["Set-Cookie"]=cookie;return new Response(JSON.stringify(data),{status,headers:h});}
async function readJson(req,max){const len=Number(req.headers.get("Content-Length")||0);if(len>max)throw Object.assign(new Error("Requisição muito grande."),{status:413});const text=await req.text();if(text.length>max)throw Object.assign(new Error("Requisição muito grande."),{status:413});try{return JSON.parse(text);}catch{throw Object.assign(new Error("JSON inválido."),{status:400});}}
async function login(req,env,origin){const b=await readJson(req,4096);if(typeof b.password!=="string"||!(await safeEqual(b.password,env.ADMIN_PASSWORD)))return json({error:"Senha incorreta."},401,origin);const payload=b64url(JSON.stringify({exp:Math.floor(Date.now()/1000)+SESSION_SECONDS,nonce:crypto.randomUUID()}));const sig=await hmac(payload,env.SESSION_SECRET);return json({ok:true},200,origin,`${COOKIE}=${payload}.${sig}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_SECONDS}`);}
async function verifySession(req,env){const cookie=req.headers.get("Cookie")||"";const m=cookie.match(new RegExp("(?:^|;\\s*)"+COOKIE+"=([^;]+)"));if(!m)return false;const parts=m[1].split(".");if(parts.length!==2)return false;const expected=await hmac(parts[0],env.SESSION_SECRET);if(!await safeEqual(parts[1],expected))return false;try{return JSON.parse(new TextDecoder().decode(unb64url(parts[0]))).exp>Date.now()/1000;}catch{return false;}}
async function hmac(value,secret){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return b64url(new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(value))));}
function b64url(value){const bytes=typeof value==="string"?new TextEncoder().encode(value):value;let s="";bytes.forEach(b=>s+=String.fromCharCode(b));return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
function unb64url(s){s=s.replace(/-/g,"+").replace(/_/g,"/");return Uint8Array.from(atob(s+"=".repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));}
async function safeEqual(a,b){const x=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(a));const y=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(b));const A=new Uint8Array(x),B=new Uint8Array(y);let d=0;for(let i=0;i<A.length;i++)d|=A[i]^B[i];return d===0;}
async function githubGet(env,path){const r=await fetch(`https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${path}?ref=${env.GITHUB_BRANCH||"main"}`,{headers:ghHeaders(env)});if(!r.ok)throw Object.assign(new Error(`GitHub GET: ${r.status} ${await r.text()}`),{status:r.status===404?404:502});return r.json();}
async function githubPut(env,path,content,sha,message,isBase64=false){const body={message,content:isBase64?content:btoa(unescape(encodeURIComponent(content))),branch:env.GITHUB_BRANCH||"main"};if(sha)body.sha=sha;const r=await fetch(`https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${path}`,{method:"PUT",headers:ghHeaders(env),body:JSON.stringify(body)});const result=await r.json().catch(()=>({}));if(r.status===409||r.status===422)throw Object.assign(new Error("Conflito ao atualizar o GitHub."),{status:409});if(!r.ok)throw Object.assign(new Error(result.message||`GitHub PUT: ${r.status}`),{status:502});return result;}
function ghHeaders(env){return {"Authorization":`Bearer ${env.GITHUB_TOKEN}`,"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"Minha-Central-de-Sites"};}
function atobUtf8(s){const binary=atob(s.replace(/\n/g,""));const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));return new TextDecoder().decode(bytes);}
function base64ToBytes(s){try{const raw=atob(s);return Uint8Array.from(raw,c=>c.charCodeAt(0));}catch{throw Object.assign(new Error("Imagem codificada inválida."),{status:400});}}
function bytesToBase64(bytes){let s="";for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(s);}
function validateData(d){
 if(!d||!Array.isArray(d.sites)||!Array.isArray(d.categories)||d.sites.length>300||d.categories.length>50)throw Object.assign(new Error("Dados inválidos ou limite excedido."),{status:400});
 const categories=[...new Set(d.categories.map(c=>cleanText(c,35)).filter(Boolean))];if(categories.length!==d.categories.length)throw Object.assign(new Error("Categorias repetidas ou inválidas."),{status:400});
 const ids=new Set();const sites=d.sites.map(s=>{const id=cleanText(s.id,80),name=cleanText(s.name,70),description=cleanText(s.description,220),category=cleanText(s.category,35),url=String(s.url||"").trim(),logo=String(s.logo||"");if(!id||ids.has(id)||!name||!description||!categories.includes(category))throw Object.assign(new Error("Um ou mais sites têm campos inválidos ou IDs repetidos."),{status:400});ids.add(id);let parsed;try{parsed=new URL(url);}catch{}if(!parsed||!["http:","https:"].includes(parsed.protocol))throw Object.assign(new Error(`URL inválida no site ${name}.`),{status:400});if(logo&&!/^(https:\/\/|\/)/i.test(logo))throw Object.assign(new Error("Endereço de logotipo inválido."),{status:400});return {id,name,description,category,url,logo,enabled:s.enabled!==false,order:Number.isFinite(Number(s.order))?Math.max(0,Math.min(10000,Number(s.order))):999};});
 return {version:1,updatedAt:new Date().toISOString(),categories,theme:{accent:/^#[0-9a-f]{6}$/i.test(d.theme?.accent||"")?d.theme.accent:"#778bff"},sites};
}
function cleanText(v,max){return typeof v==="string"?v.trim().replace(/[\u0000-\u001f]/g,"").slice(0,max):"";}
