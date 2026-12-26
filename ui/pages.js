/* 업무 화면: 보고서, 결재함, 후보자 메시지, 업무 기록, 업무 기준. 상태를 받아 글자(HTML)만 만든다. 누르기는 app.js가 맡는다. */
import {TONE} from "./scene.js";
export const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const day=t=>new Date(t*1000).toLocaleString("ko-KR",{month:"long",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});
const hm=t=>new Date(t*1000).toLocaleTimeString("ko-KR",{hour:"2-digit",minute:"2-digit",hour12:false});
const dateOf=t=>{const d=new Date(t*1000);return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};
export const chip=(t,x=t)=>`<span class="chip" data-s="${TONE(x)}">${esc(t)}</span>`;
const FMT={xlsx:"엑셀",docx:"워드",pdf:"PDF",pptx:"PPT"};
const exp=(id,f,v,c)=>`/api/export?id=${encodeURIComponent(id)}&fmt=${f}${v?"&v="+v:""}${c?"&cand="+c:""}`;
export const gets=(r,v,all="")=>r.fmt.map(f=>`<a class="btn" href="${exp(r.id,f,v)}" data-get>${all}${FMT[f]} 받기</a>`).join("");

/* ── 글 → HTML. [이름](보고/…md)는 그 보고서로 가는 단추가 된다 ── */
export function md(t,links={}){
  const L=t.replace(/\r/g,"").split("\n"),o=[];let i=0;
  const f=s=>esc(s).replace(/`([^`]+)`/g,"<code>$1</code>").replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>").replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>').replace(/\[([^\]]+)\]\(([^)\s]+\.md)\)/g,(m,a,b)=>{const id=links[b.replace(/^(\.\.?\/)+/,"")]||links["보고/"+b];return id?`<button class="link" data-rep="${esc(id)}">${a}</button>`:a}).replace(/(^|[\s(|])(https?:\/\/[^\s<)]+)/g,'$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
  while(i<L.length){const l=L[i];let m;
    if(l.startsWith("```")){const c=[];i++;while(i<L.length&&!L[i].startsWith("```"))c.push(L[i++]);i++;o.push(`<pre>${esc(c.join("\n"))}</pre>`);continue}
    if(l.startsWith("|")){const r=[];while(i<L.length&&L[i].startsWith("|"))r.push(L[i++]);const c=x=>x.trim().replace(/^\||\|$/g,"").split("|"),b=r.filter(x=>!/^\|[\s:|-]+$/.test(x));if(b.length)o.push(`<div class="tw"><table>${b.map((x,n)=>`<tr>${c(x).map(y=>n?`<td>${f(y.trim())}</td>`:`<th>${f(y.trim())}</th>`).join("")}</tr>`).join("")}</table></div>`);continue}
    if(m=l.match(/^(#{1,3})\s+(.*)/)){const n=m[1].length;o.push(`<h${n} id="s${i}">${f(m[2])}</h${n}>`);i++;continue}
    const R=/^\s*(?:[-*]|(\d+)\.)\s+/;
    if(m=l.match(R)){const n=m[1]?"ol":"ul",s=+m[1]>1?` start="${+m[1]}"`:"",a=[];while(i<L.length&&(m=L[i].match(R))&&(m[1]?"ol":"ul")===n)a.push(`<li>${f(L[i++].replace(R,""))}</li>`);o.push(`<${n}${s}>${a.join("")}</${n}>`);continue}
    if(l.trim()&&!/^-{3,}$/.test(l.trim()))o.push(`<p>${f(l.replace(/^>\s?/,""))}</p>`);i++}
  return o.join("");
}

export function makePages(c){ // c: {D(), who, face, ui, det()}
  const {who,face,ui}=c,$D=()=>c.D();
  const name=id=>who(id)?.이름||id;
  const newest=()=>{const m={};for(const r of $D().보고서)m[r.type]??=r;return m};
  const needs=()=>Object.values(newest()).filter(r=>["결재 대기","검수 반려"].includes(r.status));
  const live=r=>{const D=$D();if(r.status!=="검수 대기"||!D.running)return r.status;const w=D.staff[D.검수직원];return w?.status==="검수 중"&&r.updated>=D.running.started?"검수 중":r.status};
  const verdict=r=>r.review?chip("검수 "+r.review.verdict,r.review.verdict):r.by==="사람"?chip("사람이 고침","통과"):chip("검수 전","대기 중");

  /* 수정 요청 칸 */
  const ask=(id,cand)=>{const k=id+(cand?"/"+cand:"");if(ui.ask!==k)return"";const r=$D().보고서.find(r=>r.id===id);
    return `<div class="ask"><label for="askt"><b>무엇을 고칠까요?</b></label><textarea id="askt" data-keep="ask:${esc(k)}" placeholder="예: 두 번째 문단을 더 짧게 줄여 줘"></textarea>
    <fieldset><legend>어디까지 적용할까요?</legend>${[["once","이번 글에만"],["staff",`${esc(name(r.owner))} 직원의 다음 일에도`],["team","채용팀 모두에게"]].map(([v,t])=>`<label><input type="radio" name="scope" value="${v}" ${v===(ui.scope||"once")?"checked":""}> ${t}</label>`).join("")}</fieldset>
    <div class="acts"><button class="btn" data-ask="">닫기</button><button class="btn go" data-revise="${esc(id)}" data-cand="${esc(cand||"")}">고쳐 달라고 하기</button></div></div>`};
  const acts=(r,extra="")=>{const s=r.status,busy=s==="수정 중",old=s==="지난 보고서";if(busy)return'<p class="quiet">직원이 고치고 있습니다. 끝나면 검수를 거쳐 다시 올라옵니다.</p>';if(old)return"";
    const n=r.left!=null&&r.left>0;
    return `${extra}${!r.review&&r.by!=="사람"&&!$D().running?`<button class="btn go" data-check="${esc(r.id)}">검수 맡기기</button>`:""}<button class="btn" data-ask="${esc(r.id)}">수정 요청</button>${["승인 완료","최종 반려"].includes(s)?"":`${s==="보류"?"":`<button class="btn" data-dec="보류" data-id="${esc(r.id)}">보류</button>`}<button class="btn" data-dec="반려" data-id="${esc(r.id)}">반려</button><button class="btn navy" data-dec="승인" data-id="${esc(r.id)}" ${r.can?"":"disabled"}>${n?`남은 ${r.left}건 모두 승인`:"승인"}</button>`}`};

  /* ── 보고서 ── */
  const NUM=()=>{const m=$D().숫자,g=m.진행증감,todo=needs().length+m.늦음.length;
    return[["진행","전형 진행 중",m.진행.length,g==null?"지난주 자료 없음":g===0?"지난주와 같음":`지난주보다 ${Math.abs(g)}명 ${g>0?"늘어남":"줄어듦"}`],["신규","새로 적힌 후보",m.신규.length,m.비교일?`${m.비교일.slice(5).replace("-","/")} 이후`:"지난주 자료 없음"],
      ["늦음",`${m.늦음일수}일 넘게 머묾`,m.늦음.length,"단계에 머문 날수"],["처우","처우협의",m.처우.length,"진행 중에 포함"],["입사예정","입사 예정",m.입사예정.length,"진행 중에 포함"],["빈공고","후보 없는 공고",m.빈공고.length,`전체 ${m.공고별.length}건 중`],["할일","바로 확인할 일",todo,"결재와 늦은 후보"]]};
  const people=(rows,x="머문 날수")=>rows.length?`<div class="tw"><table><tr><th>후보</th><th>직무</th><th>단계</th><th>${x}</th><th>적합메모</th></tr>${rows.map(r=>`<tr><td><b>${esc(r.후보)}</b></td><td>${esc(r.직무)}</td><td>${esc(r.이전?r.이전+" → "+r.단계:r.단계)}</td><td>${r.일수}일</td><td>${esc(r.적합메모)||'<span class="quiet">비어 있음</span>'}</td></tr>`).join("")}</table></div>`:'<p class="quiet">해당하는 후보가 없습니다.</p>';
  const picked=()=>{const m=$D().숫자,k=ui.num;if(!k)return"";let h;
    if(k==="빈공고")h=m.빈공고.length?`<p class="quiet">채용을 계속하는 공고인지는 자료에 없습니다. 계속 뽑는다면 후보를 더 찾아야 합니다.</p><div class="tw"><table><tr><th>공고</th><th>직무</th><th>지원 전 후보</th></tr>${m.빈공고.map(p=>`<tr><td>${p.공고번호}</td><td>${esc(p.직무)}</td><td>${p.지원전?p.지원전+"명":"없음"}</td></tr>`).join("")}</table></div>`:'<p class="quiet">모든 공고에 진행 중인 후보가 있습니다.</p>';
    else if(k==="할일")h=(needs().map(r=>`<div class="todo"><span>${esc(r.title)}</span>${chip(r.status)}<button class="btn" data-rep="${esc(r.id)}">보기</button></div>`).join("")||'<p class="quiet">결재를 기다리는 보고서가 없습니다.</p>')+(m.늦음.length?"<h3>늦은 후보</h3>"+people(m.늦음):"");
    else h=people(m[k]);
    return `<div class="picks">${h}</div>`};
  const CATS=["전체","채용 현황","경쟁사 동향","채용공고 분석","후보자 메시지","주간 종합","검수 결과"];
  const reviewRow=()=>{const R=$D().reviews;return R.length?{id:"REVIEW",type:"review",cat:"검수 결과",owner:$D().검수직원,title:"채용팀 산출물 검수 결과",created:$D().검수시각,updated:$D().검수시각,summary:[...R].reverse().slice(0,3).map(r=>`${TITLE[r.key]||r.key} ${r.label}: ${r.verdict}`),fmt:["pdf"],status:"기록",need:[],find:R.map(r=>r.body).join(" ")}:null};
  const TITLE={"보고/채용현황.md":"채용 현황","보고/회사뉴스.md":"경쟁사 동향","보고/공고분석.md":"경쟁사 공고","보고/후보자메시지.md":"후보자 메시지","보고/주간보고.md":"주간 보고"};
  const sel=(k,label,opts)=>`<label>${label}<select data-f="${k}">${["전체",...opts].map(o=>`<option ${o===(ui.f[k]||"전체")?"selected":""}>${esc(o)}</option>`).join("")}</select></label>`;
  function list(){
    const D=$D(),all=[...D.보고서,reviewRow()].filter(Boolean).sort((a,b)=>b.updated-a.updated),f=ui.f,q=(f.q||"").trim().toLowerCase(),on=(k,v)=>!f[k]||f[k]==="전체"||f[k]===v;
    const L=all.filter(r=>on("cat",r.cat)&&on("staff",name(r.owner))&&on("status",r.status)&&on("review",r.review?.verdict||(r.type==="review"?"":"검수 전"))&&(!f.from||dateOf(r.updated)>=f.from)&&(!f.to||dateOf(r.updated)<=f.to)&&(!f.asof||r.asof===f.asof)&&(!q||(r.title+" "+r.summary.join(" ")+" "+r.find).toLowerCase().includes(q)));
    const n=NUM();
    return `<h2>이번 주 채용 브리핑</h2><p class="quiet">${D.숫자.기준일} 현황표로 계산했습니다. 숫자를 누르면 목록이 나옵니다.</p>
    <div class="nums">${n.map(([k,t,v,x])=>`<button data-num="${k}" aria-expanded="${ui.num===k}" class="${ui.num===k?"on":""}"><span>${t}</span><b>${v}</b><small>${x}</small></button>`).join("")}</div>${picked()}
    <h2 class="gap">보고서</h2><div class="opts" role="group" aria-label="종류">${CATS.map(x=>`<button class="opt ${x===(f.cat||"전체")?"on":""}" data-cat="${x}" aria-pressed="${x===(f.cat||"전체")}">${x}</button>`).join("")}</div>
    <div class="filters"><label class="q">찾기<input type="search" data-f="q" data-keep="q" value="${esc(f.q||"")}" placeholder="제목이나 내용"></label>${sel("staff","직원",[...new Set(all.map(r=>name(r.owner)))])}${sel("status","결재",[...new Set(all.map(r=>r.status))])}${sel("review","검수",["통과","수정 권고","확인 필요","반려","검수 전"])}
      <label>쓴 날<span><input type="date" data-f="from" value="${f.from||""}" aria-label="쓴 날 시작"> ~ <input type="date" data-f="to" value="${f.to||""}" aria-label="쓴 날 끝"></span></label><label>기준일<input type="date" data-f="asof" value="${f.asof||""}"></label>${Object.values(f).some(v=>v&&v!=="전체")?'<button class="btn" data-clear>조건 지우기</button>':""}</div>
    <div class="rows">${L.map(r=>`<article class="rep">${who(r.owner)?face(who(r.owner)):""}<div class="body"><h3><button class="link" data-rep="${esc(r.id)}">${esc(r.title)}</button></h3><p class="meta">${esc(name(r.owner))}, ${day(r.updated)}${r.period?`, ${r.period.replace(/\d{4}-/g,"")}`:""}${r.version>1?`, ${r.version}번째 버전`:""}</p>${r.summary.length?`<ul>${r.summary.slice(0,3).map(s=>`<li>${esc(s)}</li>`).join("")}</ul>`:""}</div>
      <div class="end"><div>${r.type==="review"?"":verdict(r)+" "+chip(live(r))}</div><div class="acts">${gets(r)}<button class="btn navy" data-rep="${esc(r.id)}">열기</button></div></div></article>`).join("")||`<p class="quiet empty">${all.length?"조건에 맞는 보고서가 없습니다.":"아직 보고서가 없습니다. 사무실에서 직원에게 일을 맡기면 여기에 쌓입니다."}</p>`}</div>`;
  }

  /* ── 보고서 한 편 ── */
  const bars=m=>{const now=m.단계별,old=m.지난단계별,S=Object.keys(now).filter(s=>now[s]||old?.[s]),max=Math.max(1,...S.flatMap(s=>[now[s],old?.[s]||0]));
    return `<figure class="chart"><figcaption><b>단계별 인원</b>${old?`<span class="key"><i class="n1"></i>${m.기준일}</span><span class="key"><i class="n0"></i>${m.비교일}</span>`:""}</figcaption>${S.map(s=>`<div class="bar" title="${s}: ${m.기준일} ${now[s]}명${old?`, ${m.비교일} ${old[s]}명`:""}"><span>${s}</span><div>${[["n1",now[s]],...(old?[["n0",old[s]]]:[])].map(([c,v])=>`<div class="t"><i class="${c}" style="width:${v/max*88}%"></i><em>${v}</em></div>`).join("")}</div></div>`).join("")}</figure>`};
  /* 공고별 진행: 후보가 한 명이라도 있는 공고 */
  const jobs=m=>{const L=m.공고별.filter(p=>p.진행+p.지원전).sort((a,b)=>b.진행-a.진행||b.지원전-a.지원전),max=Math.max(1,...L.map(p=>p.진행+p.지원전));
    return L.length?`<figure class="chart"><figcaption><b>공고별 진행 상황</b><span class="key"><i class="n1"></i>전형 진행 중</span><span class="key"><i class="n2"></i>지원 전</span></figcaption>${L.map(p=>`<div class="bar wide" title="${esc(p.공고번호)} ${esc(p.직무)}: 진행 중 ${p.진행}명, 지원 전 ${p.지원전}명"><span>${esc(p.직무)}</span><div class="t">${p.진행?`<i class="n1" style="width:${p.진행/max*70}%"></i>`:""}${p.지원전?`<i class="n2" style="width:${p.지원전/max*70}%"></i>`:""}<em>${[p.진행&&`진행 ${p.진행}`,p.지원전&&`지원 전 ${p.지원전}`].filter(Boolean).join(", ")}</em></div></div>`).join("")}<p class="quiet">진행 중 후보가 없는 공고는 모두 ${m.빈공고.length}건입니다.</p></figure>`:""};
  /* 회사가 답하거나 정할 차례인 후보가 그 단계에 머문 날수 */
  const waits=m=>{const L=m.기다림||[],max=Math.max(m.늦음일수*1.3,...L.map(r=>r.일수)),x=m.늦음일수/max*84;
    return L.length?`<figure class="chart"><figcaption><b>지금 단계에 머문 날수</b><span class="key"><i class="n1"></i>${m.늦음일수}일 이하</span><span class="key"><i class="n3"></i>${m.늦음일수}일 초과</span></figcaption>${L.map(r=>{const o=r.일수>m.늦음일수;return`<div class="bar wide" title="${esc(r.후보)} ${esc(r.직무)}, ${esc(r.단계)} ${r.일수}일째"><span><b>${esc(r.후보)}</b> ${esc(r.단계)}</span><div class="t lim" style="--x:${x}%"><i class="${o?"n3":"n1"}" style="width:${r.일수/max*84}%"></i><em>${r.일수}일${o?", 늦음":""}</em></div></div>`}).join("")}<p class="quiet">세로줄이 ${m.늦음일수}일입니다. 단계에 머문 날수이며, 연락하지 않은 날수가 아닙니다.</p></figure>`:""};
  const kpis=L=>`<div class="kpi">${L.map(([a,b])=>`<div><span>${a}</span><b>${b}</b></div>`).join("")}</div>`;
  const mkpi=m=>{const g=m.진행증감;return kpis([["전형 진행 중",m.진행.length+"명"],["지난주와 차이",g==null?"자료 없음":(g>0?"+":"")+g+"명"],[`${m.늦음일수}일 넘게 머묾`,m.늦음.length+"명"],["처우협의",m.처우.length+"명"],["입사 예정",m.입사예정.length+"명"],["후보 없는 공고",m.빈공고.length+"건"]])};
  /* ## 제목으로 나눈 묶음. 첫 묶음은 제목 앞의 글 */
  const parts=t=>{const a=t.split(/^##\s+/m);return[{t:"",b:a[0]},...a.slice(1).map(x=>{const i=x.indexOf("\n");return{t:(i<0?x:x.slice(0,i)).trim(),b:i<0?"":x.slice(i+1)}})]};
  const link=(u,t)=>/^https?:\/\//.test(u||"")?`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`:esc(t);
  const whole=(text,links)=>`<details class="full"><summary>직원이 쓴 글 전체 보기</summary><div class="doc">${md(text,links)}</div></details>`;

  /* 뉴스: 직원이 쓴 글에서 회사와 소식을 읽는다. 모양이 다르면 null을 돌려주고 글을 그대로 보여 준다 */
  function newsOf(text){
    const P=parts(text),items=[],cos=P[0].b.split("\n").filter(l=>l.startsWith("|")&&!/^\|[\s:|-]+$/.test(l)).slice(1).map(l=>l.replace(/^\||\|\s*$/g,"").split("|").map(x=>x.trim())).filter(r=>r.length>=2);
    for(const s of P.slice(1))for(const b of s.b.split(/^###\s+/m).slice(1)){
      const [h,...L]=b.split("\n"),m=h.match(/^\d+[.)]\s*(?:([^:]{1,12}):\s*)?(.+)$/);if(!m)continue;
      const it={co:s.t,kind:m[1]||"",title:m[2],fact:[],claim:[],read:[],etc:[]};
      for(const l of L){const k=l.match(/^\s*-\s*(?:\*\*)?([^:*]{2,8})(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.+)$/);if(!k){if(l.trim())it.etc.push(l.replace(/^\s*-\s*/,""));continue}
        const[,n,v]=k;if(n==="사실")(/회사 주장|회사의 주장/.test(v)?it.claim:it.fact).push(v);else if(/주장|회사 발표/.test(n))it.claim.push(v);else if(n==="해석")it.read.push(v);else if(n==="매체")it.media=v;else if(/게시일|발표일/.test(n))it.date=v;else if(n==="링크")it.url=(v.match(/https?:\/\/[^\s)>\]]+/)||[])[0];else it.etc.push(n+": "+v)}
      if(it.fact.length+it.claim.length)items.push(it)}
    return cos.length?{cos,items,miss:P.find(s=>/확인하지 못한/.test(s.t))}:null}
  const line=s=>md(s).replace(/^<p>|<\/p>$/g,"");
  const strip=N=>`<div class="strip">${N.cos.map(r=>{const n=(r[1].match(/^(\d+)건/)||[])[1];return`<div><span>${esc(r[0])}</span><b class="${n?"":"no"}">${n?n+"건":esc(r[1].replace(/\s*\(.*$/,""))}</b><small>${esc([(r[1].match(/\((.+)\)/)||[])[1],r[2]].filter(Boolean).join(". "))}</small></div>`}).join("")}</div>`;
  const news=N=>N.items.map(i=>`<article class="news"><div><b>${esc(i.co)}</b>${i.kind?`<span>${esc(i.kind)}</span>`:""}<small>${esc(i.date||"게시일 표기 없음")}</small><small>${line(i.media||"")}</small></div><div><h3>${link(i.url,i.title)}</h3>
      ${i.fact.length?`<h4>확인된 사실</h4><ul>${i.fact.map(x=>`<li>${line(x)}</li>`).join("")}</ul>`:""}${i.claim.length?`<h4>회사의 주장 (따로 검증하지 않음)</h4><ul>${i.claim.map(x=>`<li>${line(x)}</li>`).join("")}</ul>`:""}${i.etc.length?`<ul>${i.etc.map(x=>`<li>${line(x)}</li>`).join("")}</ul>`:""}${i.read.length?`<div class="read"><h4>채용 쪽 해석</h4>${i.read.map(x=>`<p>${line(x)}</p>`).join("")}</div>`:""}</div></article>`).join("");

  /* 공고 분석 */
  const cobars=p=>{const C=Object.keys(p.회사별),max=Math.max(1,...C.map(c=>p.회사별[c].건수||0));
    return `<figure class="chart"><figcaption><b>회사별 열린 공고</b><span class="key"><i class="n0"></i>전체</span><span class="key"><i class="n1"></i>우리와 겹침</span></figcaption>${C.map(c=>`<div class="bar" title="${esc(c)}: 전체 ${p.회사별[c].건수??"받지 못함"}, 우리와 겹침 ${p.겹침[c]}"><span>${esc(c)}</span><div>${p.회사별[c].건수==null?'<em class="quiet">받지 못함</em>':[["n0",p.회사별[c].건수],["n1",p.겹침[c]]].map(([k,v])=>`<div class="t"><i class="${k}" style="width:${v/max*88}%"></i><em>${v}</em></div>`).join("")}</div></div>`).join("")}</figure>`};
  const range=p=>{if(!p.우리.length)return"";const top=[...p.우리].sort((a,b)=>sum(p,b.no)-sum(p,a.no))[0].no,no=p.우리.some(u=>u.no===ui.pj)?ui.pj:top,u=p.우리.find(x=>x.no===no),R=p.직무비교.filter(r=>r.우리공고===no),max=Math.max(10,...R.map(r=>r.경력최대||0),(u.경력||0)),X=v=>v/max*100,ticks=[0,.25,.5,.75,1].map(k=>Math.round(max*k));
    return `<figure class="chart rng"><figcaption><b>요구 경력 비교</b><label class="inl">우리 직무<select data-pj aria-label="비교할 우리 직무">${p.우리.map(x=>`<option value="${x.no}" ${x.no===no?"selected":""}>${x.no} ${esc(x.직무)}</option>`).join("")}</select></label></figcaption>
      <p>우리 요건: ${esc(u.자격)}</p><div class="r axis"><span></span><div>${ticks.map(t=>`<em style="left:${X(t)}%">${t}년</em>`).join("")}</div><span></span></div>
      ${R.map(r=>`<div class="r" title="${esc(r.회사)}: 공고 ${r.공고수}건, 경력 ${r.경력최소==null?"표기 없음":`${r.경력최소}~${r.경력최대}년, 가운데 ${r.경력가운데}년`}"><span><b>${esc(r.회사)}</b> ${r.공고수}건</span><div class="track">${u.경력?`<u style="left:${X(u.경력)}%"></u>`:""}${r.경력최소==null?'<em class="none">경력 표기 없음</em>':`<i style="left:${X(r.경력최소)}%;width:${X(r.경력최대-r.경력최소)}%"></i><s style="left:${X(r.경력가운데)}%"></s>`}</div><span class="say">${r.경력최소==null?"":r.경력최소===r.경력최대?r.경력최소+"년":`${r.경력최소}~${r.경력최대}년, 가운데 ${r.경력가운데}년`}<small>${Object.entries(r.학위).map(([k,v])=>`${k==="표기 없음"?"학위 표기 없음":k+"부터"} ${v}`).join(", ")}</small></span></div>`).join("")}
      <p class="quiet">막대는 최소에서 최대, 점은 가운데 값${u.경력?`, 세로줄은 우리 요건 ${u.경력}년`:"입니다. 우리 공고에는 경력 연수 요건이 없음"}. 공고 제목의 낱말로 이은 것이라 하는 일이 꼭 같지는 않습니다.</p></figure>`};
  const sum=(p,no)=>p.직무비교.filter(r=>r.우리공고===no).reduce((a,r)=>a+r.공고수,0);
  const posts=(L,h)=>L.length?`<div class="tw"><table><tr><th>회사</th><th>공고</th><th>우리 직무</th><th>학위</th><th>경력</th><th>게시일</th></tr>${L.map(r=>`<tr><td>${esc(r.회사)}</td><td>${link(r.링크,r.제목)}<br><small class="quiet">${esc(r.지역)}</small></td><td>${esc(r.우리공고||"-")}</td><td>${esc(r.학위||"-")}</td><td>${r.경력?r.경력+"년":"표기 없음"}</td><td>${esc(r.게시일)}</td></tr>`).join("")}</table></div>`:`<p class="quiet">${h}</p>`;
  const skills=p=>{const max=Math.max(1,...p.역량.map(s=>s.공고수));return p.역량.length?`<figure class="chart"><figcaption><b>많이 나온 역량</b><span class="quiet">우리와 겹치는 공고 ${p.겹치는공고수}건 가운데</span></figcaption>${p.역량.map(s=>`<div class="bar" title="${esc(s.역량)}: ${esc(Object.entries(s.회사별).map(([c,n])=>c+" "+n).join(", "))}"><span>${esc(s.역량)}</span><div class="t"><i class="n1" style="width:${s.공고수/max*88}%"></i><em>${s.공고수}</em></div></div>`).join("")}</figure>`:""};
  function postings(d,text){const p=d.p,look=parts(text).find(s=>/살펴볼/.test(s.t)),bad=Object.entries(p.회사별).filter(([,i])=>i.상태!=="받음").map(([c])=>c);
    return `${bad.length?`<p class="note">${esc(bad.join(", "))} 공고는 받지 못했습니다. 아래 숫자에 들어 있지 않습니다.</p>`:""}${kpis([["열린 공고",p.전체+"건"],["우리와 겹침",p.겹치는공고수+"건"],...(p.비교일?[["새 공고",p.수.새+"건"],["내려간 공고",p.수.내려감+"건"],["요건이 바뀜",p.수.바뀜+"건"]]:[["최근 30일 게시",p.수.최근+"건"]])])}
      ${look?`<section><h2>${esc(look.t)}</h2><div class="doc">${md(look.b,d.links)}</div></section>`:""}
      ${p.비교일?`<section><h2>요건이 바뀐 공고</h2><p class="quiet">${p.비교일} 저장본과 비교했습니다.</p>${p.바뀜.map(r=>`<div class="chg"><h3>${esc(r.회사)} ${link(r.링크,r.제목)}${r.우리공고?` <small>${esc(r.우리공고)}</small>`:""}</h3>${r.항목.length?`<p><b>${r.항목.map(esc).join(", ")}</b></p>`:""}${r.추가.map(x=>`<p><span class="pm">추가</span>${esc(x)}</p>`).join("")}${r.빠짐.map(x=>`<p><span class="pm">빠짐</span>${esc(x)}</p>`).join("")}</div>`).join("")||'<p class="quiet">바뀐 공고가 없습니다.</p>'}</section>
        <section><h2>새 공고 (우리와 겹치는 것)</h2>${posts(p.새,"우리와 겹치는 새 공고가 없습니다.")}</section><section><h2>내려간 공고 (우리와 겹치는 것)</h2><p class="quiet">채용 완료가 아니라 취소나 보류일 수 있습니다.</p>${posts(p.내려감,"우리와 겹치는 내려간 공고가 없습니다.")}</section>`:""}
      ${range(p)}${cobars(p)}${skills(p)}${p.비교일?"":`<section><h2>최근에 처음 올라온 공고 ${p.최근.length}건</h2><p class="quiet">비교할 지난 저장본이 아직 없어 사이트에 적힌 처음 게시일로 골랐습니다. 우리와 겹치는 것 가운데 가장 최근 것입니다.</p>${posts(p.최근,"최근 30일 안에 올라온 공고가 없습니다.")}</section>`}${whole(text,d.links)}`}

  /* 주간 보고: 할 일 → 숫자 → 그래프 → 소식 → 직원이 쓴 글 */
  function weekly(d,text){const S=parts(text),find=r=>S.find(s=>r.test(s.t)),todo=[find(/먼저 할 일/),find(/정해 주실/)].filter(Boolean),N=d.news&&newsOf(d.news),m=d.m,p=d.p,go=(id,t)=>id?`<button class="link" data-rep="${esc(id)}">${t}</button>`:"";
    const u=p&&p.우리.length?p.우리.map(x=>x.no):null;
    return `${todo.length?`<div class="two">${todo.map(s=>`<section><h2>${esc(s.t)}</h2><div class="doc">${md(s.b,d.links)}</div></section>`).join("")}</div>`:""}
      ${m?`<section><h2>채용 현황 ${go(d.mfrom,"자세히")}</h2>${mkpi(m)}<div class="two">${bars(m)}<div>${jobs(m)}${waits(m)}</div></div></section>`:""}
      ${N?`<section><h2>경쟁사 소식 ${go(d.newsfrom,"자세히")}</h2>${strip(N)}${N.items.length?`<ul class="heads">${N.items.map(i=>`<li><b>${esc(i.co)}</b> ${link(i.url,i.title)} <small>${esc(i.kind)}${i.date?`, ${esc(i.date)}`:""}</small></li>`).join("")}</ul>`:""}</section>`:""}
      ${p?`<section><h2>경쟁사 공고 ${go(d.pfrom,"자세히")}</h2>${kpis([["열린 공고",p.전체+"건"],["우리와 겹침",p.겹치는공고수+"건"],...(p.비교일?[["새 공고",p.수.새+"건"],["내려간 공고",p.수.내려감+"건"],["요건이 바뀜",p.수.바뀜+"건"]]:[["최근 30일 게시",p.수.최근+"건"]])])}${u?range(p):""}</section>`:""}
      <section class="acc"><h2>팀장이 쓴 글</h2>${S.slice(1).filter(s=>!todo.includes(s)).map(s=>`<details><summary>${esc(s.t.replace(/[*`]/g,""))}</summary><div class="doc">${md(s.b,d.links)}</div></details>`).join("")}</section>`}

  function report(d){
    if(!d)return'<p class="quiet empty">보고서를 여는 중입니다.</p>';
    const old=d.v!==d.version,r={...d};
    const toc=[...d.text.matchAll(/^##\s+(.+)$/gm)].map(m=>[d.text.slice(0,m.index).split("\n").length-1,m[1]]);
    let top="",text=d.text;
    if(d.type==="pipeline"&&d.m){const m=d.m;top=`${mkpi(m)}${bars(m)}${jobs(m)}${waits(m)}
      <section><h2>먼저 할 일</h2>${m.늦음.length?`<p>단계에 머문 날수이며, 연락하지 않은 날수가 아닙니다. 최근에 연락했는지 확인한 뒤 안내할지 정하세요.</p>${people(m.늦음)}`:`<p class="quiet">${m.늦음일수}일을 넘긴 후보가 없습니다.</p>`}</section>
      <section><h2>단계가 바뀐 후보 ${m.바뀜.length}명</h2>${people(m.바뀜,"지금 단계 날수")}</section><section><h2>새로 적힌 후보 ${m.신규.length}명</h2>${people(m.신규)}</section>
      <section><h2>진행 중 후보가 없는 공고 ${m.빈공고.length}건</h2><p>채용을 계속하는 공고인지는 자료에 없습니다. 계속 뽑는다면 후보를 더 찾아야 합니다.</p><p>${m.빈공고.map(p=>`${esc(p.직무)}${p.지원전?` (지원 전 ${p.지원전}명)`:""}`).join(", ")||"없음"}</p></section>`}
    if(d.type==="weekly"){const i=text.search(/^##\s/m),head=i<0?text:text.slice(0,i),items=[...head.matchAll(/^\d\.\s+(?:\*\*(.+?)\*\*)?\s*(.*)$/gm)];
      if(items.length){top=`<section class="three"><h2>이번 주 볼 것</h2><ol>${items.map(x=>`<li><b>${esc(x[1]||"")}</b><p>${esc(x[2].replace(/\*\*|`/g,""))}</p></li>`).join("")}</ol></section>`;text=head.replace(/^#\s.*$/m,"").replace(/^\d\.\s.*$/gm,"").replace(/[^\n]/g,"")+(i<0?"":text.slice(i))}}
    else text=text.replace(/^#\s.*$/m,"");
    const rv=d.reviewbody,N=d.type==="news"?newsOf(text):null;
    let shown=null; // 업무마다 다른 화면. 읽을 수 없는 모양이면 null로 두고 글을 그대로 보여 준다
    if(d.type==="pipeline"&&d.m)shown=top+whole(text,d.links);
    else if(N)shown=`${strip(N)}${N.items.length?news(N):'<p class="quiet">이번 기간에 확인된 소식이 없습니다. 찾은 범위에 없다는 뜻입니다.</p>'}${N.miss?`<section class="miss"><h2>${esc(N.miss.t)}</h2><div class="doc">${md(N.miss.b,d.links)}</div></section>`:""}${whole(text,d.links)}`;
    else if(d.type==="postings"&&d.p)shown=postings(d,text);
    else if(d.type==="weekly"&&(d.m||d.p||d.news)&&/^##\s/m.test(text))shown=top+weekly(d,text);
    return `<p><button class="link back" data-view="report">보고서 목록</button></p>
    <header class="rh"><div><h2>${esc(d.title)}</h2><p class="meta">${esc(name(d.owner))}, ${day(d.versions.find(v=>v.v===d.v).t)} / 기준일 ${d.asof||"표기 없음"}${d.period?` / 기간 ${d.period}`:""}</p><div>${old?chip(`${d.v}번째 버전(지난 글)`,"대기 중"):verdict(d)+" "+chip(live(d))}</div></div><div class="acts">${gets(d,old?d.v:0)}</div></header>
    ${old?`<p class="note">지난 버전을 보고 있습니다. <button class="link" data-rep="${esc(d.id)}">지금 버전 보기</button></p>`:`<div class="bar2 acts">${acts(r,ui.edit===d.id?"":d.status==="지난 보고서"||d.status==="수정 중"?"":`<button class="btn" data-edit="${esc(d.id)}">직접 고치기</button>`)}</div>${ask(d.id)}`}
    <div class="cols"><div class="main">${ui.edit===d.id&&!old?`<div class="editor"><label for="edt"><b>글 고치기</b></label><p class="quiet">저장하면 새 버전이 되고, 결재를 다시 합니다.</p><textarea id="edt" data-keep="edit:${esc(d.id)}:${d.v}">${esc(d.text)}</textarea><div class="acts"><button class="btn" data-edit="">그만두기</button><button class="btn navy" data-saverep="${esc(d.id)}">저장</button></div></div>`:shown??`${top}<div class="doc">${md(text,d.links)}</div>`}</div>
    <aside class="rail">${toc.length>3&&!shown&&ui.edit!==d.id?`<h3>차례</h3><ul class="toc">${toc.map(([i,t])=>`<li><button class="link" data-to="s${i}">${esc(t.replace(/[*`]/g,""))}</button></li>`).join("")}</ul>`:""}
      <h3>검수 의견</h3>${rv?`<p>${esc(rv.label)} ${chip(rv.verdict)}<br><small>${day(rv.t)}</small></p><button class="btn" data-rv="${esc(d.id)}">의견 읽기</button>`:'<p class="quiet">아직 검수하지 않았습니다.</p>'}
      <h3>버전</h3><ul class="vers">${[...d.versions].reverse().map(v=>`<li><button class="link" data-rep="${esc(d.id)}" data-v="${v.v}" ${v.v===d.v?'aria-current="true"':""}>${v.v}번째</button> <small>${v.by==="사람"?"사람":"직원"}, ${day(v.t)}</small>${v.reason?`<p>${esc(v.reason)}</p>`:""}${v.v>1?`<button class="link" data-diff="${esc(d.id)}" data-a="${v.v-1}" data-b="${v.v}">앞 버전과 비교</button>`:""}</li>`).join("")}</ul>
      ${d.history.length?`<h3>결재 이력</h3><ul class="vers">${[...d.history].reverse().slice(0,8).map(h=>`<li>${esc(h.cand||"")} ${esc(h.decision)} <small>${day(h.t)}</small>${h.note?`<p>${esc(h.note)}</p>`:""}</li>`).join("")}</ul>`:""}
      ${d.related.length?`<h3>관련 보고서</h3><ul class="vers">${d.related.map(x=>`<li><button class="link" data-rep="${esc(x.id)}">${esc(x.title)}</button></li>`).join("")}</ul>`:""}
      ${d.src.length?`<h3>바탕 자료</h3><ul class="vers">${d.src.map(s=>`<li>${esc(s.replace(/^자료\/|^보고\/|\.\w+$|\/$/g,""))}</li>`).join("")}</ul>`:""}</aside></div>`;
  }
  const reviewPage=()=>`<p><button class="link back" data-view="report">보고서 목록</button></p><header class="rh"><div><h2>채용팀 산출물 검수 결과</h2><p class="meta">최근 검수부터 보여 줍니다.</p></div><div class="acts"><a class="btn" href="${exp("REVIEW","pdf")}" data-get>PDF 받기</a></div></header>${[...$D().reviews].reverse().map(r=>`<section class="rvw"><h3>${esc(TITLE[r.key]||r.key)} ${esc(r.label)} ${chip(r.verdict)}</h3><div class="doc">${md(r.body.replace(/^담당:.*$/m,""))}</div></section>`).join("")}`;

  /* ── 결재함 ── */
  const TABS=["볼 것","검수 전","수정 중","보류","승인 완료","반려","전체","처리 이력"];
  const tabOf=r=>({"결재 대기":"볼 것","검수 반려":"볼 것","검수 대기":"검수 전","검수 중":"검수 전","수정 요청":"수정 중","수정 중":"수정 중","보류":"보류","승인 완료":"승인 완료","최종 반려":"반려"}[r.status]);
  function box(){
    const D=$D(),t=ui.tab||"볼 것",rank=r=>({급함:0,먼저:1,보통:2})[r.urgent?.단계]??3,A=D.보고서.filter(r=>t==="전체"?1:tabOf(r)===t).sort((a,b)=>t==="볼 것"?rank(a)-rank(b):0),n=x=>D.보고서.filter(r=>tabOf(r)===x).length;
    const H=D.log.filter(r=>["approve","sent","edit"].includes(r.kind)).reverse();
    return `<h2>결재함</h2><p class="quiet">승인해도 후보자에게 보내지지 않습니다. 보내는 일은 직접 하시고, 보낸 뒤 «발송함»으로 적어 주세요.</p><div class="opts" role="group" aria-label="상태">${TABS.map(x=>`<button class="opt ${x===t?"on":""}" data-tab="${x}" aria-pressed="${x===t}">${x}${["전체","처리 이력"].includes(x)||!n(x)?"":" "+n(x)}</button>`).join("")}</div>
    ${t==="처리 이력"?`<div class="rows">${H.map(r=>`<div class="ev big"><time>${day(r.t)}</time><span>${esc(r.text)}</span></div>`).join("")||'<p class="quiet empty">아직 처리한 것이 없습니다.</p>'}</div>`:
    `<div class="rows">${A.map(r=>`<article class="rep ap">${who(r.owner)?face(who(r.owner)):""}<div class="body"><h3><button class="link" data-rep="${esc(r.id)}">${esc(r.title)}</button></h3><p class="meta">${esc(name(r.owner))}, ${day(r.updated)} 제출${r.fixes?`, ${r.fixes}번 고침`:""}</p><div>${r.urgent?`<span class="urg" data-u="${r.urgent.단계}">${r.urgent.단계}</span> `:""}${verdict(r)} ${chip(live(r))}</div>${r.urgent?.이유.length?`<p class="why">${esc(r.urgent.이유.join(", "))}</p>`:""}
      <ul>${r.summary.map(s=>`<li>${esc(s)}</li>`).join("")}</ul>${r.need.length?`<p class="need">확인할 것: ${r.need.map(esc).join(", ")}</p>`:""}
      <div class="acts"><button class="btn" data-rep="${esc(r.id)}">내용 보기</button>${r.review?`<button class="btn" data-rv="${esc(r.id)}">검수 의견</button>`:""}${r.version>1?`<button class="btn" data-diff="${esc(r.id)}" data-a="${r.version-1}" data-b="${r.version}">앞 버전과 비교</button>`:""}${acts(r)}</div>${ask(r.id)}</div></article>`).join("")||`<p class="quiet empty">${t==="볼 것"?"지금 결재할 것이 없습니다.":"여기에 해당하는 보고서가 없습니다."}</p>`}</div>`}`;
  }

  /* ── 후보자 메시지 ── */
  const mstate=m=>m.sent?"발송함":m.decision?({"승인":"승인, 발송 전","보류":"보류","반려":"반려","수정 요청":"수정 요청"}[m.decision]):m.draft?"결재 대기":"메모 필요";
  function letters(d){
    const D=$D(),R=D.보고서.filter(r=>r.type==="messages"),Q=D.계획||[];if(!R.length&&!Q.length)return'<h2>후보자 메시지</h2><p class="quiet empty">채용 현황표에 후보가 없습니다.</p>';
    if(R.length&&!d)return'<p class="quiet empty">메시지를 여는 중입니다.</p>';
    if(!d||d.id===R[0].id&&Q.length)return board(d,R,Q);
    const M=d.messages,m=M.find(x=>x.cand===ui.cand)||M[0],G=[["첫 제안",x=>x.was==="제안 전"],["이미 연락한 후보",x=>x.was!=="제안 전"]],old=d.status==="지난 보고서",busy=d.status==="수정 중";
    const item=x=>`<li><button data-cand="${x.cand}" aria-current="${x===m}"><b>${x.cand}</b><span>${esc(x.job||x.info)}</span><small>${esc(x.stage||x.was)}${x.talk.length?`, 최근 연락 ${x.talk.at(-1).날짜.slice(5).replace("-","/")}`:""}</small>${chip(mstate(x))}</button></li>`;
    return frame(d,R,G.map(([t,f])=>{const L=M.filter(f);return L.length?`<h3>${t} ${L.length}</h3><ul>${L.map(item).join("")}</ul>`:""}).join(""),m?one(d,m,old,busy):'<p class="quiet empty">이 보고서에는 후보별 메시지가 없습니다.</p>');
  }
  /* 후보 한 명의 글 */
  function one(d,m,old,busy){let right;
    {const ok=!m.sent&&m.draft&&!old&&!busy;
      right=`<header class="rh"><div><h2>${m.cand} <small>${esc(m.job||m.info)}</small></h2><p class="meta">${esc(m.stage||"현황표에 없음")}${m.since?` (${m.since}부터)`:""}${m.interest?`, 관심사: ${esc(m.interest)}`:""}</p><div>${chip(mstate(m))}${m.human?" "+chip("사람이 고침","통과"):""}</div></div><div class="acts"><a class="btn" href="${exp(d.id,"docx",0,m.cand)}" data-get>워드 받기</a></div></header>
      ${m.moved?`<p class="note">초안을 쓴 뒤 단계가 «${esc(m.was)}»에서 «${esc(m.stage)}»로 바뀌었습니다. 글이 지금 상황에 맞는지 확인해 주세요.</p>`:""}
      <dl><dt>보낼 메시지</dt><dd><b>${esc(m.kind||m.purpose||"확인 필요")}</b></dd>${m.why?`<dt>연락하는 이유</dt><dd>${esc(m.why)}</dd>`:""}<dt>적합메모</dt><dd>${esc(m.memo)||"비어 있음"}</dd></dl>
      ${m.reasons.length?`<h3>적합한 이유</h3><ul>${m.reasons.map(x=>`<li>${md(x).replace(/^<p>|<\/p>$/g,"")}</li>`).join("")}</ul>`:""}
      ${m.draft?`${m.subject?`<h3>메일 제목</h3><p class="subj"><span>${esc(m.subject)}</span><button class="btn" data-copytext="${esc(m.subject)}">제목 복사</button></p>`:""}<h3><label for="msg">메시지</label></h3><textarea id="msg" class="msg" data-keep="msg:${esc(m.id)}:${m.hash}" ${ok?"":"readonly"}>${esc(m.draft)}</textarea>
        ${m.blanks.length?`<p class="quiet">보낼 때 채울 빈칸: ${m.blanks.map(esc).join(", ")}. 이름은 여기 말고 메일 창에서 채워 주세요.</p>`:""}
        <div class="acts"><button class="btn" data-copy>복사</button>${ok?`<button class="btn" data-savemsg="${m.cand}" data-id="${esc(d.id)}" id="savemsg" hidden>고친 내용 저장</button><button class="btn" data-ask="${esc(d.id)}/${m.cand}">AI에게 수정 요청</button>${m.decision==="승인"?"":`${m.decision==="보류"?"":`<button class="btn" data-dec="보류" data-id="${esc(d.id)}" data-c="${m.cand}">보류</button>`}${m.decision==="반려"?"":`<button class="btn" data-dec="반려" data-id="${esc(d.id)}" data-c="${m.cand}">반려</button>`}<button class="btn navy" data-dec="승인" data-id="${esc(d.id)}" data-c="${m.cand}" ${d.can||m.human?"":"disabled"}>승인</button>`}`:""}${m.decision==="승인"&&!m.sent&&!old?`<button class="btn go" data-sent="${m.cand}" data-id="${esc(d.id)}">발송함으로 적기</button>`:""}${m.sent?`<button class="btn" data-unsent="${m.cand}" data-id="${esc(d.id)}">발송 기록 취소</button>`:""}</div>
        ${ok&&!d.can&&!m.human?'<p class="quiet">검수에서 반려되지 않아야 승인할 수 있습니다.</p>':""}${busy?'<p class="quiet">직원이 이 묶음을 고치고 있습니다.</p>':""}${ask(d.id,m.cand)}`:`<p class="note">${md(m.note||"초안이 없습니다.").replace(/^<p>|<\/p>$/g,"")}</p>`}
      ${m.checks.length?`<h3>보내기 전에 확인할 점</h3><ul>${m.checks.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}
      ${m.versions.length>1?`<h3>지난 글</h3>${m.versions.slice(0,-1).reverse().map(v=>`<details><summary>${v.v}번째 버전, ${v.by==="사람"?"사람":"직원"}, ${day(v.t)}</summary><div class="oldmsg">${esc(v.text)}</div></details>`).join("")}`:""}
      ${m.talk.length?`<h3>연락 기록</h3><ul>${m.talk.map(t=>`<li>${esc(t.날짜)} ${esc(t.종류)}</li>`).join("")}</ul>`:""}
      ${d.reviewbody?`<h3>검수 의견</h3><p>${esc(d.reviewbody.label)} ${chip(d.reviewbody.verdict)} <button class="link" data-rv="${esc(d.id)}">의견 읽기</button></p>`:""}`}
    return right}
  /* 지원자 모두에게 갈 메시지. 순서와 이유는 프로그램이 현황표와 연락 기록으로 정한다 */
  const RANK=[["급함","급함"],["먼저","먼저 보낼 것"],["보통","여유 있을 때"],["메모 필요","메모가 더 필요함"],["기다림","답을 기다리는 중"],["보냄","보냄"]];
  function board(d,R,Q){
    const D=$D(),M=Object.fromEntries((d?.messages||[]).map(m=>[m.cand,m])),busy=d?.status==="수정 중",sel=Q.find(x=>x.후보===ui.cand),need=Q.filter(x=>x.할일==="새로 쓰기");
    const fits=x=>{const m=M[x.후보];return m&&(m.sent||(m.was?m.was===x.단계:m.decision!=="반려"))?m:null};
    const state=x=>{const m=fits(x);return m?.draft?mstate(m):{"보냄":"보냄","기다림":"답 기다리는 중","메모 필요":"메모 필요"}[x.순서]||"초안 없음"};
    const groups=RANK.map(([k,t])=>[k,t,Q.filter(x=>x.순서===k)]).filter(g=>g[2].length);
    const nav=`<ul><li><button data-cand="" aria-current="${!sel}"><b>모두 보기</b><small>지원자 ${Q.length}명에게 갈 메시지</small></button></li></ul>`+groups.map(([k,t,L])=>`<h3>${t} ${L.length}</h3><ul>${L.map(x=>`<li><button data-cand="${x.후보}" aria-current="${x===sel}"><b>${x.후보}</b><span>${esc(x.종류)}</span><small>${esc(x.직무)}, ${esc(x.단계)}</small>${chip(state(x))}</button></li>`).join("")}</ul>`).join("");
    const run=need.length?`<button class="btn go" data-run="messages" ${D.running||D.queue.length?"disabled":""}>초안 ${need.length}건 쓰기</button>`:"";
    let right;
    if(!sel)right=`<header class="rh"><div><h2>지원자에게 갈 메시지</h2><p class="meta">현황표의 단계와 연락 기록으로 정했습니다. 후보를 누르면 글이 나옵니다.</p></div><div class="acts">${run}</div></header>
      ${D.running&&["messages","weekly"].includes(D.running.button)?'<p class="note">직원이 지금 메시지를 쓰고 있습니다. 끝나면 여기에 나옵니다.</p>':need.length?`<p class="note">초안을 새로 써야 하는 후보가 ${need.length}명 있습니다. 단추를 누르면 직원이 한 번에 쓰고 검수까지 받습니다.</p>`:""}
      ${groups.map(([k,t,L])=>`<section><h3>${t} ${L.length}명</h3><div class="tw"><table class="goes"><tr><th>후보</th><th>보낼 메시지</th><th>왜 보내나요</th><th>지금 상태</th></tr>${L.map(x=>`<tr><td><button class="link" data-cand="${x.후보}">${x.후보}</button><small>${esc(x.직무)}</small></td><td><b>${esc(x.종류)}</b><small>${esc(x.단계)} ${x.일수}일째</small></td><td>${esc(x.이유)}</td><td>${chip(state(x))}</td></tr>`).join("")}</table></div></section>`).join("")}`;
    else if(fits(sel))right=one(d,fits(sel),false,busy);
    else{const F=(D.안내양식||{})[sel.단계],clean=s=>s.replaceAll("{직무}",sel.직무.replace(/\s*\(.*\)$/,"")).replace(/[^\S\n]*\{맞춤:[^}]*\}/g,"").replace(/\n{3,}/g,"\n\n").trim(),wait=["기다림","보냄"].includes(sel.순서);
      right=`<header class="rh"><div><h2>${sel.후보} <small>${esc(sel.직무)}</small></h2><p class="meta">${esc(sel.단계)} (${sel.단계변경일}부터)${sel.관심사?`, 관심사: ${esc(sel.관심사)}`:""}</p><div>${chip(state(sel))}</div></div><div class="acts">${wait||sel.순서==="메모 필요"?"":run}</div></header>
      <dl><dt>${wait?"다음 메시지":"보낼 메시지"}</dt><dd><b>${esc(sel.종류)}</b></dd><dt>${wait?"지금 상황":"연락하는 이유"}</dt><dd>${esc(sel.이유)}</dd><dt>적합메모</dt><dd>${esc(sel.적합메모)||"비어 있음"}</dd></dl>
      ${sel.순서==="메모 필요"?`<p class="note">채용 현황 직원에게 «${sel.후보} 적합메모에 …를 더해 줘»라고 말하면 메모가 채워집니다.</p>`:F?`<h3>이런 글이 갑니다</h3><p class="quiet">기본 양식입니다. 직원이 초안을 쓰면 이 후보의 경력과 관심사에 맞게 다듬어집니다.</p><p class="subj"><span>${esc(clean(F.제목))}</span></p><div class="oldmsg form">${esc(clean(F.글))}</div>`:'<p class="quiet">직원이 정해 주신 첫 제안 양식으로 씁니다.</p>'}`}
    return frame(d,R,nav,right)}
  function frame(d,R,nav,right){const old=d?.status==="지난 보고서";
    if(!d)return`<header class="rh"><div><h2>후보자 메시지</h2></div></header><div class="letters ${ui.cand?"":"all"}"><nav aria-label="후보">${nav}</nav><div class="letter">${right}</div></div>`;
    return `<header class="rh"><div><h2>후보자 메시지</h2><p class="meta">${esc(d.title)}, ${day(d.updated)}</p></div><div class="acts">${R.length>1?`<label class="inl">지난 묶음 <select data-mrep>${R.map(r=>`<option value="${esc(r.id)}" ${r.id===d.id?"selected":""}>${esc(day(r.created).split(" ").slice(0,2).join(" "))}</option>`).join("")}</select></label>`:""}${gets(d,0,"전체 ")}${!d.review&&d.by!=="사람"&&!old&&!$D().running?`<button class="btn go" data-check="${esc(d.id)}">검수 맡기기</button>`:""}</div></header>
    <div class="letters ${ui.cand?"":"all"}"><nav aria-label="후보">${nav}</nav><div class="letter">${right}</div></div>`;
  }

  /* ── 업무 기록 ── */
  function log(){
    const D=$D(),g=new Map();for(const r of D.log){if(!r.order)continue;if(!g.has(r.order))g.set(r.order,[]);g.get(r.order).push(r)}
    const files=Object.values(D.drawers).flat().filter((f,i,a)=>a.findIndex(x=>x.path===f.path)===i);
    return `<h2>업무 기록</h2><p><button class="btn" data-files aria-expanded="${!!ui.files}">${ui.files?"작업 파일 숨기기":"작업 파일 보기"}</button></p>${ui.files?`<div class="rows">${files.map(f=>`<div class="todo"><span>${esc(f.path)}<br><small>${day(f.mtime)}</small></span><button class="btn" data-open="${esc(f.path)}">열기</button></div>`).join("")}</div>`:""}
    <div class="rows">${[...g].reverse().slice(0,30).map(([id,rs])=>{const o=rs.find(r=>r.kind==="order"),d=D.orders.find(x=>x.id===id),bad=d?.status==="error"&&["button","lead","direct"].includes(d.mode);
      return `<article class="lg"><h3>${esc(o?o.text:"업무")} ${d?chip(d.status==="error"?"실행 오류":"업무 완료"):D.running?.id===id?chip("업무 진행 중"):""}${bad?` <button class="btn" data-again="${esc(id)}">다시 하기</button>`:""}</h3>${rs.filter(r=>!["order","file","act"].includes(r.kind)).map(r=>`<div class="ev ${["result","review"].includes(r.kind)?"big":["error","denied"].includes(r.kind)?"bad":""}"><time>${hm(r.t)}</time><span>${r.kind==="report"?esc(name(r.who))+"의 보고: ":r.kind==="result"?"팀장 보고: ":""}${esc(r.text).replace(/\*\*/g,"")}</span></div>`).join("")}</article>`}).join("")||'<p class="quiet empty">아직 시킨 일이 없습니다.</p>'}</div>`;
  }

  /* ── 업무 기준 ── */
  const rule=r=>`<li class="${r.on?"":"off"}">${ui.rule===r.id?`<textarea id="rt" data-keep="rule:${r.id}">${esc(r.text)}</textarea><div class="acts"><button class="btn" data-ruleedit="">그만두기</button><button class="btn navy" data-rulesave="${r.id}">저장</button></div>`:`<p>${esc(r.text)}</p><small>${day(r.updated)}${r.on?"":", 꺼 둠"}${r.report?", 수정 요청에서 저장":""}</small>${r.conflict&&r.on?`<div class="note"><b>있던 규칙과 다를 수 있습니다.</b> ${esc(r.conflict)}<div class="acts"><button class="btn" data-rule="off" data-id="${r.id}">있던 규칙 유지</button><button class="btn navy" data-rule="keep" data-id="${r.id}">새 기준 따르기</button></div></div>`:""}<div class="acts"><button class="btn" data-ruleedit="${r.id}">고치기</button><button class="btn" data-rule="${r.on?"off":"on"}" data-id="${r.id}">${r.on?"끄기":"켜기"}</button><button class="btn" data-rule="del" data-id="${r.id}">지우기</button></div>`}</li>`;
  const rulesOf=id=>$D().기준.filter(r=>r.who===id);
  const add=(id,ph)=>`<div class="addrule"><textarea data-keep="add:${id}" id="add-${id}" aria-label="새 기준" placeholder="${ph}"></textarea><button class="btn" data-ruleadd="${id}">기준 추가</button></div>`;
  function rulesPage(){
    const D=$D(),S=D.설정,P=[{id:"team",이름:"채용팀 모두"},...c.people()];
    return `<h2>업무 기준</h2><p class="quiet">여기에 적은 기준은 다음 일을 맡길 때 직원에게 함께 전해집니다. 직원의 기본 규칙과 다르면 이 기준을 먼저 따릅니다.</p>
    ${P.map(p=>{const R=rulesOf(p.id);return `<section class="rules"><h3>${p.id==="team"?"":face(p)}${esc(p.이름)}</h3>${R.length?`<ul>${R.map(rule).join("")}</ul>`:'<p class="quiet">추가한 기준이 없습니다.</p>'}${add(p.id,({team:"예: 숫자에는 항상 기준일을 붙여 줘",lead:"예: 주간 보고는 한 쪽을 넘기지 말아 줘","job-analyst":"예: 신입 공고는 빼고 봐 줘","news-researcher":"예: 투자 소식을 맨 위에 써 줘","pipeline-manager":"예: 연구직과 나머지 직무를 나눠서 보여 줘","candidate-writer":"예: 기다린 후보 안내는 세 문장으로 써 줘"}[p.id]||"예: 맞춤법도 함께 봐 줘"))}</section>`}).join("")}
    <section class="rules"><h3>사무실 설정</h3><div class="filters"><label>며칠을 넘기면 늦은 것으로 볼까요?<input type="number" min="1" max="90" id="late" data-keep="late" value="${S.늦음일수}"></label><label>반려되면 자동으로 몇 번까지 고칠까요?<input type="number" min="0" max="3" id="redo" data-keep="redo" value="${S.재작업상한}"></label><button class="btn navy" data-settings>저장</button></div></section>`;
  }
  return{list,report,reviewPage,box,letters,log,rulesPage,needs,newest,add,rulesOf,rule,TITLE,live};
}
