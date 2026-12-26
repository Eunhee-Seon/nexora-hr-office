/* 3D 사무실. 방, 직원, 가구를 만들고 끌어 옮기게 한다. 일 시키기 같은 기능은 app.js에 있다.
   바닥 좌표: 가로 x -11~11, 세로 z -7~7. 화면 앞쪽이 z 플러스. */
import * as THREE from "three";
import {OrbitControls} from "./three/OrbitControls.js";
import {RoundedBoxGeometry} from "./three/RoundedBoxGeometry.js";
import {RoomEnvironment} from "./three/RoomEnvironment.js";

const NAVY="#1B2E6B",MANGO="#FFB800",WOOD="#DDB583",WHITE="#F7F4EE",STEEL="#C3CAD6",DARK="#2A3145",LEAF="#2F8A4C",LEAF2="#4BA45E";
export const DEFAULT={벽:"#F6F7FA",바닥:"나무",시간:"낮",
  자리:{lead:[-2.2,-3.9,0],"job-analyst":[-7.4,-1.5,.2],"news-researcher":[-2.7,.9,.1],"pipeline-manager":[2.2,.2,0],"candidate-writer":[-6.4,4.1,.16],reviewer:[8.2,-4.2,-.1]},
  소품:[["몬스테라",-10,-6,0],["몬스테라",9.9,6.1,1],["책장",-7.4,-6.4,0],["서버랙",4.1,-6.1,0],["에스프레소 바",1.6,-6.1,0],["러그",6,3.9,0],["소파",9.2,3.6,-1.57],["원형 탁자",6,3.7,0],["스탠드 조명",9.7,1,0],["고양이",3.6,5.3,.5],["망고 나무",-10,1.6,0]]};
export const WORK=new Set(["업무 진행 중","자료 확인 중","검수 중","수정 중"]);
// 상태 이름 → 색 갈래(style.css의 data-s)
const TONES={work:[...WORK],wait:["다른 직원 기다리는 중","검수 대기","결재 대기","확인 필요","수정 권고","보류","사용자 확인 필요","수정 요청","승인, 발송 전","메모 필요"],rej:["반려","검수 반려","최종 반려","실행 오류","수정 필요"],ok:["통과","업무 완료","승인 완료","발송함"]};
export const TONE=s=>Object.keys(TONES).find(k=>TONES[k].includes(s))||"idle";
export const FLOORS=["나무","밝은 나무","카펫","콘크리트"];
export const WALLS=["#F6F7FA","#F3EEE6","#DCE6F2","#FFE9B8","#D9E7DD","#F1DAD3","#2B3A6E"];
export const HAIRS={short:"짧은",bob:"단발",bun:"올림",long:"긴",cap:"모자",crop:"아주 짧은",side:"곱슬",bear:"핑크곰"};

/* ── 재료와 기본 도형 ── */
const mats=new Map(),geos=new Map();
const M=(c,r=.72,m=0,e)=>{const k=[c,r,m,e].join();if(!mats.has(k))mats.set(k,new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m,...(e?{emissive:c,emissiveIntensity:e}:{})}));return mats.get(k)};
const G=(k,f)=>{if(!geos.has(k))geos.set(k,f());return geos.get(k)};
const mesh=(g,m,x=0,y=0,z=0)=>{const o=new THREE.Mesh(g,typeof m==="string"?M(m):m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;return o};
const rot=(o,x=0,y=0,z=0)=>(o.rotation.set(x,y,z),o), scl=(o,x,y=x,z=x)=>(o.scale.set(x,y,z),o);
const box=(w,h,d,m,x,y,z,r=.04)=>mesh(G(`b${[w,h,d,r]}`,()=>new RoundedBoxGeometry(w,h,d,3,Math.min(r,w/2.01,h/2.01,d/2.01))),m,x,y,z);
const ball=(r,m,x,y,z)=>mesh(G("s"+r,()=>new THREE.SphereGeometry(r,28,20)),m,x,y,z);
const cyl=(a,b,h,m,x,y,z)=>mesh(G(`c${[a,b,h]}`,()=>new THREE.CylinderGeometry(a,b,h,32)),m,x,y,z);
const ring=(r,t,m,x,y,z,arc=Math.PI*2)=>mesh(G(`t${[r,t,arc]}`,()=>new THREE.TorusGeometry(r,t,12,36,arc)),m,x,y,z);
const V=(x,y,z)=>new THREE.Vector3(x,y,z),UP=V(0,1,0);
function limb(a,b,r,m){const d=b.clone().sub(a),l=d.length(),o=mesh(new THREE.CapsuleGeometry(r,l,6,14),m);o.position.copy(a).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(UP,d.normalize());return o}
const group=(...a)=>{const g=new THREE.Group();for(const o of a)g.add(o);return g};
const canvasTex=(w,h,f)=>{const c=document.createElement("canvas");c.width=w;c.height=h;f(c.getContext("2d"),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};
const flat=(w,h,tex,x,y,z,glow)=>{const o=mesh(new THREE.PlaneGeometry(w,h),glow?new THREE.MeshBasicMaterial({map:tex,toneMapped:false}):new THREE.MeshStandardMaterial({map:tex,roughness:.8}),x,y,z);o.castShadow=false;return o};

/* ── 사람 ── */
const SKIN=["#F6CDAE","#EDBB95","#F9D8BE","#DBA37C","#F3C6A3","#EFC19C"],HAIR=["#2B2019","#4B2F20","#6A412A","#231C1C","#3B281F","#2A2733"];
function hairOf(style,m,c){
  const g=group(),cap=(t=.56,tilt=-.42,r=.405)=>{const o=mesh(G(`h${[t,r]}`,()=>new THREE.SphereGeometry(r,32,20,0,Math.PI*2,0,Math.PI*t)),m,0,.02,-.015);o.rotation.x=tilt;return o};
  const tuft=(x,y,z,a,b,d,rz=0,rx=0)=>g.add(rot(scl(ball(.1,m,x,y,z),a,b,d),rx,0,rz));
  if(style==="cap"){
    g.add(cap(.6,-.5,.395));for(const s of[-1,1])tuft(s*.33,-.02,.1,.7,1.5,1);
    const h=mesh(G("beanie",()=>new THREE.SphereGeometry(.43,32,18,0,Math.PI*2,0,Math.PI*.47)),c,0,.09,-.02);h.rotation.x=-.2;g.add(h,rot(ring(.415,.055,c,0,.1,-.02),Math.PI/2-.2),ball(.085,WHITE,0,.54,-.1));tuft(-.12,.17,.335,1.3,.7,.6,.5);tuft(.08,.19,.345,1.3,.6,.6,-.3);return g}
  g.add(cap(style==="crop"?.5:.55));
  if(style==="crop"){for(const[x,z]of[[-.2,.24],[-.07,.31],[.08,.31],[.21,.24]])tuft(x,.27,z,.95,.75,.8,-x);return g}
  if(style==="side"){for(let i=0;i<26;i++){const a=i*2.4,y=.4-i*.017,r=Math.sqrt(Math.max(.02,.19-y*y*.75));if(Math.sin(a)*r>.2&&y<.2)continue;tuft(Math.cos(a)*r,y,Math.sin(a)*r-.02,1.15,1.05,1.15)}for(const[x,y]of[[-.22,.24],[-.07,.29],[.09,.28],[.23,.23]])tuft(x,y,.29,1.05,.85,.8,x);return g}
  // 앞머리와 옆머리
  for(const[x,y,z,a,b,r]of[[-.28,.13,.2,.95,1.75,-.35],[-.17,.185,.287,1.15,1.45,-.6],[-.02,.215,.325,1.35,1.2,-.95],[.13,.2,.305,1.25,1.3,.75],[.255,.14,.225,1,1.7,.4]])tuft(x,y,z,a,b,.55,r,-.25);
  if(style==="short"||style==="bun")for(const s of[-1,1])tuft(s*.36,.02,.07,.55,1.5,1.1);
  if(style==="bun"){g.add(ball(.19,m,0,.47,-.17));g.add(rot(ring(.12,.035,MANGO,0,.36,-.14),1.2))}
  if(style==="bob")for(const s of[-1,1]){tuft(s*.355,-.12,.05,1,2.7,1.7,s*.08);tuft(s*.27,-.17,-.18,1.6,2.4,1.6)}
  if(style==="bob")tuft(0,-.13,-.27,2.6,2.5,1.4);
  if(style==="long"){for(const s of[-1,1]){tuft(s*.36,-.2,.05,1,3.4,1.5,s*.1);tuft(s*.33,-.5,.1,1.15,1.9,1.1,s*.2);tuft(s*.28,-.68,.16,.9,1.1,.9)}tuft(0,-.35,-.27,3,4.6,1.4)}
  return g;
}
/* 핑크곰(우리 사무실 캐릭터). 몸짓은 사람과 같은 이름(head, eyes, arms, smile, body)으로 움직인다 */
const FUR="#EC93B4",FUR2="#FFF3DC";
function bear(p,i){
  const g=group(),fur=M(FUR,.92),pale=M(FUR2,.92),lead=p.id==="lead",cloth=M(lead?"#1E2230":p.색||"#6B7280",.88),body=group(),head=group(),arms=[];
  body.add(mesh(G("belly",()=>new THREE.LatheGeometry([[0,0],[.27,0],[.335,.1],[.34,.25],[.29,.42],[.2,.53],[.09,.58],[0,.58]].map(a=>new THREE.Vector2(...a)),36)),cloth,0,.58,0));
  if(lead){body.add(rot(scl(ball(.13,M("#FFFFFF",.8),0,1.0,.215),.85,1.35,.42),-.3),limb(V(0,1.07,.275),V(0,.86,.335),.026,M(MANGO,.6)));for(const s of[-1,1])body.add(rot(box(.075,.27,.03,cloth,s*.105,1.01,.275,.012),-.3,0,s*.34))}
  else{body.add(scl(rot(ring(.17,.062,cloth,0,1.12,-.01),Math.PI/2),1.1,1,1.1));for(const s of[-1,1])body.add(limb(V(s*.06,1.06,.21),V(s*.07,.92,.3),.011,M("#FFFFFF",.8)))}
  for(const s of[-1,1]){const a=group(limb(V(s*.27,1.0,.02),V(s*.38,.83,.16),.108,cloth),limb(V(s*.38,.83,.16),V(s*.19,.85,.4),.098,cloth),scl(ball(.1,fur,s*.14,.86,.47),1,.82,1.1));body.add(a);arms.push(a);
    body.add(limb(V(s*.14,.6,.05),V(s*.15,.58,.4),.12,cloth),limb(V(s*.15,.56,.42),V(s*.15,.18,.45),.105,fur),scl(ball(.12,fur,s*.15,.09,.5),1,.7,1.35))}
  // 머리: 위는 동그랗고 아래 볼은 통통하다
  head.position.y=1.6;head.add(scl(mesh(G("bearhead",()=>new THREE.LatheGeometry(new THREE.SplineCurve([[0,-.4],[.2,-.375],[.36,-.27],[.425,-.11],[.415,.06],[.36,.25],[.235,.39],[.1,.445],[0,.455]].map(a=>new THREE.Vector2(...a))).getPoints(40),48)),fur,0,0,0),1,1,.9));
  for(const s of[-1,1]){head.add(scl(ball(.115,fur,s*.27,.38,-.03),1,1,.7),scl(ball(.072,M(FUR2,.92),s*.272,.385,.035),1,1,.5));
  }
  const eyes=group();for(const s of[-1,1]){const e=group(scl(ball(.036,M("#231815",.2),0,0,0),.95,1.2,.55),ball(.011,M("#FFFFFF",.2,0,.6),.011,.018,.017));e.position.set(s*.135,.035,.352);eyes.add(e);head.add(rot(scl(ball(.036,M("#A8527A",.8),s*.14,.135,.343),1.1,.24,.35),0,0,s*-.12))}
  const muz=scl(ball(.135,pale,0,-.105,.315),1.15,.8,.62);muz.castShadow=false;
  const smile=rot(ring(.038,.0085,M("#3B4A5C"),0,-.118,.398,Math.PI*.8),.12,0,Math.PI*1.1);
  // 우리 곰만의 표시: 이마의 크림색 무늬와 작은 앞머리 세 가닥
  for(const k of[-1,0,1])head.add(rot(scl(ball(.06,fur,k*.05,.47-Math.abs(k)*.015,.03),.62,1.5,.62),0,0,-k*.5));
  head.add(scl(ball(.1,pale,0,.235,.29),.75,1.1,.45));
  head.add(eyes,muz,scl(ball(.034,M(NAVY,.3),0,-.055,.4),1.25,.85,.7),smile);
  if(p.안경)head.add(...[-1,1].map(s=>rot(ring(.095,.014,M("#5A3527",.35),s*.135,.03,.4),0,s*.12)),rot(cyl(.011,.011,.09,M("#5A3527",.35),0,.04,.415),0,0,Math.PI/2));
  g.add(body,head);g.userData={head,eyes,arms,smile,body,seed:i*1.7,leaf:true};return g;
}
function person(p,i){
  if(p.머리==="bear")return bear(p,i);
  const g=group(),skin=M(SKIN[i%6],.62),cloth=M(p.색||"#6B7280",.85),hm=M(HAIR[i%6],.55),body=group(),head=group();
  // 몸통
  body.add(mesh(G("torso",()=>new THREE.LatheGeometry([[0,0],[.25,0],[.29,.08],[.285,.25],[.25,.42],[.17,.53],[.08,.57],[0,.57]].map(a=>new THREE.Vector2(...a)),32)),cloth,0,.6,0));
  body.add(rot(ring(.105,.04,M("#FFFFFF",.8),0,1.155,.005),Math.PI/2),cyl(.075,.085,.14,skin,0,1.2,0));
  const arms=[];
  for(const s of[-1,1]){const a=group(limb(V(s*.255,1.04,0),V(s*.37,.83,.14),.088,cloth),limb(V(s*.37,.83,.14),V(s*.16,.84,.42),.078,cloth),scl(ball(.078,skin,s*.13,.845,.47),1,.75,1.15));body.add(a);arms.push(a);
    body.add(limb(V(s*.13,.6,.05),V(s*.14,.58,.42),.105,"#2F3850"),limb(V(s*.14,.56,.43),V(s*.14,.14,.46),.085,"#2F3850"),scl(ball(.1,WHITE,s*.14,.07,.52),1,.65,1.5))}
  // 얼굴
  head.position.y=1.56;
  head.add(scl(ball(.375,skin,0,0,0),1.02,.96,.96));
  const eyes=group();
  for(const s of[-1,1]){
    head.add(scl(ball(.075,skin,s*.375,-.03,-.01),.6,1,.8));
    const e=group(scl(ball(.05,M("#251A17",.25),0,0,0),.92,1.28,.5),ball(.016,M("#FFFFFF",.2,0,.6),.016,.027,.024));e.position.set(s*.14,-.02,.342);eyes.add(e);
    head.add(rot(scl(ball(.05,hm,s*.145,.112,.342),1.15,.22,.35),0,0,-s*.12));
    const b=scl(ball(.06,M("#F59B87",.9),s*.225,-.115,.293),1.05,.62,.3);b.rotation.y=s*.62;b.castShadow=false;head.add(b);
  }
  head.add(eyes,scl(ball(.03,skin,0,-.075,.367),1,.8,.8));
  const smile=rot(ring(.05,.0095,M("#9C4A3C"),0,-.118,.346,Math.PI*.8),.12,0,Math.PI*1.1);head.add(smile);
  head.add(hairOf(p.머리,hm,cloth));
  if(p.안경)head.add(...[-1,1].map(s=>rot(ring(.092,.0125,M("#23283A",.35),s*.14,-.02,.376),0,s*.12)),rot(cyl(.01,.01,.1,M("#23283A",.35),0,-.01,.39),0,0,Math.PI/2));
  g.add(body,head);g.userData={head,eyes,arms,smile,body,seed:i*1.7};
  return g;
}

/* ── 책상 ── */
const chair=()=>{const c=M(NAVY,.8),g=group(box(.72,.13,.66,c,0,.5,0,.06),rot(box(.68,.82,.12,c,0,.98,-.36,.06),-.08),cyl(.045,.045,.4,M(STEEL,.3,.8),0,.28,0));for(let i=0;i<5;i++){const a=i*Math.PI*.4;g.add(limb(V(0,.1,0),V(Math.cos(a)*.34,.07,Math.sin(a)*.34),.025,M(STEEL,.3,.8)),ball(.045,DARK,Math.cos(a)*.35,.045,Math.sin(a)*.35))}return g};
const sheet=(x,z,r=0,c="#FFFFFF",y=.8)=>rot(box(.3,.012,.4,c,x,y,z,.005),0,r);
const mug=(x,z,c)=>group(cyl(.058,.05,.12,c,x,.855,z),ring(.036,.011,c,x+.066,.855,z));
const pot=(x,y,z,k=1,c=WHITE)=>{const g=group(cyl(.13,.1,.2,c,0,.1,0));for(let i=0;i<9;i++){const a=i*2.4,o=scl(ball(.1,i%2?LEAF:LEAF2,Math.cos(a)*.11,.3+i%3*.06,Math.sin(a)*.11),.55,1.5,.3);o.rotation.set(Math.sin(a)*.5,-a,-Math.cos(a)*.5);g.add(o)}g.position.set(x,y,z);g.scale.setScalar(k);return g};
const KIT={
  lead:()=>[sheet(.5,.1,.2),box(.34,.07,.24,NAVY,.85,.83,.2),box(.32,.07,.23,MANGO,.85,.9,.2),box(.3,.06,.22,WHITE,.86,.965,.2),mug(.35,.32,M(MANGO)),pot(-1.05,.79,.2,.9),rot(box(.5,.12,.06,NAVY,0,.86,.47),-.25)],
  "job-analyst":()=>[...[0,1,2,3].map(i=>sheet(.72,.02,i*.12-.2,i%2?"#FFFFFF":"#E7F1ED",.8+i*.018)),rot(ring(.1,.018,M(DARK,.3,.4),.42,.815,.3),Math.PI/2),limb(V(.5,.815,.37),V(.62,.815,.48),.018,WOOD),mug(.95,.32,"#BFE0D3")],
  "news-researcher":()=>[sheet(.5,.22,.3,"#E9EDF4"),sheet(.58,.18,.1,"#FFFFFF",.815),ball(.17,M("#5B9BD8",.5),.88,1.02,.1),...[[.05,.1],[-.09,.03],[.03,-.1]].map(([a,b])=>scl(ball(.08,M(LEAF2),.88+a,1.02+b,.23),1,.8,.4)),cyl(.09,.11,.05,WOOD,.88,.82,.1),limb(V(.88,.83,-.1),V(.88,1.02,-.1),.014,M(STEEL,.3,.7))],
  "pipeline-manager":()=>[...["#F7C46C","#FFFFFF","#A9D3BE","#F2A9A0"].map((c,i)=>box(.17,.02,.22,c,.36+i*.2,.8,.32)),box(.5,.32,.05,WOOD,.75,.95,-.12),...[0,1,2,3,4,5].map(i=>box(.1,.08,.015,["#FFB800","#8CB4E8","#F2A9A0"][i%3],.6+i%3*.15,.9+Math.floor(i/3)*.12,-.088,.01)),mug(1,.25,M("#E98B2D"))],
  "candidate-writer":()=>[...[0,1,2].map(i=>rot(box(.32,.02,.2,["#F9D9DF","#FFFFFF","#FCE9C2"][i],.55+i*.04,.8+i*.022,.25,.01),0,.3-i*.25)),cyl(.07,.06,.24,M("#BFD6EE",.2),.95,.9,.1),...[0,1,2,3,4,5,6].map(i=>ball(.062,i%2?"#FFD34D":"#FFFFFF",.95+Math.cos(i*2.1)*.1,1.13+i%3*.055,.1+Math.sin(i*2.1)*.1))],
  reviewer:()=>[sheet(.45,.2,.15),box(.28,.05,.36,"#C94F46",.85,.81,.15),box(.27,.05,.35,"#3E8E71",.86,.86,.15),cyl(.07,.08,.05,"#C94F46",.42,.835,.38),cyl(.03,.045,.13,WOOD,.42,.92,.38),ball(.048,WOOD,.42,.99,.38)]
};
function station(p,i){
  const g=group(),who=person(p,i),c=M(p.색||NAVY,.7),lead=p.id==="lead";
  const oak=M(WOOD,.6);
  g.add(box(2.5,.075,1.12,M(WHITE,.45),0,.755,.12,.035),box(.62,.68,.94,oak,.88,.37,.12),box(.07,.7,1,M(WHITE,.5),-1.17,.36,.12),box(1.7,.44,.05,lead?M(NAVY):c,-.3,.48,.6));
  for(let k=0;k<3;k++)g.add(box(.52,.185,.03,M("#E8C595",.6),.88,.15+k*.215,.6,.02),box(.16,.02,.03,M(STEEL,.3,.8),.88,.2+k*.215,.625,.01));
  // 모니터는 옆으로 비켜 세워 얼굴이 보인다
  const mon=group(box(.82,.52,.045,M("#D9DEE7",.35,.3),0,.5,0),cyl(.03,.03,.25,M(STEEL,.3,.7),0,.15,.03),box(.3,.022,.2,M(STEEL,.3,.7),0,.02,.03));
  const scr=new THREE.MeshStandardMaterial({color:"#33426E",emissive:"#6E8FD8",emissiveIntensity:.25,roughness:.3});mon.add(box(.75,.45,.01,scr,0,.505,-.026,.01),scl(ball(.03,M(MANGO,.4),0,.5,.024),1,1,.3));
  mon.position.set(-.76,.79,.2);mon.rotation.y=.72;g.add(mon);
  g.add(box(.5,.025,.17,M("#FFFFFF",.5),0,.805,.02,.012),...(KIT[p.id]||(()=>[sheet(.5,.2),mug(.9,.2,MANGO),pot(1,.79,-.1,.7)]))());
  const ch=chair();ch.position.set(0,0,-.72);who.position.set(0,.02,-.56);who.rotation.y=.1;g.add(ch,who);
  const paper=rot(box(.34,.44,.012,"#FFFFFF",.06,1.06,.02,.006),-.55);paper.visible=false;for(let k=0;k<4;k++)paper.add(box(.22,.012,.004,"#A9B6CC",0,.13-k*.075,.009,.001));g.add(paper);
  g.scale.setScalar(1.5);g.userData={person:who.userData,scr,paper,id:p.id};
  return g;
}

/* ── 가구. 모두 바닥 가운데가 원점이고 앞이 z 플러스 ── */
const metal=()=>M(STEEL,.28,.85);
const leafy=(n,h,spread,size)=>Array.from({length:n},(_,i)=>{const a=i*2.399,t=i/n,r=spread*(.45+.55*t),y=h*(1-t*.55),l=group(limb(V(0,.4,0),V(Math.cos(a)*r*.8,y-.05,Math.sin(a)*r*.8),.016,LEAF),rot(scl(ball(size,i%2?LEAF:LEAF2,Math.cos(a)*r,y,Math.sin(a)*r),.75,.12,1.15),Math.sin(a)*.5,-a+Math.PI/2,-Math.cos(a)*.35));return l});
export const ITEMS={
  "서버랙":{종류:"일",만들기(){const g=group(box(1.05,2.3,.95,M("#22304F",.45,.35),0,1.15,0,.06),box(.88,2.05,.02,M("#111A30",.4),0,1.16,.48));for(let i=0;i<8;i++)g.add(box(.8,.19,.03,M("#33446E",.4,.4),0,.28+i*.25,.49,.02),...[0,1,2,3].map(k=>ball(.018,M(k===i%4?MANGO:"#54E0A0",.4,0,1.6),-.32+k*.075,.28+i*.25,.51)),box(.3,.05,.02,M("#0E1528"),.2,.28+i*.25,.51,.01));return g}},
  "에스프레소 바":{종류:"쉼",만들기(){return group(box(2,.95,.8,M(NAVY,.6),0,.48,0),box(2.12,.08,.92,M(WHITE,.35),0,.98,0),...[-.66,0,.66].map(x=>box(.56,.72,.03,M("#27408C",.6),x,.48,.405)),box(.72,.5,.5,metal(),-.45,1.28,0,.07),box(.6,.13,.03,M(DARK,.3),-.45,1.4,.255),box(.55,.03,.3,M(DARK,.4),-.45,1.05,.18),...[-.58,-.32].map(x=>cyl(.05,.04,.09,WHITE,x,1.11,.2)),...[0,1,2,3].map(i=>cyl(.075,.06,.13,i%2?MANGO:WHITE,.25+i*.17,1.09,-.12)),cyl(.1,.1,.3,M("#8A5A34",.3),.8,1.17,.2),ball(.05,DARK,.8,1.33,.2))}},
  "소파":{종류:"쉼",만들기(){const c=M("#2B4DB3",.92);return group(box(2.7,.34,1.1,c,0,.36,0,.13),box(2.7,.85,.34,c,0,.72,-.42,.15),box(.34,.62,1.1,c,-1.28,.52,0,.14),box(.34,.62,1.1,c,1.28,.52,0,.14),...[-.55,.55].map(x=>box(1.06,.24,.8,M("#3559C4",.92),x,.6,.1,.1)),rot(box(.48,.48,.17,M(MANGO,.95),-.8,.93,-.12,.08),-.3,.25,.1),rot(box(.48,.48,.17,M(WHITE,.95),.78,.93,-.12,.08),-.3,-.3,-.1),...[[-1.15,.4],[1.15,.4],[-1.15,-.4],[1.15,-.4]].map(([x,z])=>cyl(.045,.03,.2,WOOD,x,.1,z)))}},
  "원형 탁자":{종류:"쉼",만들기(){return group(cyl(.75,.75,.07,M(WHITE,.35),0,.52,0),...[0,1,2].map(i=>cyl(.07,.07,.5,WOOD,Math.cos(i*2.1)*.4,.25,Math.sin(i*2.1)*.4)),rot(box(.42,.06,.3,NAVY,-.2,.59,.1),0,.3),rot(box(.38,.05,.27,MANGO,-.2,.645,.1),0,.1),pot(.25,.555,-.12,.95))}},
  "라운지 팟":{종류:"쉼",만들기(){const s=mesh(G("pod",()=>new THREE.SphereGeometry(1.05,36,24,Math.PI*.86,Math.PI*1.28,0,Math.PI*.78)),new THREE.MeshStandardMaterial({color:NAVY,roughness:.85,side:2}),0,1.12,0);s.rotation.y=-Math.PI*.5+Math.PI*.5;return group(s,cyl(.75,.85,.12,WOOD,0,.06,0),scl(ball(.7,M(MANGO,.95),0,.5,0),1,.38,1),rot(box(.5,.45,.18,M(WHITE,.95),0,.9,-.5,.09),-.25))}},
  "러그":{종류:"쉼",깔개:1,만들기(){const g=group(cyl(2.3,2.3,.03,M("#FBF6EA",1),0,.016,0),cyl(2.05,2.05,.03,M("#F9D27A",1),0,.022,0),cyl(1.9,1.9,.03,M("#FBF6EA",1),0,.028,0));g.traverse(o=>o.castShadow=false);return g}},
  "책장":{종류:"일",만들기(){const g=group(box(2.3,2.5,.05,M("#C99E69"),0,1.25,-.24));for(const x of[-1.12,1.12])g.add(box(.07,2.5,.55,WOOD,x,1.25,0));for(let i=0;i<5;i++)g.add(box(2.24,.06,.53,WOOD,0,.05+i*.6,0));const C=[NAVY,WHITE,"#7E9BD6",MANGO,"#E7DCC8","#3E8E71"];for(let r=0;r<4;r++)for(let i=0;i<13;i++){if((r===1&&i>8)||(r===2&&i<4))continue;const h=.34+(i*7+r*3)%5*.03;g.add(box(.11,h,.32,C[(i*5+r*2)%6],-.96+i*.155,.09+r*.6+h/2,.02,.012))}g.add(pot(.78,.68,.05,1),scl(ball(.17,M(MANGO,.5),-.75,1.46,.05),1,1.2,1));return g}},
  "화이트보드":{종류:"일",만들기(){const g=group(box(2.2,1.3,.06,M("#FFFFFF",.25),0,1.55,0),box(2.3,.06,.1,metal(),0,2.2,0),box(2.3,.06,.16,metal(),0,.9,.03));for(const x of[-1.05,1.05])g.add(cyl(.03,.03,2.15,metal(),x,1.1,0),box(.07,.05,.75,metal(),x,.05,0));["#FFD34D","#A9C8F2","#F2B1A8","#BFE3CD"].forEach((c,i)=>g.add(rot(box(.26,.26,.015,c,-.75+i*.33,1.85-(i%2)*.34,.04,.005),0,0,.05*(i%2?1:-1))));g.add(limb(V(.45,1.35,.04),V(.62,1.6,.04),.012,NAVY),limb(V(.62,1.6,.04),V(.75,1.45,.04),.012,NAVY),limb(V(.75,1.45,.04),V(.95,1.85,.04),.012,NAVY));return g}},
  "웨이퍼 전시대":{종류:"일",만들기(){const t=canvasTex(256,256,(c,w)=>{const a=c.createLinearGradient(0,0,w,w);["#7FA5F0","#C39BE8","#F0B7C9","#8FD6D9","#7FA5F0"].forEach((x,i)=>a.addColorStop(i/4,x));c.fillStyle=a;c.fillRect(0,0,w,w);c.strokeStyle="#33406B";c.lineWidth=2;for(let i=0;i<=w;i+=21){c.beginPath();c.moveTo(i,0);c.lineTo(i,w);c.moveTo(0,i);c.lineTo(w,i);c.stroke()}});const d=mesh(new THREE.CylinderGeometry(.62,.62,.03,48),[M(STEEL,.2,.9),new THREE.MeshStandardMaterial({map:t,metalness:.45,roughness:.2}),M(STEEL)],0,1.72,0);d.rotation.set(Math.PI/2-.12,0,0);return group(box(.9,.9,.7,M(WHITE,.4),0,.45,0),box(.94,.06,.74,NAVY,0,.93,0),rot(ring(.64,.035,M(MANGO,.4,.3),0,1.72,0),-.12),cyl(.05,.09,.18,metal(),0,1.04,0),d)}},
  "트로피":{종류:"멋",만들기(){const o=M("#FFC83A",.22,.75);return group(box(.75,1,.75,M(NAVY,.5),0,.5,0),box(.8,.05,.8,WHITE,0,1.02,0),cyl(.15,.19,.1,DARK,0,1.1,0),cyl(.035,.07,.22,o,0,1.25,0),mesh(G("cup",()=>new THREE.LatheGeometry([[0,0],[.12,.02],[.21,.16],[.24,.38],[.21,.38],[.18,.18],[0,.06]].map(a=>new THREE.Vector2(...a)),32)),o,0,1.34,0),...[-1,1].map(s=>ring(.1,.024,o,s*.26,1.55,0)))}},
  "네온 사인":{종류:"멋",만들기(){const t=canvasTex(1024,256,(c,w,h)=>{c.fillStyle="#17234C";c.fillRect(0,0,w,h);c.font="800 150px Pretendard,'Malgun Gothic',sans-serif";c.textAlign="center";c.textBaseline="middle";c.shadowColor="#FFB800";c.shadowBlur=36;c.strokeStyle="#FFC933";c.lineWidth=7;c.strokeText("NEXORA",w/2,h/2+8);c.shadowBlur=0;c.strokeStyle="#FFF3CC";c.lineWidth=2;c.strokeText("NEXORA",w/2,h/2+8)});return group(box(2.7,.8,.1,"#17234C",0,2,0),flat(2.6,.66,t,0,2,.056,1),...[-1,1].map(s=>cyl(.035,.035,1.7,metal(),s*1.1,.85,0)),...[-1,1].map(s=>box(.1,.06,.7,metal(),s*1.1,.03,0)))}},
  "스탠드 조명":{종류:"멋",만들기(){return group(cyl(.26,.28,.05,DARK,0,.03,0),cyl(.022,.022,1.95,M(DARK,.4,.5),0,1,0),mesh(G("shade",()=>new THREE.CylinderGeometry(.22,.38,.42,32,1,true)),new THREE.MeshStandardMaterial({color:"#FFE3A1",emissive:"#FFC24D",emissiveIntensity:.75,side:2}),0,2.05,0),ball(.1,M("#FFF2CC",.5,0,1.6),0,2.02,0))}},
  "몬스테라":{종류:"초록",만들기(){return group(cyl(.38,.29,.58,M(WHITE,.6),0,.29,0),cyl(.34,.34,.04,"#5B4334",0,.56,0),...leafy(13,1.95,.72,.3))}},
  "망고 나무":{종류:"초록",만들기(){const g=group(cyl(.42,.34,.55,M(NAVY,.6),0,.28,0),cyl(.38,.38,.04,"#5B4334",0,.54,0),limb(V(0,.5,0),V(.05,1.5,0),.065,"#8A6142"),limb(V(.04,1.2,0),V(.35,1.75,.1),.04,"#8A6142"));for(let i=0;i<13;i++){const a=i*2.4,r=.2+i%4*.13;g.add(scl(ball(.33,i%2?LEAF:LEAF2,.08+Math.cos(a)*r,1.85+(i%5)*.13,Math.sin(a)*r),1,.8,1))}for(const[x,y,z]of[[-.35,1.6,.4],[.42,1.65,.4],[.05,1.85,.62],[.6,2,.15],[-.5,1.95,.2]])g.add(scl(ball(.105,M("#FFB21A",.45),x,y,z),.9,1.2,.85));return g}},
  "고양이":{종류:"초록",만들기(){const f=M("#F0A95A",.95),w=M("#FFF7EA",.95),g=group(scl(ball(.27,f,0,.27,-.06),.95,1,1.2),scl(ball(.17,w,0,.25,.16),.9,1.1,.7)),h=group(scl(ball(.215,f,0,0,0),1.08,.95,.95),scl(ball(.09,w,0,-.06,.17),1.25,.8,.7),ball(.022,"#D9706A",0,-.03,.235));for(const s of[-1,1]){h.add(rot(mesh(G("ear",()=>new THREE.ConeGeometry(.085,.15,16)),f,s*.13,.2,0),0,0,-s*.25),scl(ball(.03,M("#251A17",.2),s*.085,.03,.19),.8,1.2,.5));g.add(scl(ball(.07,w,s*.11,.05,.24),1,.7,1.3))}h.position.set(0,.6,.14);const t=group(limb(V(0,0,0),V(.18,.05,-.22),.045,f),limb(V(.18,.05,-.22),V(.26,.3,-.3),.043,f));t.position.set(0,.14,-.3);g.add(h,t);g.userData.tail=t;return g}},
  "축구공":{종류:"멋",만들기(){const g=group(ball(.24,M("#FFFFFF",.4),0,.24,0));for(let i=0;i<12;i++){const y=1-(i+.5)/6,a=i*2.4,r=Math.sqrt(1-y*y);g.add(scl(ball(.062,M("#1F2740",.4),Math.cos(a)*r*.2,.24+y*.2,Math.sin(a)*r*.2),1))}return g}}
};

/* ── 방 ── */
function floorTex(kind){
  const t=canvasTex(1024,1024,(c,w)=>{
    if(kind==="카펫"){c.fillStyle="#8D9BC4";c.fillRect(0,0,w,w);for(let i=0;i<26000;i++){c.fillStyle=i%2?"#ffffff18":"#1b2e6b1c";c.fillRect(Math.random()*w,Math.random()*w,3,3)}return}
    if(kind==="콘크리트"){c.fillStyle="#CDD1D8";c.fillRect(0,0,w,w);for(let i=0;i<500;i++){c.fillStyle=i%2?"#ffffff14":"#5a657a0c";c.beginPath();c.arc(Math.random()*w,Math.random()*w,20+Math.random()*70,0,7);c.fill()}return}
    const C=kind==="나무"?["#E3BE90","#DDB482","#EBCBA2","#E6C296"]:["#EFDCC0","#E9D3B3","#F3E3CB","#ECD8BA"],h=64,l=256;
    for(let y=0,r=0;y<w;y+=h,r++)for(let x=-l;x<w+l;x+=l){const o=(r%4)*64;c.fillStyle=C[((x/l+8)*3+r*5)%4|0];c.fillRect(x+o,y,l,h);c.fillStyle="#6b431c14";for(let k=0;k<4;k++)c.fillRect(x+o,y+10+k*14,l,1.5);c.fillStyle="#6b431c30";c.fillRect(x+o,y,l,2);c.fillRect(x+o,y,2,h)}
  });t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(4.4,2.8);return t;
}
const skyTex=eve=>canvasTex(1400,420,(c,w,h)=>{
  const g=c.createLinearGradient(0,0,0,h);(eve?["#26326B","#B66A8C","#FFC07A"]:["#D3E3F4","#E6EFF9","#F7FAFD"]).forEach((x,i)=>g.addColorStop(i/2,x));c.fillStyle=g;c.fillRect(0,0,w,h);
  if(!eve)return;
  c.fillStyle=eve?"#3E3F74":"#9DBFB4";c.beginPath();c.moveTo(0,h);for(let x=0;x<=w;x+=20)c.lineTo(x,h-120-Math.sin(x/210)*46-Math.sin(x/90)*14);c.lineTo(w,h);c.fill();
  c.fillRect(676,150,8,120);c.fillRect(668,190,24,16);c.fillRect(679,105,2,50);
  for(let i=0;i<64;i++){const x=i*22.5,bh=45+(i*37)%95;c.fillStyle=eve?["#2B2F5E","#353A6D","#22264F"][i%3]:["#E4EBF2","#CBD8E6","#D9E2EC"][i%3];c.fillRect(x,h-bh,20,bh);c.fillStyle=eve?"#FFD27A":"#9DB3CB";for(let y=h-bh+8;y<h-6;y+=13)for(let k=0;k<2;k++)if(!eve||(i*3+y+k*5)%3<1.5)c.fillRect(x+4+k*8,y,4,6)}
});
const wrap=(c,t,w)=>{let o="",r=[];for(const a of t){if(c.measureText(o+a).width>w){r.push(o);o=a.trim()}else o+=a}return[...r,o]};
const boardTex=({nums,list,bars=[]})=>canvasTex(1260,589,(c,w,h)=>{const F="Pretendard,'Malgun Gothic',sans-serif";c.fillStyle="#fff";c.fillRect(0,0,w,h);c.textBaseline="middle";
  nums.forEach(([t,v],i)=>{const x=i*w/4;c.fillStyle=NAVY;c.fillRect(x,0,w/4+1,222);c.fillStyle="#fff";c.textAlign="center";c.font="800 104px "+F;c.fillText(v,x+w/8,82);c.fillStyle="#D5DDF5";c.font="700 44px "+F;c.fillText(t,x+w/8,176)});c.fillStyle=MANGO;c.fillRect(0,222,w,8);
  // 먼저 볼 것 한 줄과 단계별 인원 막대. 값은 현황표에서 센 것이다
  const top=list[0]?wrap(c,(c.font="750 50px "+F,list[0]),w-440):null;c.fillStyle="#0F1B3D";c.textAlign="left";if(top){c.fillStyle=MANGO;c.beginPath();c.arc(232,276,15,0,7);c.fill();c.fillStyle="#0F1B3D";c.fillText(top[0]+(top[1]?"…":""),264,278)}
  const x0=215,bw=(w-x0-30)/bars.length,base=462,H=top?105:165,mx=Math.max(1,...bars.map(b=>b[1]));c.textAlign="center";
  bars.forEach(([t,v,k],i)=>{const x=x0+bw*(i+.5),hh=Math.max(4,v/mx*H);c.fillStyle=k?MANGO:NAVY;c.beginPath();c.roundRect(x-44,base-hh,88,hh,[10,10,0,0]);c.fill();c.fillStyle="#0F1B3D";c.font="800 50px "+F;c.fillText(v,x,base-hh-30);c.fillStyle="#33405F";c.font="750 45px "+F;c.fillText(t,x,base+42)});
  c.fillStyle="#C9D2E0";c.fillRect(x0,base,w-x0-30,4)});

/* ── 사무실 ── */
export function createOffice(el,on){
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:"high-performance"});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.toneMapping=THREE.NeutralToneMapping;
  el.prepend(renderer.domElement);renderer.domElement.setAttribute("aria-hidden","true");
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(26,1,1,120),ctl=new OrbitControls(cam,renderer.domElement);
  const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromScene(new RoomEnvironment(),.04).texture;pm.dispose();
  const sun=new THREE.DirectionalLight("#fff",2.1),sky=new THREE.HemisphereLight("#fff","#E8C79B",.7);sun.castShadow=true;sun.position.set(-9,16,11);sun.shadow.mapSize.set(4096,4096);Object.assign(sun.shadow.camera,{left:-19,right:19,top:16,bottom:-17,near:1,far:52});sun.shadow.bias=-.0004;sun.shadow.normalBias=.03;sun.shadow.radius=7;scene.add(sun,sky);
  Object.assign(ctl,{enableDamping:true,dampingFactor:.12,minPolarAngle:.55,maxPolarAngle:1.25,minAzimuthAngle:-.25,maxAzimuthAngle:1.05,screenSpacePanning:false,zoomToCursor:true});
  let room,decor=null,staff=new Map(),props=[],data=null,editing=false,sel=null,pick=null,drag=null,boardKey="",roomKey="",visible=true,board,touched=false,hands=[],tick=-1;
  const tags=document.createElement("div");tags.className="tags";el.append(tags);
  const mark=rot(ring(1,.035,M(MANGO,.5,0,.7),0,.05,0),Math.PI/2);mark.castShadow=false;mark.visible=false;scene.add(mark);
  const under=mesh(new THREE.PlaneGeometry(80,60),new THREE.ShadowMaterial({color:"#5B7396",opacity:.2}),0,-.82,0);under.rotation.x=-Math.PI/2;under.castShadow=false;scene.add(under);
  const paths=group();scene.add(paths);

  function buildRoom(){
    const key=[decor.벽,decor.바닥,decor.시간].join();if(key===roomKey)return;roomKey=key;boardKey="";tick=-1;
    if(room){scene.remove(room);room.traverse(o=>{if(o.userData.own){o.geometry.dispose();o.material.map?.dispose();o.material.dispose()}})}
    const eve=decor.시간==="저녁",W=M(decor.벽,.95),trim=M("#FFFFFF",.7);room=group();
    const f=mesh(new THREE.PlaneGeometry(22,14),new THREE.MeshStandardMaterial({map:floorTex(decor.바닥),roughness:decor.바닥==="카펫"?1:.62}));f.rotation.x=-Math.PI/2;f.castShadow=false;f.userData.own=1;
    room.add(f,box(22.9,.8,14.9,trim,0,-.41,0,.14),box(22.7,.32,.3,trim,0,.05,7.18,.1),box(.3,.32,14.7,trim,11.18,.05,0,.1));
    // 뒷벽, 왼쪽 벽(창이 뚫린 자리만 비운다)
    room.add(box(22.7,4.3,.32,W,0,2.1,-7.16,.05),box(22.76,.14,.4,trim,0,4.28,-7.16,.06),box(22,.2,.06,trim,0,.12,-6.98,.02));
    room.add(box(.32,1.15,14.4,W,-11.16,.56,0,.05),box(.32,.62,14.4,W,-11.16,3.95,0,.05),box(.32,3,1.3,W,-11.16,2.4,-6.4,.05),box(.32,3,1.7,W,-11.16,2.4,6.3,.05),box(.4,.14,14.76,trim,-11.16,4.28,0,.06),box(.06,.2,14,trim,-10.98,.12,0,.02));
    const s=flat(11.4,2.6,skyTex(eve),-11.3,2.4,-.15,1);s.rotation.y=Math.PI/2;s.userData.own=1;room.add(s);const fr=M(NAVY,.5,.1);
    for(let i=0;i<=6;i++)room.add(box(.1,2.62,.08,fr,-11.08,2.4,-5.75+i*1.87,.01));for(const y of[1.12,2.75,3.68])room.add(box(.1,.08,11.3,fr,-11.08,y,-.14,.01));room.add(box(.5,.08,11.5,trim,-10.9,1.08,-.14));
    // 검수실 유리
    const glass=new THREE.MeshStandardMaterial({color:"#BFE0F0",transparent:true,opacity:.2,roughness:.05,metalness:.1,side:2,depthWrite:false}),mt=M("#8FA0B8",.3,.7);
    const pane=(w,x,z,r)=>{const o=mesh(new THREE.PlaneGeometry(w,2.7),glass,x,1.35,z);o.rotation.y=r;o.castShadow=false;room.add(o)};
    pane(5,5.2,-4.5,Math.PI/2);pane(3.4,9.3,-2,0);
    room.add(box(.09,.09,5,mt,5.2,2.72,-4.5),box(5.8,.09,.09,mt,8.1,2.72,-2),box(.09,.07,5,mt,5.2,.04,-4.5),box(3.4,.07,.09,mt,9.3,.04,-2));for(const[x,z]of[[5.2,-2],[5.2,-4.5],[7.6,-2],[11,-2]])room.add(box(.09,2.75,.09,mt,x,1.37,z));
    const c=mesh(new THREE.PlaneGeometry(5.8,5),M("#D9E1EE",1),8.1,.012,-4.5);c.rotation.x=-Math.PI/2;c.castShadow=false;room.add(c);
    // 벽 장식: NEXORA 글자와 웨이퍼 그림
    const n=canvasTex(1024,220,(k,w,h)=>{k.font="800 170px Pretendard,'Malgun Gothic',sans-serif";k.textAlign="center";k.textBaseline="middle";k.fillStyle=decor.벽==="#2B3A6E"?"#FFB800":NAVY;k.fillText("NEXORA",w/2,h/2)});const nm=mesh(new THREE.PlaneGeometry(2.6,.56),new THREE.MeshStandardMaterial({map:n,transparent:true,roughness:.6}),-4.25,3.75,-6.98);nm.castShadow=false;nm.userData.own=1;room.add(nm);
    const face=mesh(new THREE.CylinderGeometry(.56,.56,.08,48),M("#FFFFFF",.5),0,0,0);face.rotation.x=Math.PI/2;hands=[box(.055,.3,.02,NAVY,0,.12,.06,.01),box(.04,.42,.02,MANGO,0,.18,.075,.01)].map(o=>group(o));
    const ck=group(face,ring(.56,.045,M("#D3DAE6",.5),0,0,.02),...hands,ball(.045,NAVY,0,0,.08));for(let k=0;k<12;k++){const a=k*Math.PI/6;ck.add(rot(box(.025,k%3?.05:.1,.012,"#7D8AA5",Math.sin(a)*.45,Math.cos(a)*.45,.045,.004),0,0,-a))}ck.position.set(8.1,3.3,-6.95);room.add(ck);
    board=group(box(6.3,3.05,.09,M(WOOD,.6),0,0,0));board.position.set(.3,2.95,-6.93);room.add(board);
    // 천장 등
    for(const x of[-7,-1,4.2])if(eve){const l=new THREE.PointLight("#FFC375",34,13,1.7);l.position.set(x,3.7,.6);room.add(l)}
    sun.intensity=eve?.55:2;sun.color.set(eve?"#FF9E6B":"#FFF9F0");sky.intensity=eve?.35:.95;sky.groundColor.set(eve?"#E8C79B":"#F1E9E2");scene.environmentIntensity=eve?.28:.62;
    scene.add(room);
  }
  function buildBoard(list){const k=JSON.stringify(list);if(k===boardKey&&board.children.length>1)return;boardKey=k;if(board.children[1]){board.children[1].material.map.dispose();board.remove(board.children[1])}board.add(flat(6.1,2.85,boardTex(list),0,0,.05))}
  const place=(o,a)=>{o.position.set(a[0],0,a[1]);o.rotation.y=a[2]};
  function buildStaff(){
    data.people.forEach((p,i)=>{
      const key=[p.색,p.머리,p.안경,p.이름].join();let s=staff.get(p.id);
      if(!s||s.key!==key){if(s){scene.remove(s.o);s.tag.remove()}const o=station(p,i),tag=document.createElement("button");tag.className="tag";tag.dataset.id=p.id;s={o,tag,key};staff.set(p.id,s);scene.add(o);tags.append(tag);tag.onclick=()=>on.person(p.id)}
      s.pos=[...(decor.자리[p.id]||DEFAULT.자리[p.id]||[4.6+(i%3)*2.8,.6,0])];place(s.o,s.pos);
      const work=WORK.has(p.status);s.work=work;s.read=p.status==="검수 중"||p.status==="자료 확인 중";s.rest=p.status==="업무 완료";s.bad=TONE(p.status)==="rej";s.o.userData.paper.visible=s.read;
      s.tag.innerHTML=`${["work","rej"].includes(TONE(p.status))?`<i data-s="${TONE(p.status)}"></i>`:""}<b></b><span></span>${p.left?`<em title="밀린 일">${p.left}</em>`:""}`;s.tag.querySelector("b").textContent=p.이름;s.tag.querySelector("span").textContent=p.status==="대기 중"?"":p.status==="업무 완료"?"완료":p.status;
      s.tag.setAttribute("aria-label",`${p.이름}, ${p.status}${p.left?`, 밀린 일 ${p.left}건`:""}`);s.tag.classList.toggle("on",sel===p.id);
      s.o.userData.scr.emissiveIntensity=work?1.5:.25;s.o.userData.person.smile.rotation.z=s.bad?Math.PI*.1:Math.PI*1.1;s.o.userData.person.smile.position.y=s.bad?-.16:-.118;
    });
    for(const[id,s]of staff)if(!data.people.some(p=>p.id===id)){scene.remove(s.o);s.tag.remove();staff.delete(id)}
    paths.clear();const L=staff.get("lead");
    for(const[id,s]of staff)if(id!=="lead"&&s.work&&L){const a=V(L.pos[0],.06,L.pos[1]+1.1),b=V(s.pos[0],.06,s.pos[1]+1.1),n=Math.ceil(a.distanceTo(b)/.42);for(let i=1;i<n;i++){const d=ball(.075,M(MANGO,.5,0,.5),0,0,0);d.position.lerpVectors(a,b,i/n);d.castShadow=false;d.userData.t=i/n;paths.add(d)}}
  }
  function buildProps(){for(const o of props)scene.remove(o);props=decor.소품.map((a,i)=>{const o=ITEMS[a[0]]?.만들기();if(!o)return group();if(!ITEMS[a[0]].깔개)o.scale.setScalar(a[0]==="고양이"||a[0]==="축구공"?1.5:1.3);o.userData.prop=i;place(o,a.slice(1));scene.add(o);return o})}
  const target=()=>pick===null?null:typeof pick==="number"?{o:props[pick],a:decor.소품[pick],k:1}:{o:staff.get(pick)?.o,a:staff.get(pick)?.pos,k:0};
  function marker(){const t=editing&&target();mark.visible=!!(t&&t.o);if(mark.visible){const s=new THREE.Box3().setFromObject(t.o).getSize(V(0,0,0));mark.position.set(t.o.position.x,.05,t.o.position.z);mark.scale.setScalar(Math.max(s.x,s.z)/2+.12)}}
  function dirty(){renderer.shadowMap.needsUpdate=true}
  renderer.shadowMap.autoUpdate=false;

  /* 카메라: 방 전체가 화면에 꽉 차도록 거리를 맞춘다 */
  function fit(){
    const c=V(-.3,.7,.35),d=V(Math.sin(.17)*Math.cos(.7),Math.sin(.7),Math.cos(.17)*Math.cos(.7));let lo=8,hi=100;
    const P=[];for(const x of[-11.35,11.35])for(const z of[-7.35,7.35])for(const y of[-.4,x>0&&z>0?.3:4.35])P.push(V(x,y,z));
    for(let i=0;i<22;i++){const m=(lo+hi)/2;cam.position.copy(c).addScaledVector(d,m);cam.lookAt(c);cam.updateMatrixWorld();const ok=P.every(p=>{const q=p.clone().project(cam);return Math.abs(q.x)<.985&&q.y<.97&&q.y>-.97});ok?hi=m:lo=m}
    cam.position.copy(c).addScaledVector(d,hi);
    // 위아래 가운데로
    let a=9,b=-9;cam.lookAt(c);cam.updateMatrixWorld();for(const p of P){const y=p.clone().project(cam).y;a=Math.min(a,y);b=Math.max(b,y)}
    const up=V(0,1,0).applyQuaternion(cam.quaternion).multiplyScalar((a+b)/2*hi*Math.tan(cam.fov*Math.PI/360));cam.position.add(up);ctl.target.copy(c).add(up);ctl.minDistance=hi*.28;ctl.maxDistance=hi*1.12;ctl.update();touched=false;
  }
  function size(){const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;renderer.setSize(w,h);cam.aspect=w/h;cam.updateProjectionMatrix();if(!touched)fit()}
  new ResizeObserver(size).observe(el);ctl.addEventListener("start",()=>touched=true);

  /* 고르기와 끌기 */
  const ray=new THREE.Raycaster(),ground=new THREE.Plane(UP,0),mouse=new THREE.Vector2();
  const aim=e=>{const b=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1);ray.setFromCamera(mouse,cam)};
  const floorAt=()=>ray.ray.intersectPlane(ground,V(0,0,0));
  function hit(e){aim(e);const L=[...[...staff.values()].map(s=>s.o),...props];const h=ray.intersectObjects([...L,board],true)[0];if(!h)return null;let o=h.object;while(o){if(o===board)return"board";if(o.userData.id)return o.userData.id;if(o.userData.prop!==undefined)return o.userData.prop;o=o.parent}return null}
  const dom=renderer.domElement;let down=null;
  dom.addEventListener("pointerdown",e=>{if(e.button)return;down=[e.clientX,e.clientY];if(!editing)return;const h=hit(e);if(h===null||h==="board")return;pick=h;const t=target(),p=floorAt();if(!t.o||!p)return;ctl.enabled=false;dom.setPointerCapture(e.pointerId);drag={dx:t.a[0]-p.x,dz:t.a[1+t.k]-p.z,moved:false};if(t.k)drag.dx=t.a[1]-p.x;marker();on.pick(pick)},true);
  dom.addEventListener("pointermove",e=>{
    if(drag){aim(e);const p=floorAt(),t=target();if(!p)return;const q=(v,l)=>Math.max(-l,Math.min(l,Math.round(v*10)/10));t.a[t.k]=q(p.x+drag.dx,10.4);t.a[t.k+1]=q(p.z+drag.dz,6.4);place(t.o,t.a.slice(t.k));drag.moved=true;marker();dirty()}
    else if(!e.buttons)dom.style.cursor=hit(e)!==null&&!(hit(e)==="board"&&editing)&&(editing||typeof hit(e)!=="number")?(editing?"grab":"pointer"):""});
  const end=e=>{ctl.enabled=true;if(drag){if(drag.moved)commit();drag=null;return}if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;const h=hit(e);if(editing){if(h===null){pick=null;marker();on.pick(null)}}else if(h==="board")on.board();else if(typeof h==="string")on.person(h)};
  dom.addEventListener("pointerup",end);dom.addEventListener("pointercancel",()=>{ctl.enabled=true;drag=null});
  function commit(){for(const[id,s]of staff)decor.자리[id]=s.pos;buildStaff();dirty();on.save(decor)}

  /* 움직임 */
  let last=0;const fly=[];const still=matchMedia("(prefers-reduced-motion:reduce)"),v=V(0,0,0);
  function frame(ms){
    requestAnimationFrame(frame);if(!visible||document.hidden||!decor||ms-last<30)return;last=ms;const t=ms/1000;
    if(!still.matches){
      for(const s of staff.values()){const p=s.o.userData.person,k=t+p.seed;
        p.body.rotation.x+=((s.rest?-.09:0)-p.body.rotation.x)*.1;s.o.userData.paper.rotation.z=Math.sin(k*1.1)*.05;p.head.rotation.set(s.bad?.22:s.read?.24+Math.sin(k*1.3)*.04:s.work?.1+Math.sin(k*1.6)*.03:Math.sin(k*.7)*.03,s.work?-.18+Math.sin(k*.8)*.06:Math.sin(k*.45)*.24,s.bad?.08:Math.sin(k*.6)*.03);p.body.scale.y=1+Math.sin(k*1.9)*.006;
        p.eyes.scale.y=(k%4.3)<.13?.12:1;p.arms.forEach((a,i)=>a.position.y=s.work&&!s.read?Math.max(0,Math.sin(t*13+i*3.1))*.035:0)}
      for(const o of props)if(o.userData.tail)o.userData.tail.rotation.y=Math.sin(t*2)*.45;
      for(let i=fly.length;i--;){const f=fly[i],q=(t-(f.t??=t))/1.3;if(q>=1){scene.remove(f.o);fly.splice(i,1);continue}const e=q*q*(3-2*q);f.o.position.lerpVectors(f.a,f.b,e);f.o.position.y+=Math.sin(q*Math.PI)*1.6;f.o.rotation.set(.4,q*5,.2)}
      for(const d of paths.children)d.scale.setScalar(.7+.75*Math.max(0,Math.sin((d.userData.t*3-t*1.4)*Math.PI*2)));
    }
    const mn=Math.floor(Date.now()/6e4);if(mn!==tick&&hands.length){tick=mn;const n=new Date(),m=n.getMinutes();hands[0].rotation.z=-(n.getHours()%12+m/60)*Math.PI/6;hands[1].rotation.z=-m*Math.PI/30;dirty()}
    ctl.target.x=Math.max(-10,Math.min(10,ctl.target.x));ctl.target.z=Math.max(-7,Math.min(7,ctl.target.z));ctl.update();renderer.render(scene,cam);
    const w=el.clientWidth,h=el.clientHeight;for(const s of staff.values()){s.o.userData.person.head.getWorldPosition(v);v.y+=s.o.userData.person.leaf?1.05:.9;v.project(cam);s.tag.style.transform=`translate(${((v.x+1)/2*w).toFixed(1)}px,${((1-v.y)/2*h).toFixed(1)}px) translate(-50%,-100%)`}
  }
  requestAnimationFrame(frame);

  return{
    update(d){if(drag)return;data=d;if(!decor){decor=structuredClone(d.decor||DEFAULT);buildRoom();buildProps();size()}buildBoard(d.board);buildStaff();marker();dirty()},
    select(id){sel=id;for(const[k,s]of staff)s.tag.classList.toggle("on",k===id)},
    hand(a,b){const A=staff.get(a),B=staff.get(b);if(!A||!B||!visible||document.hidden||still.matches||fly.length>8)return;const o=group(box(.62,.05,.8,M(MANGO,.6)),box(.54,.03,.7,"#FFFFFF",0,.04,0));fly.push({o,a:V(A.pos[0],2.2,A.pos[1]),b:V(B.pos[0],2.2,B.pos[1])});o.position.copy(fly.at(-1).a);scene.add(o)},
    show(x){visible=x;if(x)size()},
    edit(x){editing=x;pick=null;marker();el.classList.toggle("editing",x)},
    zoom(k){touched=true;const d=cam.position.clone().sub(ctl.target);d.setLength(Math.max(ctl.minDistance,Math.min(ctl.maxDistance,d.length()*k)));cam.position.copy(ctl.target).add(d);ctl.update()},
    home:fit,get decor(){return decor},get pick(){return pick},
    add(k){if(decor.소품.length>=80)return false;ray.setFromCamera(mouse.set(0,-.2),cam);const p=floorAt()||V(0,0,3),n=decor.소품.length;decor.소품.push([k,Math.max(-9,Math.min(9,Math.round((p.x+(n%5-2)*.7)*10)/10)),Math.max(-5,Math.min(5.8,Math.round((p.z+(n%3)*.7)*10)/10)),0]);buildProps();pick=n;marker();commit();on.pick(n);return true},
    turn(r){const t=target();if(!t)return;t.a[t.k+2]=((t.a[t.k+2]+r)%(Math.PI*2));place(t.o,t.a.slice(t.k));marker();commit()},
    move(x,z){const t=target();if(!t)return;const q=(n,l)=>Math.max(-l,Math.min(l,Math.round(n*10)/10));t.a[t.k]=q(t.a[t.k]+x,10.4);t.a[t.k+1]=q(t.a[t.k+1]+z,6.4);place(t.o,t.a.slice(t.k));marker();commit()},
    remove(){if(typeof pick!=="number")return;decor.소품.splice(pick,1);pick=null;buildProps();marker();commit();on.pick(null)},
    set(k,x){decor[k]=x;buildRoom();buildBoard(data.board);commit()},
    reset(){decor=structuredClone(DEFAULT);pick=null;for(const s of staff.values())s.pos=null;buildRoom();buildBoard(data.board);buildProps();buildStaff();marker();commit();on.pick(null)}
  };
}

/* ── 작은 그림: 직원 얼굴, 가구 목록 ── */
const pics=new Map();let mini;
function shoot(key,make,look){
  if(pics.has(key))return pics.get(key);
  if(!mini){const r=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setSize(192,192);r.toneMapping=THREE.NeutralToneMapping;const s=new THREE.Scene(),d=new THREE.DirectionalLight("#fff",2.4);d.position.set(-3,5,6);s.add(d,new THREE.HemisphereLight("#fff","#E9D8C4",2.3));mini={r,s,c:new THREE.PerspectiveCamera(24,1,.1,60)}}
  const o=make();mini.s.add(o);look(o,mini.c);mini.r.render(mini.s,mini.c);const u=mini.r.domElement.toDataURL();mini.s.remove(o);pics.set(key,u);return u;
}
export const faceURL=(p,i)=>shoot([p.id,p.색,p.머리,p.안경].join(),()=>person(p,i),(o,c)=>{c.position.set(.7,1.75,3.1);c.lookAt(0,1.47,0)});
export const itemURL=k=>shoot(k,()=>ITEMS[k].만들기(),(o,c)=>{const s=new THREE.Box3().setFromObject(o).getBoundingSphere(new THREE.Sphere());c.position.copy(s.center).add(V(.55,.5,1).setLength(s.radius/Math.sin(.2)));c.lookAt(s.center)});
