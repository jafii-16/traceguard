const $ = (id) => document.getElementById(id);
let appData = {accounts:[], transactions:[]};
let currentPage = "overview";
let graphNodes = [], graphEdges = [], dragNode = null;

function money(v){return "₹" + Number(v).toLocaleString("en-IN");}
function toast(msg){const t=$("toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2600);}
async function api(url, options={}){const r=await fetch(url,{headers:{"Content-Type":"application/json"},...options});const d=await r.json();if(!r.ok)throw new Error(d.error||"Request failed");return d;}
function go(page){
 currentPage=page;document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
 $("page-"+page).classList.add("active");document.querySelectorAll(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
 const titles={overview:"Overview",accounts:"Accounts",transactions:"Transactions",network:"Network graph",bfs:"BFS traversal",dfs:"DFS traversal",flow:"Ford–Fulkerson",anomalies:"Anomaly rules",risk:"Risk & recommendations"};
 $("page-title").textContent=titles[page]||page;
 if(page==="network") drawGraph();
 if(page==="anomalies") loadAnomalies();
 if(page==="risk") loadRanking();
}
document.querySelectorAll(".nav-link").forEach(b=>b.addEventListener("click",()=>go(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.go)));

async function refresh(){
 appData=await api("/api/data");
 $("stat-accounts").textContent=appData.summary.account_count;
 $("stat-transactions").textContent=appData.summary.transaction_count;
 $("stat-value").textContent=money(appData.summary.total_value);
 const ranking=await api("/api/ranking");$("stat-flags").textContent=ranking.recommended_count;
 renderAccounts();renderTransactions();populateSelects();
 if(currentPage==="network")drawGraph();
}
function renderAccounts(){
 $("account-count").textContent=appData.accounts.length+" records";
 $("accounts-table").innerHTML=appData.accounts.map((a,i)=>`<tr><td class="mono">${String(i).padStart(2,"0")}</td><td class="mono">${a.acc_no}</td><td>${esc(a.name)}</td><td><span class="pill low">GRAPH NODE</span></td></tr>`).join("");
}
function renderTransactions(){
 $("transaction-count").textContent=appData.transactions.length+" records";
 $("transactions-table").innerHTML=appData.transactions.map(t=>`<tr><td class="mono">${String(t.id).padStart(3,"0")}</td><td class="mono">${t.from}</td><td class="mono">${t.to}</td><td>${money(t.amount)}</td></tr>`).join("");
}
function populateSelects(){
 const opts=appData.accounts.map(a=>`<option value="${a.acc_no}">${a.acc_no} · ${esc(a.name)}</option>`).join("");
 ["tx-from","tx-to","bfs-start","dfs-start","flow-source","flow-target"].forEach(id=>$(id).innerHTML=opts);
 if(appData.accounts.length>1)$("flow-target").selectedIndex=1;
}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
$("account-form").addEventListener("submit",async e=>{e.preventDefault();try{await api("/api/accounts",{method:"POST",body:JSON.stringify({acc_no:$("account-no").value,name:$("account-name").value})});$("account-form").reset();await refresh();toast("Account added to graph.");}catch(err){toast(err.message);}});
$("transaction-form").addEventListener("submit",async e=>{e.preventDefault();try{await api("/api/transactions",{method:"POST",body:JSON.stringify({from:$("tx-from").value,to:$("tx-to").value,amount:$("tx-amount").value})});$("transaction-form").reset();await refresh();toast("Transaction recorded.");}catch(err){toast(err.message);}});
$("reload-btn").addEventListener("click",async()=>{try{await api("/api/reset",{method:"POST"});await refresh();toast("Sample dataset reloaded.");}catch(e){toast(e.message);}});

function renderTraversal(data,kind){
 const out=$(kind+"-output");
 const items=data.visited.map((v,i)=>`<div class="visit-item"><b>${v.account}</b><small>${esc(v.name)}</small><small class="${kind==="bfs"?"level":""}">${kind==="bfs"?"LEVEL "+v.level:"DEPTH "+v.depth} · VISIT ${i+1}</small></div>`).join("");
 const metric=kind==="bfs"?`<div class="result-chip"><small>REACHABLE OTHER ACCOUNTS</small><b>${data.reachable}</b></div>`:`<div class="result-chip"><small>NETWORK SIZE VISITED</small><b>${data.network_size}</b></div>`;
 out.className="";out.innerHTML=`<div class="result-summary"><div class="result-chip"><small>ALGORITHM</small><b>${kind.toUpperCase()}</b></div><div class="result-chip"><small>START NODE</small><b>${data.start}</b></div>${metric}</div><p class="eyebrow">VISIT ORDER</p><div class="visit-list">${items}</div><p class="muted">${data.explanation}</p>`;
 drawAlgorithmGraph(kind+"-canvas",{kind,order:data.visited});
}
$("run-bfs").addEventListener("click",async()=>{try{const d=await api("/api/bfs?start="+$("bfs-start").value);renderTraversal(d,"bfs");}catch(e){toast(e.message);}});
$("run-dfs").addEventListener("click",async()=>{try{const d=await api("/api/dfs?start="+$("dfs-start").value);renderTraversal(d,"dfs");}catch(e){toast(e.message);}});
$("run-flow").addEventListener("click",async()=>{try{const d=await api(`/api/ford-fulkerson?source=${$("flow-source").value}&target=${$("flow-target").value}`);$("flow-output").className="";$("flow-output").innerHTML=`<div class="result-summary"><div class="result-chip"><small>MAXIMUM FLOW</small><b>${money(d.max_flow)}</b></div><div class="result-chip"><small>SOURCE → DESTINATION</small><b>${d.source} → ${d.target}</b></div><div class="result-chip"><small>AUGMENTING PATHS</small><b>${d.paths.length}</b></div></div><p class="eyebrow">AUGMENTING PATH DETAILS</p><div class="path-list">${d.paths.length?d.paths.map((p,i)=>`<div class="path-row"><span>Path ${i+1} · ${p.accounts.join(" → ")}</span><b>${money(p.bottleneck)}</b></div>`).join(""):"No augmenting path exists for this pair."}</div><p class="muted">${d.explanation}</p>`;drawAlgorithmGraph("flow-canvas",{kind:"flow",paths:d.paths,source:d.source,target:d.target});}catch(e){toast(e.message);}});

async function loadAnomalies(){
 try{const d=await api("/api/analysis");$("rules-grid").innerHTML=d.rules.map(r=>`<div class="rule-card"><span class="rule-id">${r.id}</span><h3>${r.name}</h3><p>${r.description}</p><div class="threshold">${r.threshold}</div><div class="rule-count">${r.count}<small style="font-size:10px;color:#8193a9;font-weight:500"> match(es)</small></div></div>`).join("");
 $("rule-table").innerHTML=d.profiles.map(p=>`<tr><td class="mono">${p.account}</td><td>${p.r1}</td><td>${p.r2}</td><td>${p.r3}</td><td>${p.r4}</td><td><b>${p.score}</b></td></tr>`).join("");
 await drawAlgorithmGraph("anomaly-canvas",{kind:"anomaly",flagged:d.profiles.filter(p=>p.score>0).map(p=>p.account)});
 }catch(e){toast(e.message);}
}
$("refresh-anomalies").addEventListener("click",loadAnomalies);
async function loadRanking(){
 try{const d=await api("/api/ranking");$("recommend-count").textContent=d.recommended_count+" recommended for review";
 $("ranking-table").innerHTML=d.rankings.map((p,i)=>`<tr><td class="mono">${String(i+1).padStart(2,"0")}</td><td><b>${p.account}</b><br><small>${esc(p.name)}</small></td><td><b>${p.score}</b></td><td><span class="pill ${p.risk.toLowerCase()}">${p.risk}</span></td><td>${money(p.sent)}</td><td>${money(p.received)}</td><td class="${p.score>=4?"recommended":"not-recommended"}">${p.score>=4?"Review suggested":"No score threshold"}</td></tr>`).join("");
 drawRiskChart(d.rankings);
 }catch(e){toast(e.message);}
}
$("refresh-ranking").addEventListener("click",loadRanking);

async function drawGraph(){
 const canvas=$("network-canvas"),ctx=canvas.getContext("2d"),rect=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
 canvas.width=rect.width*dpr;canvas.height=rect.height*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
 const w=rect.width,h=rect.height;
 const data=await api("/api/graph");graphEdges=data.edges;
 if(!graphNodes.length||graphNodes.length!==data.nodes.length){graphNodes=data.nodes.map((n,i)=>({...n,x:w/2+Math.cos(i*2*Math.PI/data.nodes.length)*Math.min(w,h)*.34,y:h/2+Math.sin(i*2*Math.PI/data.nodes.length)*Math.min(w,h)*.34}));}
 else graphNodes.forEach(n=>{const fresh=data.nodes.find(x=>x.id===n.id);if(fresh)n.name=fresh.name;});
 ctx.clearRect(0,0,w,h);
 // Subtle background grid
 ctx.strokeStyle="rgba(91,126,157,.10)";ctx.lineWidth=1;
 for(let x=0;x<w;x+=35){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}
 for(let y=0;y<h;y+=35){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
 const max=Math.max(...graphEdges.map(e=>e.amount),1);
 graphEdges.forEach(e=>{const a=graphNodes.find(n=>n.id===e.from),b=graphNodes.find(n=>n.id===e.to);if(!a||!b)return;
 const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len;
 const sx=a.x+ux*20,sy=a.y+uy*20,ex=b.x-ux*22,ey=b.y-uy*22;
 ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(ex,ey);ctx.strokeStyle="rgba(91,185,190,.52)";ctx.lineWidth=1+e.amount/max*3;ctx.stroke();
 const ang=Math.atan2(ey-sy,ex-sx);ctx.beginPath();ctx.moveTo(ex,ey);ctx.lineTo(ex-8*Math.cos(ang-.4),ey-8*Math.sin(ang-.4));ctx.lineTo(ex-8*Math.cos(ang+.4),ey-8*Math.sin(ang+.4));ctx.closePath();ctx.fillStyle="#65cbbb";ctx.fill();
 });
 graphNodes.forEach(n=>{ctx.beginPath();ctx.arc(n.x,n.y,16,0,Math.PI*2);ctx.fillStyle="#183d4a";ctx.fill();ctx.strokeStyle="#5de0d0";ctx.lineWidth=1.5;ctx.stroke();ctx.fillStyle="#e5f5f3";ctx.font="10px DM Mono";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(String(n.id).slice(-2),n.x,n.y);ctx.fillStyle="#8fa5b8";ctx.font="9px Manrope";ctx.fillText(n.name.length>16?n.name.slice(0,15)+"…":n.name,n.x,n.y+27);});
 $("graph-edge-count").textContent=graphEdges.length+" transaction edges";
}
$("network-canvas").addEventListener("pointerdown",e=>{const r=e.target.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;dragNode=graphNodes.find(n=>Math.hypot(n.x-x,n.y-y)<21)||null;if(dragNode)e.target.setPointerCapture(e.pointerId);});
$("network-canvas").addEventListener("pointermove",e=>{if(!dragNode)return;const r=e.target.getBoundingClientRect();dragNode.x=e.clientX-r.left;dragNode.y=e.clientY-r.top;drawGraph();});
$("network-canvas").addEventListener("pointerup",()=>dragNode=null);
window.addEventListener("resize",()=>{if(currentPage==="network")drawGraph();});
refresh().catch(e=>toast("Could not load app data: "+e.message));

// Shared graph renderer used by the algorithm-specific visualisations.
async function drawAlgorithmGraph(canvasId, options={}){
 const canvas=$(canvasId); if(!canvas) return;
 const data=await api('/api/graph');
 const rect=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
 const w=Math.max(rect.width,320),h=Math.max(rect.height,260);
 canvas.width=w*dpr;canvas.height=h*dpr;
 const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 ctx.fillStyle='#0d1724';ctx.fillRect(0,0,w,h);
 const nodes=data.nodes,edges=data.edges,n=nodes.length;
 const cx=w/2,cy=h/2,rx=Math.max(90,Math.min(w*.39,260)),ry=Math.max(75,Math.min(h*.34,145));
 const pos=new Map(nodes.map((node,i)=>[node.id,{x:cx+Math.cos(-Math.PI/2+i*2*Math.PI/n)*rx,y:cy+Math.sin(-Math.PI/2+i*2*Math.PI/n)*ry}]));
 const order=options.order||[],orderMap=new Map(order.map((v,i)=>[Number(v.account),{index:i+1,depth:options.kind==='bfs'?v.level:v.depth}]));
 const flagged=new Set((options.flagged||[]).map(Number));
 const hotEdges=new Set((options.paths||[]).flatMap(path=>path.accounts.slice(1).map((id,i)=>`${path.accounts[i]}-${id}`)));
 const maxAmount=Math.max(1,...edges.map(e=>e.amount));
 edges.forEach(e=>{
  const a=pos.get(e.from),b=pos.get(e.to);if(!a||!b)return;
  const key=`${e.from}-${e.to}`,hot=hotEdges.has(key);
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len;
  const sx=a.x+ux*19,sy=a.y+uy*19,ex=b.x-ux*23,ey=b.y-uy*23;
  ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(ex,ey);
  ctx.strokeStyle=hot?'#ffb45e':(options.kind==='anomaly'&&(flagged.has(e.from)||flagged.has(e.to))?'rgba(255,105,125,.62)':'rgba(105,139,165,.34)');
  ctx.lineWidth=hot?3:1+e.amount/maxAmount*2;ctx.stroke();
  const angle=Math.atan2(ey-sy,ex-sx);ctx.beginPath();ctx.moveTo(ex,ey);ctx.lineTo(ex-7*Math.cos(angle-.42),ey-7*Math.sin(angle-.42));ctx.lineTo(ex-7*Math.cos(angle+.42),ey-7*Math.sin(angle+.42));ctx.closePath();ctx.fillStyle=hot?'#ffb45e':'#7198aa';ctx.fill();
 });
 nodes.forEach(node=>{
  const pt=pos.get(node.id),visit=orderMap.get(Number(node.id)),isFlagged=flagged.has(Number(node.id));
  let fill='#193449',stroke='#638ca4';
  if(options.kind==='bfs'&&visit){const palette=['#245b70','#286b82','#347e91','#4c96a1','#76b5b1'];fill=palette[Math.min(visit.depth,palette.length-1)];stroke='#8be4d7';}
  if(options.kind==='dfs'&&visit){const palette=['#604c8d','#66539b','#7661ad','#8b78c1','#a494d2'];fill=palette[Math.min(visit.depth,palette.length-1)];stroke='#c5b3ff';}
  if(options.kind==='flow'&&(Number(node.id)===Number(options.source)||Number(node.id)===Number(options.target))){fill='#704b2a';stroke='#ffbd70';}
  if(options.kind==='anomaly'&&isFlagged){fill='#6a2e43';stroke='#ff8298';}
  ctx.beginPath();ctx.arc(pt.x,pt.y,17,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();ctx.lineWidth=2;ctx.strokeStyle=stroke;ctx.stroke();
  ctx.fillStyle='#f0f6fb';ctx.font='10px DM Mono';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(node.id).slice(-3),pt.x,pt.y);
  ctx.fillStyle='#a8b8c9';ctx.font='9px Manrope';ctx.fillText(node.name.length>15?node.name.slice(0,14)+'…':node.name,pt.x,pt.y+29);
  if(visit){ctx.beginPath();ctx.arc(pt.x+14,pt.y-14,8,0,Math.PI*2);ctx.fillStyle='#e8f3fa';ctx.fill();ctx.fillStyle='#102030';ctx.font='bold 9px DM Mono';ctx.fillText(String(visit.index),pt.x+14,pt.y-14);}
  if(options.kind==='anomaly'&&isFlagged){ctx.fillStyle='#ff9bab';ctx.font='8px DM Mono';ctx.fillText('FLAG',pt.x,pt.y-29);}
 });
}
function drawRiskChart(rankings){
 const canvas=$('risk-canvas');if(!canvas)return;
 const rect=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1,w=Math.max(rect.width,320),h=Math.max(rect.height,260);
 canvas.width=w*dpr;canvas.height=h*dpr;const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);ctx.fillStyle='#0d1724';ctx.fillRect(0,0,w,h);
 const rows=rankings.slice(0,12),left=58,right=24,top=20,rowH=Math.min(25,(h-42)/Math.max(rows.length,1)),max=Math.max(1,...rows.map(x=>x.score)),barW=w-left-right;
 ctx.font='9px DM Mono';ctx.textBaseline='middle';
 rows.forEach((r,i)=>{const y=top+i*rowH+rowH/2;ctx.fillStyle='#a9bacb';ctx.textAlign='right';ctx.fillText(String(r.account),left-9,y);ctx.fillStyle='#1c2e40';ctx.fillRect(left,y-6,barW,12);ctx.fillStyle=r.score>=4?'#ed758d':r.score>0?'#e9ad62':'#5d88a8';ctx.fillRect(left,y-6,barW*r.score/max,12);ctx.fillStyle='#dbe7f1';ctx.textAlign='left';ctx.fillText(String(r.score),Math.min(w-22,left+barW*r.score/max+7),y);});
 ctx.fillStyle='#778da4';ctx.textAlign='left';ctx.fillText('ACCOUNT',left-2,h-12);ctx.textAlign='right';ctx.fillText('RISK SCORE',w-right,h-12);
}
