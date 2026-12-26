/* 체험판: 사무실 서버 대신 저장해 둔 예시 자료로 답한다. 눌러 본 내용은 이 창 안에만 있고 새로고침하면 처음으로 돌아간다.
   AI는 부르지 않는다. 일을 시키면 실제로 돌렸던 기록을 «녹화 다시 보기»로 보여 준다. */
(()=>{
  const real=window.fetch.bind(window),tick=Date.now.bind(Date),born=tick();
  let S=null,R,DF,X,F,C,es=null,timers=[],shift=0;
  const ready=real("data.json").then(r=>r.json()).then(j=>{S=j.state;R=j.reports;DF=j.diffs;X=j.exports;F=j.files;C=j.records;shift=S.now-born/1000;Date.now=()=>tick()+shift*1000});
  const now=()=>Date.now()/1000,emit=m=>es?.onmessage?.({data:JSON.stringify(m)}),clone=x=>JSON.parse(JSON.stringify(x));
  const json=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{"Content-Type":"application/json"}}),no=why=>json({ok:false,why},400);
  window.EventSource=class{constructor(){es=this;ready.then(()=>this.onopen?.())}close(){}};
  const say=(kind,text,x={})=>S.log.push({t:now(),order:null,kind,who:"사람",text,...x});
  const NAMED={승인:"승인 완료",보류:"보류",반려:"최종 반려"};
  function refresh(id){ // 결재 뒤 상태를 사무실과 같은 규칙으로 다시 센다
    const d=R[id],c=S.보고서.find(x=>x.id===id),h=d.history.filter(x=>!x.cand&&x.v===d.version).at(-1);
    let s="결재 대기";
    if(d.messages){const L=d.messages.filter(m=>m.draft);d.left=L.filter(m=>!m.decision&&!m.sent).length;
      if(L.every(m=>m.sent||["승인","반려"].includes(m.decision)))s=L.some(m=>m.sent||m.decision==="승인")?"승인 완료":"최종 반려"}
    if(h&&NAMED[h.decision])s=NAMED[h.decision];
    d.status=s;if(s!=="결재 대기")d.urgent=null;
    for(const k of["status","left","urgent","version","by","updated","can"])c[k]=d[k];
  }
  function newVersion(d,why){const t=now();R[`${d.id}@${d.version}`]={...clone(d),status:"이전 버전"};d.version++;d.v=d.version;d.by="사람";d.updated=t;d.can=true;d.review=null;d.versions.push({v:d.version,t,by:"사람",reason:why,verdict:null})}
  const lines=(a,b)=>{ // 두 글의 줄 비교
    const A=a.split("\n"),B=b.split("\n"),n=A.length,m=B.length,T=Array.from({length:n+1},()=>new Uint16Array(m+1)),o=[];
    for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)T[i][j]=A[i]===B[j]?T[i+1][j+1]+1:Math.max(T[i+1][j],T[i][j+1]);
    let i=0,j=0;while(i<n||j<m)if(i<n&&j<m&&A[i]===B[j]){o.push([" ",A[i]]);i++;j++}else if(i<n&&(j>=m||T[i+1][j]>=T[i][j+1]))o.push(["-",A[i++]]);else o.push(["+",B[j++]]);return o};
  function stop(){timers.forEach(clearTimeout);timers=[];if(S.running){S.staff=S._staff;S.lead=S._lead;S.running=null;S.queue=[]}emit({kind:"order"})}
  function play(k,title){
    if(S.running)return no("지금 녹화를 보여 주고 있습니다. 끝나거나 멈춘 뒤에 눌러 주세요");
    const L=C[k];S._staff=clone(S.staff);S._lead=clone(S.lead);S.running={id:"demo",mode:"replay",title:"녹화 다시 보기: "+title,started:now()};emit({kind:"order"});
    for(const[t,m]of L)timers.push(setTimeout(()=>emit({...m,since:m.since?now():null}),t*1000));
    timers.push(setTimeout(()=>{stop();window.demoSay?.("녹화가 끝났습니다. 이때 나온 결과는 보고서와 후보자 메시지에서 볼 수 있어요")},(L.at(-1)[0]+1.5)*1000));
    return json({ok:true,position:1});
  }
  const AI="체험판에서는 AI가 새 글을 쓰지 않습니다. ";
  const POST={
    order(b){if(b.mode!=="button")return no(AI+"«단추로 시키기»의 시작을 누르면 실제로 일했던 녹화를 볼 수 있어요");
      const B=S.buttons.find(x=>x.id===b.button);return C[b.button]?play(b.button,B.이름):play("weekly","주간 보고 만들기 (공고 분석 포함)")},
    stop(){stop();return json({ok:true})},
    decide(b){const d=R[b.report],t=now(),mk=c=>d.history.push({t,cand:c,decision:b.decision,note:"",v:d.version});
      if(!d.can&&b.decision==="승인"&&!d.messages?.find(m=>m.cand===b.cand)?.human)return no("검수에서 반려되지 않은 글만 승인할 수 있습니다");
      for(const m of d.messages||[])if(m.draft&&(b.cand?m.cand===b.cand:!m.sent&&!m.decision)){m.decision=b.decision;m.decided=t;mk(m.cand)}
      if(!b.cand)mk(null);say("approve",`결재 ${b.decision}: ${d.title}${b.cand?" "+b.cand:""}`);refresh(d.id);return json({ok:true})},
    edit(b){const d=R[b.report],x=(b.text||"").replace(/\r/g,"").trim();if(!x)return no("내용이 비어 있습니다");if(S.running)return no("녹화가 끝난 뒤에 저장해 주세요");
      const old=d.text,m=b.cand&&d.messages.find(q=>q.cand===b.cand);newVersion(d,(m?m.cand+" ":"")+"직접 고침");
      if(m){const q=s=>s.split("\n").map(l=>l?"> "+l:">").join("\n");d.text=old.replace(q(m.draft),()=>q(x));m.draft=x;m.hash="h"+d.version;m.human=true;m.decision=null;m.sent=null;m.versions.push({v:d.version,t:now(),by:"사람",text:x,reason:"직접 고침"});m.blanks=[...new Set(x.match(/\[[^\]\n]+\]/g)||[])].sort()}else d.text=x;
      DF[`${d.id}@${d.version-1}-${d.version}`]=lines(old,d.text);refresh(d.id);return json({ok:true})},
    sent(b){const d=R[b.report],m=d.messages.find(x=>x.cand===b.cand),p=S.계획.find(x=>x.후보===b.cand),day=new Date(Date.now()).toLocaleDateString("sv"),n=S.숫자.단계별;
      const move=to=>{n[m.stage]=(n[m.stage]||1)-1;n[to]=(n[to]||0)+1;m.stage=to;m.was=to;if(p)p.단계=to};
      if(b.undo){m.sent=null;if(m._from){move(m._from);m._from=null}m.talk.push({후보:m.cand,날짜:day,종류:"발송 기록 취소"});if(p&&m._plan){Object.assign(p,m._plan)}}
      else{if(m.decision!=="승인")return no("먼저 승인해 주세요");m.sent=now();m.talk.push({후보:m.cand,날짜:day,종류:"보냄: "+(m.purpose||"안내")});
        if(p){m._plan={순서:p.순서,이유:p.이유,차례:p.차례};p.순서="보냄";p.이유=day.slice(5).replace("-","/")+"에 보냈습니다";p.차례="후보"}if(m.stage==="제안 전"){m._from=m.stage;move("제안 발송")}}
      say("sent",(b.undo?"발송 기록 취소: ":"발송함: ")+b.cand);refresh(d.id);return json({ok:true})},
    revise(){return no(AI+"사무실에서는 여기 적은 요청대로 직원이 고치고 다시 검수를 받습니다")},
    rule(b){const L=S.기준,r=L.find(x=>x.id===b.id),t=(b.text||"").trim();
      if(b.act==="add"){if(!t)return no("기준을 적어 주세요");L.push({id:"r"+tick(),who:b.who,text:t.slice(0,600),on:true,updated:now(),conflict:""})}
      else if(b.act==="del")S.기준=L.filter(x=>x!==r);else if(b.act==="text"&&t)Object.assign(r,{text:t.slice(0,600),updated:now()});else if(r)r.on=b.act!=="off";return json({ok:true})},
    settings(b){Object.assign(S.설정,b);return json({ok:true})},
    decor(b){S.꾸미기=b;return json({ok:true,quiet:1})},
    look(b){const r=b.id==="lead"?S.팀장:S.직원.find(x=>x.id===b.id);for(const k of["이름","직함","색","머리"])if((b[k]||"").trim?.())r[k]=b[k].trim();if("안경"in b)r.안경=!!b.안경;return json({ok:true})}
  };
  window.fetch=async(u,o)=>{
    const s=String(u?.url||u),url=new URL(s,"http://x");if(!/^\/(api|files)\//.test(url.pathname))return real(u,o);await ready;
    const p=decodeURIComponent(url.pathname),q=url.searchParams;
    if(o?.method==="POST"){const a=p.split("/").pop(),r=POST[a](JSON.parse(o.body||"{}"));if(!["decor","look","order"].includes(a))setTimeout(()=>emit({kind:"reports"}),0);return r}
    if(p==="/api/state")return json(S);
    if(p==="/api/report"){const v=q.get("v"),d=R[q.get("id")],r=v&&+v!==d?.version?R[q.get("id")+"@"+v]:d;return r?json(r):json({},404)}
    if(p==="/api/diff")return json(DF[`${q.get("id")}@${q.get("a")}-${q.get("b")}`]||[]);
    if(p==="/api/export"){const c=q.get("cand"),k=[q.get("id"),q.get("fmt"),c||""].join("|"),d=R[q.get("id")],e=X[k];
      if(q.get("v")||d&&(c?d.messages.find(m=>m.cand===c)?.human:d.by==="사람"&&d.versions.length>S0(q.get("id"))))return no("체험판에서는 처음 준비된 글만 파일로 받을 수 있습니다");
      if(!e)return no("체험판에는 이 파일이 없습니다");const f=await real(e[0]);return new Response(await f.blob(),{status:f.status,headers:{"Content-Disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(e[1])}})}
    if(p.startsWith("/files/")){const t=F[p.slice(7)];return t==null?json({},404):new Response(t)}
    return json({},404);
  };
  const S0=id=>R[id].versions.filter(v=>v.by!=="사람").length;
})();
