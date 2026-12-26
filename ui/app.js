/* 기능: 상태 받기, 일 맡기기, 결재, 꾸미기 저장, 누르기. 3D 그림은 scene.js, 업무 화면의 모양은 pages.js에 있다. */
import {createOffice,ITEMS,FLOORS,WALLS,HAIRS,TONE,WORK,faceURL,itemURL} from "./scene.js";
import {makePages,md,esc,day,chip} from "./pages.js";
const $=s=>document.querySelector(s);
const cut=(s,n)=>s.length>n?s.slice(0,n-1)+"…":s;
let D=null,sel="lead",view="office",panel=null,kind="전체",online=false,office=null,no3d=false;

/* ── 직원과 상태 ── */
const people=()=>[{...D.팀장,id:"lead"},...D.직원];
const idx=p=>people().findIndex(q=>q.id===p.id);
const who=id=>people().find(p=>p.id===id);
const raw=id=>(id==="lead"?D.lead:D.staff[id])||{status:"대기 중"};
// 지금 도는 일에서 앞사람을 기다리는 직원. 서버가 알려 준 실제 상태로만 정한다
function st(id){
  const s=raw(id),R=D.running;if(!R||R.mode==="replay")return s;
  const busy=D.직원.filter(p=>p.id!==id&&WORK.has(raw(p.id).status));if(!busy.length)return s;
  const by=busy.map(p=>p.이름).join(", "),wait={...s,status:"다른 직원 기다리는 중",doing:by+" 직원의 일이 끝나기를 기다림"};
  if(id==="lead")return s.status==="실행 오류"?s:wait;
  const turn=R.mode==="revise"?[D.검수직원]:D.buttons.find(b=>b.id===R.button)?.차례||[];
  return turn.includes(id)&&!WORK.has(s.status)&&!((s.done||0)>=R.started)?wait:s;
}
// 직원에게 지금 걸려 있는 일
const chores=id=>{const wk=Date.now()/1000-7*864e2,own=o=>o.staff===id||id==="lead"&&(o.mode==="lead"||o.button==="weekly"),R=D.보고서;
  return{now:WORK.has(raw(id).status)?1:0,queue:D.queue.filter(own).length,
    todo:id===D.검수직원?R.filter(r=>r.status==="검수 대기").length:R.filter(r=>r.owner===id&&["검수 반려","수정 요청"].includes(r.status)).length,
    done:id===D.검수직원?D.reviews.length:R.filter(r=>r.owner===id&&r.updated>wk).length}};
const face=(p,s="")=>`<span class="face ${s}">${no3d?esc(p.이름[0]):`<img alt="" src="${faceURL(p,idx(p))}">`}</span>`;
// 주간보고.md 맨 위의 번호 목록 → 벽 보드
const three=()=>(D.주간보고?.text||"").split(/^##\s/m)[0].split("\n").map(l=>l.match(/^\d\.\s+(?:\*\*(.+?)\*\*|(.+))/)).filter(Boolean).slice(0,3).map(m=>(m[1]||m[2]).trim());

const newestId=t=>D.보고서.find(r=>r.type===t)?.id;
// 벽 칠판: 지금 숫자와 이번 주 볼 것
const board=()=>{const wk=Date.now()/1000-7*864e2,m=D.숫자;return{nums:[["전형 진행",m.진행.length+"명"],["결재할 것",P.needs().length+"건"],[`${m.늦음일수}일 초과`,m.늦음.length+"명"],["이번 주 끝냄",D.orders.filter(o=>o.status==="done"&&o.mode!=="replay"&&o.t>wk).length+"건"]],list:three(),bars:[["지원 전",["제안 전","제안 발송","커피챗 예정"],1],["서류",["서류 합격"]],["1차",["1차 예정","1차 완료"]],["2차",["2차 예정","2차 완료"]],["처우",["처우협의"]],["입사 예정",["입사 예정"]]].map(([t,S,k])=>[t,S.reduce((n,s)=>n+(m.단계별[s]||0),0),k||0])}};

/* ── 창, 알림 ── */
function show(t,h){$("#dt").textContent=t;$("#dd").innerHTML=h;if(!$("#dlg").open)$("#dlg").showModal();$("#dlg").scrollTop=0}
async function openFile(p){
  const u="/files/"+p.split("/").map(encodeURIComponent).join("/"),e=p.split(".").pop().toLowerCase();
  if(["xlsx","png","jpg","html"].includes(e))return window.open(u,"_blank","noopener");
  const r=await fetch(u);if(!r.ok)return toast("파일을 열지 못했습니다");
  const t=await r.text();show(p.split("/").pop(),e==="md"?`<div>${md(t)}</div>`:`<pre>${esc(t)}</pre>`);
}
function toast(t){const e=$("#toast");e.textContent=t;e.classList.add("on");clearTimeout(toast.h);toast.h=setTimeout(()=>e.classList.remove("on"),3200)}
async function post(u,b){
  try{const r=await fetch(u,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)}),j=await r.json();if(!j.ok)toast(j.why||"보내지 못했습니다");return j}
  catch{toast("사무실 서버가 꺼져 있습니다");return{ok:false}}
}

/* ── 사무실 ── */
function draw(){
  if(!office&&!no3d){try{office=createOffice($("#office"),{person,board:()=>go("report",newestId("weekly")),pick:p=>{if(p!==null)sel=typeof p==="string"?p:sel;panelDraw()},save:d=>post("/api/decor",d)})}catch(e){console.warn(e);no3d=true;$("#office").classList.add("flat")}}
  const P=people().map(p=>({...p,status:st(p.id).status,doing:st(p.id).doing,left:(l=>l.queue+l.todo)(chores(p.id))}));
  if(office){office.update({people:P,board:board(),decor:D.꾸미기});office.select(panel==="person"?sel:null)}
  else $("#flat").innerHTML='<p>이 브라우저에서는 3D 사무실을 그리지 못합니다. 직원을 눌러 일을 맡길 수는 있습니다.</p>'+P.map(p=>`<button class="btn" data-who="${esc(p.id)}">${esc(p.이름)} · ${esc(p.status)}</button>`).join("");
}
function person(id){sel=id;setPanel("person")}
function setPanel(p){
  if(panel==="decor"&&p!=="decor")office?.edit(false);
  if(p==="decor"&&panel!=="decor")office?.edit(true);
  panel=p;$("#panel").hidden=!p;$("#decorate").setAttribute("aria-pressed",p==="decor");$("#order").hidden=!!p;
  office?.select(p==="person"?sel:null);panelDraw();
}
function panelDraw(){$("#person").hidden=panel!=="person";$("#decor").hidden=panel!=="decor";if(panel==="person")side();if(panel==="decor")decorDraw()}

/* ── 오른쪽: 고른 직원 ── */
let more=false;
document.addEventListener("toggle",e=>{if(e.target.classList?.contains("more"))more=e.target.open},true);
function side(){
  const p=who(sel)||who("lead"),lead=p.id==="lead",w=st(p.id);
  $("#who").innerHTML=face(p,"l")+`<div><h2>${esc(p.이름)}</h2><p>${esc(p.직함)}</p>${chip(w.status)}</div>`;
  const l=chores(p.id);
  $("#doing").innerHTML=(w.doing&&(WORK.has(w.status)||w.status.startsWith("다른"))?`<p>${WORK.has(w.status)?"지금 하는 일: ":""}${esc(w.doing)}</p>`:WORK.has(w.status)?"":"<p>지금은 쉬고 있습니다.</p>")
    +[l.queue&&`다음에 할 일이 ${l.queue}건 있습니다.`,l.todo&&(p.id===D.검수직원?`검수를 기다리는 보고서가 ${l.todo}건 있습니다.`:`고쳐야 할 글이 ${l.todo}건 있습니다.`)].filter(Boolean).map(x=>`<p><b>${x}</b></p>`).join("");
  $("#text").placeholder=lead?"예: 이번 주에 먼저 챙길 후보를 정리해 줘":"예: "+(p.예시||"");
  $("#resumebox").hidden=!lead||!D.last_session;
  $("#queue").innerHTML=D.queue.length?`<p class="quiet">차례를 기다리는 일: ${D.queue.map(q=>esc(q.title||q.text)).join(", ")}</p>`:"";
  const jobs=D.buttons.filter(b=>b.담당===p.id);
  $("#jobs").innerHTML=jobs.length?"<h3>단추로 시키기</h3>"+jobs.map(b=>`<div class="item"><b>${esc(b.이름)}</b><button class="btn" data-run="${esc(b.id)}" ${b.없는자료.length?"disabled":""}>시작</button>${b.없는자료.length?`<p class="need">먼저 필요한 자료: ${b.없는자료.map(esc).join(", ")}</p>`:`<p>${esc(b.설명)}</p>`}</div>`).join(""):"";
  const mine=D.보고서.filter(r=>r.owner===p.id).slice(0,3),R=P.rulesOf(p.id),done=D.orders.filter(o=>o.staff===p.id||lead&&o.mode==="lead").slice(-4).reverse();
  $("#files").innerHTML=`<h3>결과 보기</h3>`+(p.id===D.검수직원?`<div class="item"><b>검수 결과</b><button class="btn" data-rep="REVIEW" ${D.reviews.length?"":"disabled"}>열기</button><p>모두 ${D.reviews.length}번 검수함</p></div>`:mine.map(r=>`<div class="item"><b>${esc(r.title)}</b><button class="btn" data-rep="${esc(r.id)}">열기</button><p>${day(r.updated)}, ${esc(P.live(r))}</p></div>`).join("")||'<p class="quiet">아직 낸 보고서가 없습니다.</p>')
    +`<details class="more" ${more?"open":""}><summary>이 직원 설정</summary><h3>앞으로 계속 지킬 것</h3>${R.length?`<ul class="mini">${R.map(r=>`<li>${esc(r.text)}${r.on?r.conflict?" (확인 필요)":"":" (꺼 둠)"}</li>`).join("")}</ul>`:'<p class="quiet">적어 두면 다음 일부터 늘 지킵니다.</p>'}${P.add(p.id,"예: 숫자에는 기준일을 붙여 줘")}<div class="opts"><button class="btn" data-view="rules">기준 고치기</button><button class="btn" data-manual="${esc(p.id)}">기본 규칙 읽기</button></div>`
    +(done.length?`<h3>지난 일</h3><ul class="mini">${done.map(o=>`<li>${esc(cut(o.title||o.text||"",40))} <small>${day(o.t)}${o.status==="error"?", 실행 오류":""}</small></li>`).join("")}</ul>`:"")
    +`<h3>이름과 소개</h3><div class="names"><label>이름<input id="nm" maxlength="12" data-keep="nm:${esc(p.id)}" value="${esc(p.이름)}"></label><label>소개<input id="nt" maxlength="40" data-keep="nt:${esc(p.id)}" value="${esc(p.직함)}"></label><button class="btn" data-rename="${esc(p.id)}">저장</button></div></details>`;
  refill($("#files"));
}

/* ── 오른쪽: 꾸미기 ── */
function decorDraw(){
  if(!office)return;const g=office.decor,k=office.pick,c=(on,a,t,x="")=>`<button class="opt ${on?"on":""}" ${a} aria-pressed="${on}" ${x}>${t}</button>`;
  let h="";
  if(k===null)h='<p class="quiet">책상이나 가구를 끌어서 옮기세요. 눌러서 고르면 돌리거나 치울 수 있습니다.</p>';
  else{const p=typeof k==="string"?who(k):null;
    h=`<div class="picked"><b>${esc(p?p.이름+" 자리":g.소품[k]?.[0])}</b><div class="opts">${c(0,'data-turn="1"',"왼쪽으로 돌리기")}${c(0,'data-turn="-1"',"오른쪽으로 돌리기")}${p?"":c(0,"data-del","치우기")}</div>`;
    if(p)h+=`<h3>머리 모양</h3><div class="opts">${Object.entries(HAIRS).map(([a,b])=>c(p.머리===a,`data-hair="${a}"`,b)).join("")}</div><h3>옷 색</h3><div class="opts"><input type="color" id="cloth" value="${esc(p.색)}" aria-label="옷 색">${c(p.안경,"data-glasses","안경")}</div>`;
    h+="</div>"}
  $("#picked").innerHTML=h;
  if(!$("#shop").children.length||$("#shop").dataset.k!==kind){$("#shop").dataset.k=kind;
    $("#kinds").innerHTML=["전체","일","쉼","초록","멋"].map(x=>c(x===kind,`data-kind="${x}"`,{전체:"전체",일:"업무",쉼:"휴식",초록:"식물과 동물",멋:"장식"}[x])).join("");
    $("#shop").innerHTML=Object.entries(ITEMS).filter(([,v])=>kind==="전체"||v.종류===kind).map(([n])=>`<button data-add="${n}"><img alt="" src="${itemURL(n)}"><span>${n}</span></button>`).join("")}
  $("#roomset").innerHTML=`<h3>벽 색</h3><div class="opts">${WALLS.map((x,i)=>`<button class="sw ${g.벽===x?"on":""}" data-wall="${x}" style="background:${x}" aria-label="${["흰색","크림","하늘","망고","연두","살구","네이비"][i]}" aria-pressed="${g.벽===x}"></button>`).join("")}</div><h3>바닥</h3><div class="opts">${FLOORS.map(x=>c(g.바닥===x,`data-floor="${x}"`,x)).join("")}</div><h3>시간</h3><div class="opts">${["낮","저녁"].map(x=>c(g.시간===x,`data-time="${x}"`,x)).join("")}</div>`;
}
async function look(x){const p=who(office.pick);if(!p)return;const r=p.id==="lead"?D.팀장:D.직원.find(s=>s.id===p.id);Object.assign(r,x);draw();panelDraw();await post("/api/look",{id:p.id,색:r.색,머리:r.머리,안경:!!r.안경})}

/* ── 업무 화면 ── */
const ui={f:{},num:null,tab:null,ask:"",scope:"once",edit:"",cand:null,mrep:null,rule:"",files:false};
let arg=null,ver=null,det=null,detKey="",last="";
const P=makePages({D:()=>D,who,face,people,ui});
const keep=new Map(); // 쓰던 글. 화면을 다시 그려도 남는다
function refill(root){for(const e of root.querySelectorAll("[data-keep]"))if(keep.has(e.dataset.keep))e.value=keep.get(e.dataset.keep)}
function put(h){
  if(h===last)return;last=h;const a=document.activeElement,k=a?.closest?.("#page")&&(a.dataset.keep||a.id),pos=k&&"selectionStart"in a?[a.selectionStart,a.selectionEnd]:null,y=scrollY;
  $("#page").innerHTML=h;refill($("#page"));dirtyMsg();
  if(k){const e=$("#page").querySelector(`[data-keep="${CSS.escape(k)}"]`)||document.getElementById(k);e?.focus({preventScroll:true});try{if(pos&&pos[0]!=null)e.setSelectionRange(...pos)}catch{}}scrollTo(0,y);
}
function dirtyMsg(){const m=$("#msg"),b=$("#savemsg");if(m&&b)b.hidden=m.value===m.defaultValue}
async function detail(id,v){
  const r=D.보고서.find(x=>x.id===id),k=[id,v,r?.updated,r?.status,r?.left,D.숫자.기준일,D.reviews.length].join();
  try{const q=await fetch(`/api/report?id=${encodeURIComponent(id)}${v?"&v="+v:""}`);if(!q.ok)throw 0;const d=await q.json();if((view==="report"?arg:msgId())!==id||(view==="report"&&(ver||null)!==(v||null)))return;det=d;detKey=k;pane(1)}catch{if(view==="report"&&arg===id){toast("보고서를 열지 못했습니다");go("report")}}
}
const msgId=()=>ui.mrep&&D.보고서.some(r=>r.id===ui.mrep)?ui.mrep:newestId("messages");
function pane(got){
  const n=P.needs().length;$("#napp").textContent=n||"";$("#napp").hidden=!n;
  if(view==="office"){last="";return}
  if(view==="appr")put(P.box());
  if(view==="log")put(P.log());
  if(view==="rules")put(P.rulesPage());
  if(view==="report"&&!arg)put(P.list());
  if(view==="report"&&arg==="REVIEW")put(P.reviewPage());
  else if(view==="report"&&arg||view==="letters"){const id=view==="report"?arg:msgId(),ok=det&&det.id===id&&(view==="letters"||!ver&&det.v===det.version||det.v===ver);
    put(view==="report"?P.report(ok?det:null):P.letters(ok?det:null));if(!got&&id)detail(id,view==="report"?ver:null)}
}
function go(v,a=null,w=null){
  const r=a&&D?.보고서.find(x=>x.id===a);if(v==="report"&&r?.type==="messages"&&!w){v="letters";ui.mrep=a;a=null}else if(v==="letters")ui.mrep=a||null;
  if(v!==view||a!==arg){ui.ask="";ui.edit=""}
  const h="#"+v+(a?"/"+a+(w?"/"+w:""):"");if(location.hash!==h)history.pushState(null,"",h);route(v,a,w);
}
function route(v,a,w){view=v;arg=a;ver=w;document.querySelectorAll("nav [data-view]").forEach(b=>b.toggleAttribute("aria-current",b.dataset.view===v));$("#officeview").hidden=v!=="office";$("#page").hidden=v==="office";$("#page").classList.toggle("wide",v==="letters"||v==="report");office?.show(v==="office");last="";if(v!=="office")scrollTo(0,0);if(D)pane()}
function fromHash(){const[v,a,w]=decodeURIComponent(location.hash.slice(1)).split("/");route(["appr","report","letters","log","rules"].includes(v)?v:"office",a||null,w?+w:null)}
addEventListener("popstate",fromHash);
function state(){
  const r=D?.running;$("#stop").hidden=!r;let t="모두 쉬고 있습니다. 직원을 눌러 보세요.";
  if(!online)t="사무실 서버와 연결이 끊겼습니다";
  else if(r){const s=Math.max(0,Math.floor(Date.now()/1000-r.started));t=`${cut(r.title||r.text,34)}, ${Math.floor(s/60)}분 ${s%60}초째`}
  $("#state").textContent=t;$("#status").dataset.s=!online?"rej":r?"work":"idle";
}
function all(){$("#name").textContent=D.회사;document.title=D.회사+" 사무실";draw();if(panel==="person")side();pane();state()}
async function load(){let d;try{d=await(await fetch("/api/state")).json()}catch{online=false;state();return}const first=!D;D=d;online=true;if(first)fromHash();all()}

/* ── 누르기 ── */
async function order(b){const j=await post("/api/order",b);if(j.ok)toast(j.position>1?`${j.position}번째 차례로 맡겼습니다`:"실제로 일했던 녹화를 빠르게 보여 드립니다");return j.ok}
async function send(){const t=$("#text").value.trim();if(!t)return $("#text").focus();$("#send").disabled=true;
  if(await order(sel==="lead"?{mode:"lead",text:t,resume:!$("#resumebox").hidden&&$("#resume").checked}:{mode:"direct",staff:sel,text:t}))$("#text").value="";$("#send").disabled=false}
$("#send").onclick=send;
$("#text").addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey))send()});
$("#stop").onclick=()=>post("/api/stop",{});
$("#dx").onclick=()=>$("#dlg").close();
$("#order").onclick=()=>{person("lead");$("#text").focus()};
$("#decorate").onclick=()=>setPanel(panel==="decor"?null:"decor");
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>setPanel(null));
$("#zin").onclick=()=>office?.zoom(.8);$("#zout").onclick=()=>office?.zoom(1.25);$("#zhome").onclick=()=>office?.home();
document.addEventListener("change",e=>{const t=e.target;if(t.id==="cloth")look({색:t.value.toUpperCase()});else if(t.name==="scope")ui.scope=t.value;else if(t.dataset.f&&t.type!=="search"){ui.f[t.dataset.f]=t.value;pane()}else if("pj"in t.dataset){ui.pj=t.value;pane()}else if("mrep"in t.dataset){ui.cand=null;go("letters",t.value)}});
document.addEventListener("input",e=>{const t=e.target;if(t.dataset.keep)/^n[mt]:/.test(t.dataset.keep)&&!t.value.trim()?keep.delete(t.dataset.keep):keep.set(t.dataset.keep,t.value);if(t.id==="msg")dirtyMsg();if(t.type==="search"){ui.f.q=t.value;pane()}});
addEventListener("beforeunload",e=>{if([...keep].some(([k,v])=>/^(msg|edit):/.test(k)&&v.trim()))e.preventDefault()});
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&panel&&!$("#dlg").open)return setPanel(null);
  if(panel!=="decor"||office?.pick===null||/INPUT|TEXTAREA/.test(e.target.tagName))return;
  const m={ArrowLeft:[-.2,0],ArrowRight:[.2,0],ArrowUp:[0,-.2],ArrowDown:[0,.2]}[e.key];
  if(m){e.preventDefault();office.move(...m)}else if(e.key==="Delete")office.remove()});
document.addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;const d=b.dataset;
  if(d.view)go(d.view);
  else if(d.rep){ui.cand=null;setPanel(null);go("report",d.rep,d.v?+d.v:null)}
  else if(d.who)person(d.who);
  else if(d.copytext){await navigator.clipboard.writeText(d.copytext);toast("제목을 복사했습니다")}
  else if(d.run){b.disabled=true;await order({mode:"button",button:d.run});b.disabled=false}
  else if(d.again){const o=D.orders.find(x=>x.id===d.again);await order(o.mode==="button"?{mode:"button",button:o.button,input:o.input}:{mode:o.mode,staff:o.staff,text:o.text})}
  else if(d.open)openFile(d.open);
  else if(d.num){ui.num=ui.num===d.num?null:d.num;pane()}
  else if(d.cat){ui.f.cat=d.cat;pane()}
  else if(d.tab){ui.tab=d.tab;pane()}
  else if("clear"in d){ui.f={};keep.delete("q");pane()}
  else if("files"in d){ui.files=!ui.files;pane()}
  else if("ask"in d){ui.ask=d.ask;ui.scope="once";pane();$("#askt")?.focus()}
  else if("edit"in d){keep.delete(`edit:${arg}:${det?.version}`);ui.edit=d.edit;pane()}
  else if(d.to)document.getElementById(d.to)?.scrollIntoView({behavior:"smooth",block:"start"});
  else if("cand"in d&&!d.revise){ui.cand=d.cand||null;ui.ask="";pane();if(innerWidth<=800)$(".letter")?.scrollIntoView();else if(scrollY>120)scrollTo(0,0)}
  else if(d.rv){const x=det?.id===d.rv?det:await(await fetch("/api/report?id="+encodeURIComponent(d.rv))).json();if(x.reviewbody)show(`${x.title} 검수 의견`,`<p>${esc(x.reviewbody.label)} ${chip(x.reviewbody.verdict)}</p>${md(x.reviewbody.body.replace(/^담당:.*$/m,""))}`)}
  else if(d.diff){const L=await(await fetch(`/api/diff?id=${encodeURIComponent(d.diff)}&a=${d.a}&b=${d.b}`)).json();
    show(`${d.a}번째와 ${d.b}번째 버전 비교`,L.some(x=>x[0]!==" ")?`<p class="quiet">바뀐 줄과 그 앞뒤만 보여 줍니다.</p><div class="diff">${L.map((x,i)=>x[0]!==" "||[-1,1].some(k=>L[i+k]&&L[i+k][0]!==" ")?`<div class="${x[0]==="+"?"new":x[0]==="-"?"old":""}"><i>${x[0]==="+"?"추가":x[0]==="-"?"삭제":""}</i><span>${esc(x[1])||"&nbsp;"}</span></div>`:"").join("")}</div>`:"<p>두 버전의 글이 같습니다.</p>")}
  else if(d.dec){const r=D.보고서.find(x=>x.id===d.id);if(d.dec==="승인"&&!d.c&&r.left>1&&!confirm(`아직 정하지 않은 메시지 ${r.left}건을 모두 승인할까요?`))return;
    const v=det?.id===d.id?det.version:r.version;b.disabled=true;const j=await post("/api/decide",{report:d.id,v,cand:d.c||null,decision:d.dec});b.disabled=false;if(j.ok)toast({승인:"승인했습니다",보류:"보류했습니다",반려:"반려했습니다"}[d.dec])}
  else if(d.revise){const k="ask:"+d.revise+(d.cand?"/"+d.cand:""),r=D.보고서.find(x=>x.id===d.revise),t=($("#askt").value||"").trim();if(!t)return $("#askt").focus();b.disabled=true;
    const j=await post("/api/revise",{report:d.revise,v:r.version,cand:d.cand||null,text:t,scope:ui.scope});b.disabled=false;if(j.ok){keep.delete(k);ui.ask="";toast("직원에게 전했습니다. 고친 뒤 검수를 거쳐 다시 올라옵니다");load()}}
  else if(d.check){const j=await post("/api/revise",{report:d.check,only:"review"});if(j.ok)toast("검수를 맡겼습니다")}
  else if(d.savemsg){const e=$("#msg"),k=e.dataset.keep,j=await post("/api/edit",{report:d.id,v:det.version,cand:d.savemsg,text:e.value});if(j.ok){keep.delete(k);toast("저장했습니다. 새 버전으로 남았어요");load()}}
  else if(d.saverep){const e=$("#edt"),k=e.dataset.keep,j=await post("/api/edit",{report:d.saverep,v:det.version,text:e.value});if(j.ok){keep.delete(k);ui.edit="";scrollTo(0,0);toast("저장했습니다. 새 버전으로 남았어요");load()}}
  else if("copy"in d){try{await navigator.clipboard.writeText($("#msg").value);toast("복사했습니다")}catch{$("#msg").select();toast(document.execCommand("copy")?"복사했습니다":"복사하지 못했습니다. 글을 직접 골라 복사해 주세요")}}
  else if(d.sent){const m=det.messages.find(x=>x.cand===d.sent);if(!confirm(`${d.sent}에게 보내셨나요? 오늘 날짜로 연락 기록을 남깁니다.${m.stage==="제안 전"?" 현황표의 단계도 «제안 발송»으로 바꿉니다.":""}`))return;const j=await post("/api/sent",{report:d.id,v:det.version,cand:d.sent});if(j.ok)toast("발송함으로 적었습니다")}
  else if(d.unsent){if(!confirm("발송 기록을 취소할까요? 현황표의 단계도 함께 되돌립니다."))return;const j=await post("/api/sent",{report:d.id,v:det.version,cand:d.unsent,undo:true});if(j.ok)toast("발송 기록을 취소했습니다")}
  else if(d.ruleadd){const x=b.previousElementSibling,j=await post("/api/rule",{act:"add",who:d.ruleadd,text:x.value});if(j.ok){keep.delete(x.dataset.keep);x.value="";toast("기준을 저장했습니다. 체험판이라 새로고침하면 사라집니다");load()}}
  else if("ruleedit"in d){keep.delete("rule:"+d.ruleedit);ui.rule=d.ruleedit;pane()}
  else if(d.rulesave){const j=await post("/api/rule",{act:"text",id:d.rulesave,text:$("#rt").value});if(j.ok){keep.delete("rule:"+d.rulesave);ui.rule="";load()}}
  else if(d.rule){if(d.rule==="del"&&!confirm("이 기준을 지울까요?"))return;await post("/api/rule",{act:d.rule,id:d.id})}
  else if("settings"in d){const j=await post("/api/settings",{늦음일수:+$("#late").value,재작업상한:+$("#redo").value});if(j.ok){keep.delete("late");keep.delete("redo");toast("저장했습니다")}}
  else if(d.manual)openFile(d.manual==="lead"?"사무실/팀장규칙.md":`.claude/agents/${d.manual}.md`);
  else if(d.rename){const j=await post("/api/look",{id:d.rename,이름:$("#nm").value,직함:$("#nt").value});if(j.ok){keep.delete("nm:"+d.rename);keep.delete("nt:"+d.rename);toast("저장했습니다");load()}}
  else if(d.kind){kind=d.kind;decorDraw()}
  else if(d.add){if(!office.add(d.add))toast("가구는 80개까지 놓을 수 있습니다")}
  else if(d.turn)office.turn(+d.turn*Math.PI/8);
  else if("del" in d)office.remove();
  else if(d.hair)look({머리:d.hair});
  else if("glasses" in d)look({안경:!who(office.pick).안경});
  else if(d.wall){office.set("벽",d.wall);decorDraw()}
  else if(d.floor){office.set("바닥",d.floor);decorDraw()}
  else if(d.time){office.set("시간",d.time);decorDraw()}
  else if(b.id==="reset"&&confirm("책상과 가구를 처음 모습으로 되돌릴까요? 지금 배치는 사라집니다."))office.reset();
});
document.addEventListener("click",async e=>{const a=e.target.closest("a[data-get]");if(!a)return;e.preventDefault();if(a.dataset.busy)return;a.dataset.busy=1;const t=a.textContent;a.textContent="만드는 중";
  try{const q=await fetch(a.href);if(!q.ok){const j=await q.json().catch(()=>({}));toast(j.why||"파일을 만들지 못했습니다")}else{const n=decodeURIComponent((q.headers.get("Content-Disposition")||"").split("''")[1]||"보고서"),u=URL.createObjectURL(await q.blob()),l=document.createElement("a");l.href=u;l.download=n;l.click();setTimeout(()=>URL.revokeObjectURL(u),5000)}}catch{toast("사무실 서버가 꺼져 있습니다")}
  a.textContent=t;delete a.dataset.busy});
const es=new EventSource("/api/events");let lt=0;
es.onopen=load;es.onerror=()=>{online=false;state()};
es.onmessage=e=>{if(!D)return;const m=JSON.parse(e.data);
  if(m.kind==="log"&&m.row.kind==="assign")office?.hand("lead",m.row.to);if(m.kind==="log"&&m.row.kind==="done"&&m.row.who!=="lead")office?.hand(m.row.who,"lead");
  if(m.kind==="staff"){D.staff[m.id]=m;draw();if(panel==="person")side()}else if(m.kind==="lead"){D.lead=m;draw();if(panel==="person")side()}
  else{clearTimeout(lt);lt=setTimeout(load,250)}};
setInterval(state,1000);
load();

const bar=document.querySelector(".demobar"),fitBar=()=>document.documentElement.style.setProperty("--bar",bar.offsetHeight+"px");new ResizeObserver(fitBar).observe(bar);fitBar();
window.demoSay=toast;document.querySelectorAll("[data-try]").forEach(b=>b.addEventListener("click",()=>{const k=b.dataset.try;if(k==="run"){go("office");person("candidate-writer")}else if(k==="decor"){go("office");setPanel("decor")}}));
