{
const BRANCHES=["CAFE","ONENIMMAN","CONTEMP","GROUND","GENERAL COFFEE","BAANKANGWAT","Kiln Matcha","QUARTER","GRAPH X","GRAPH THAPAE","GRAPH PHUKET","Kiln Matcha PHUKET"];
const DN=["จันทร์","อังคาร","พุธ","พฤหัส","ศุกร์","เสาร์","อาทิตย์"];
const DS=["จ.","อ.","พ.","พฤ.","ศ.","ส.","อา."];
const TH_M=["ม.ค.","ก.พ.","มี.ค.","เม.ย.","พ.ค.","มิ.ย.","ก.ค.","ส.ค.","ก.ย.","ต.ค.","พ.ย.","ธ.ค."];
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad=n=>String(n).padStart(2,"0");
const iso=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const monday=d=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()-((x.getDay()+6)%7));return x};
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const fmtD=d=>d.getDate()+" "+TH_M[d.getMonth()];
const mins=t=>{if(!t||!/^\d\d:\d\d$/.test(t))return null;const[h,m]=t.split(":").map(Number);return h*60+m};
const fmtH=h=>(Math.round(h*100)/100).toLocaleString("th-TH",{maximumFractionDigits:2});
const fmtT=t=>t&&/^\d\d:\d\d$/.test(t)?t.replace(":",".")+" น.":"";
const HH=[...Array(24)].map((_,i)=>pad(i)),MM=[...Array(60)].map((_,i)=>pad(i));
function tsel(v,attrs,label){const[h,m]=(v&&/^\d\d:\d\d$/.test(v))?v.split(":"):["",""];
  return `<span class="ts" ${attrs||""}><select data-tp="h" aria-label="${esc(label||"")} ชั่วโมง"><option value="">--</option>${HH.map(x=>`<option${x===h?" selected":""}>${x}</option>`).join("")}</select><b>.</b><select data-tp="m" aria-label="${esc(label||"")} นาที"><option value="">--</option>${MM.map(x=>`<option${x===m?" selected":""}>${x}</option>`).join("")}</select><span class="u">น.</span></span>`}
function tval(w){const h=w.querySelector('[data-tp="h"]').value,m=w.querySelector('[data-tp="m"]').value;if(!h)return"";return h+":"+(m||"00")}
const tget=id=>tval($(id));
function tset(id,v){$(id).outerHTML=tsel(v,`id="${id}"`)}
const thDate=d=>"วัน"+DN[(d.getDay()+6)%7]+"ที่ "+d.getDate()+" "+TH_M[d.getMonth()]+" "+(d.getFullYear()+543);
const money=n=>n.toLocaleString("th-TH",{maximumFractionDigits:0});

let db=null,live=false;
let staff=[];            // {id,name,branch,type,rate,off:[],s,e}
let entries={};          // sid -> {week,sid,d:{0:{s,e,b,m}}}
let wk=monday(new Date()),tab="me",meWk=null,meEnt={},dayIdx=(new Date().getDay()+6)%7,branch="ALL",editId=null,delArm=null;
let unsubE=null;const timers={};

// local fallback when shared storage is unavailable
const LS={get(k){try{return JSON.parse(localStorage.getItem("pt_"+k))}catch(e){return null}},set(k,v){try{localStorage.setItem("pt_"+k,JSON.stringify(v))}catch(e){}}};

function toast(t){const el=$("toast");el.textContent=t;el.classList.add("on");clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove("on"),1800)}
function status(t){const el=$("status");el.hidden=!t;el.textContent=t||""}

const wkKey=()=>iso(wk);
const vis=()=>staff.filter(s=>branch==="ALL"||s.branch===branch).sort((a,b)=>(a.branch+a.name).localeCompare(b.branch+b.name,"th"));
function cell(sid,i){return entries[sid]?.d?.[i]||{}}
function isOff(s,i){const c=cell(s.id,i);if(c.m==="off")return true;if(c.m==="work")return false;return (s.off||[]).includes(i)}
function hrs(s,i){if(isOff(s,i))return 0;const c=cell(s.id,i);const a=mins(c.s),b=mins(c.e);if(a==null||b==null)return 0;let d=b-a;if(d<=0)d+=1440;d-=Number(c.b)||0;return Math.max(0,d)/60}
const wkHrs=s=>[0,1,2,3,4,5,6].reduce((t,i)=>t+hrs(s,i),0);

function setCell(sid,i,patch){
  const e=entries[sid]?structuredClone(entries[sid]):{week:wkKey(),sid,d:{}};
  e.d[i]={...(e.d[i]||{}),...patch};entries[sid]=e;
  saveEntry(sid);
}
function saveEntry(sid){
  const key=wkKey()+"_"+sid,body=entries[sid];
  if(!live){LS.set("e_"+key,body);return}
  clearTimeout(timers[key]);
  timers[key]=setTimeout(async()=>{
    try{await db.doc("entries/"+key).set(body)}catch(e){fail(e)}finally{delete timers[key]}
  },500);
}
function fail(e){
  if(e?.code==="permission-denied")status("ระบบไม่อนุญาตให้บันทึก — ตรวจ Rules ของ Firestore ตามคู่มือ");
  else if(e?.code==="resource-exhausted")status("ใช้งาน Firebase เกินโควตาฟรีของวันนี้ — ลองใหม่พรุ่งนี้ หรืออัปเกรดแพ็กเกจ");
  else if(e?.code==="unavailable")toast("ไม่มีอินเทอร์เน็ต — จะบันทึกให้เมื่อกลับมาออนไลน์");
  else toast("บันทึกไม่สำเร็จ ลองอีกครั้ง");
}

/* ---------- week grid ---------- */
function renderHead(){
  $("wkLabel").textContent=fmtD(wk)+" – "+fmtD(addD(wk,6))+" "+(addD(wk,6).getFullYear()+543);
  const t=iso(new Date());
  $("gHead").innerHTML="<tr><th>พนักงาน</th>"+DN.map((n,i)=>{const d=addD(wk,i);return `<th class="${iso(d)===t?"today":""}">${n}<br><span class="num">${fmtD(d)}</span></th>`}).join("")+'<th class="tot">รวม</th></tr>';
}
function renderWeek(){
  renderHead();
  const L=vis();
  if(!L.length){$("gBody").innerHTML=`<tr><td colspan="9" class="empty">ยังไม่มีพนักงาน${branch!=="ALL"?"ในสาขานี้":""} — เพิ่มได้ที่แท็บ “รายชื่อพนักงาน”</td></tr>`;renderSum();return}
  $("gBody").innerHTML=L.map(s=>{
    const cells=[0,1,2,3,4,5,6].map(i=>{
      const c=cell(s.id,i),off=isOff(s,i),weekly=(s.off||[]).includes(i);
      if(off)return `<td class="c offc"><div class="cell"><span class="offtag">${weekly&&c.m!=="off"?"วันหยุดประจำ":"หยุด"}</span><button class="mini" data-act="${weekly?"work":"clear"}" data-s="${esc(s.id)}" data-i="${i}">${weekly?"มาทำ":"ยกเลิกหยุด"}</button></div></td>`;
      const h=hrs(s,i);
      return `<td class="c"><div class="cell">
        <span class="lb">เข้า</span>${tsel(c.s,`data-f="s" data-s="${esc(s.id)}" data-i="${i}"`,s.name+" "+DN[i]+" เข้า")}
        <span class="lb">ออก</span>${tsel(c.e,`data-f="e" data-s="${esc(s.id)}" data-i="${i}"`,s.name+" "+DN[i]+" ออก")}
        <div class="h"><span class="num" data-h="${esc(s.id)}_${i}">${h?fmtH(h)+" ชม.":"—"}</span>
        <span>${c.s||c.e?"":`<button class="mini" data-act="fill" data-s="${esc(s.id)}" data-i="${i}" title="ใส่เวลาปกติ">ปกติ</button>`}<button class="mini" data-act="off" data-s="${esc(s.id)}" data-i="${i}">หยุด</button></span></div>
      </div></td>`}).join("");
    const H=wkHrs(s),pay=s.rate?H*s.rate:0;
    return `<tr><td class="who"><b>${esc(s.name)}</b><small>${esc(s.branch)} · ${esc(s.type)}</small></td>${cells}<td class="tot"><b class="num" data-t="${esc(s.id)}">${fmtH(H)}</b><br><small class="num" data-p="${esc(s.id)}">${pay?"฿"+money(pay):""}</small></td></tr>`;
  }).join("");
  renderSum();
}
function renderSum(){
  const L=vis();let H=0,P=0,days=0;
  L.forEach(s=>{H+=wkHrs(s);if(s.rate)P+=wkHrs(s)*s.rate;for(let i=0;i<7;i++)if(hrs(s,i)>0)days++});
  $("sumBox").innerHTML=`<div><span>พนักงาน</span><b class="num">${L.length}</b></div><div><span>ชั่วโมงรวมสัปดาห์นี้</span><b class="num">${fmtH(H)}</b></div><div><span>จำนวนกะ</span><b class="num">${days}</b></div><div><span>ค่าแรงโดยประมาณ</span><b class="num">฿${money(P)}</b></div>`;
}
function liveTotals(sid,i){
  const s=staff.find(x=>x.id===sid);if(!s)return;
  const h=hrs(s,i),el=document.querySelector(`[data-h="${CSS.escape(sid+"_"+i)}"]`);if(el)el.textContent=h?fmtH(h)+" ชม.":"—";
  const H=wkHrs(s),t=document.querySelector(`[data-t="${CSS.escape(sid)}"]`),p=document.querySelector(`[data-p="${CSS.escape(sid)}"]`);
  if(t)t.textContent=fmtH(H);if(p)p.textContent=s.rate?"฿"+money(H*s.rate):"";renderSum();
}

/* ---------- day + hourly ---------- */
const H0=6,H1=24,SPAN=(H1-H0)*60;
function renderDay(){
  const dd=addD(wk,dayIdx);$("dPick").value=iso(dd);
  $("dTitle").textContent=thDate(dd)+(iso(dd)===iso(new Date())?" · วันนี้":"");
  {const L=vis();let n=0,H=0,P=0,off=0;L.forEach(s=>{const h=hrs(s,dayIdx);if(isOff(s,dayIdx))off++;else if(h>0){n++;H+=h;if(s.rate)P+=h*s.rate}});
   $("dSum").innerHTML=`<div><span>ลงงานวันนี้</span><b class="num">${n}</b></div><div><span>หยุด</span><b class="num">${off}</b></div><div><span>ชั่วโมงรวม</span><b class="num">${fmtH(H)}</b></div><div><span>ค่าแรงวันนี้</span><b class="num">฿${money(P)}</b></div>`}
  $("dayBtns").innerHTML=DN.map((n,i)=>`<button aria-pressed="${i===dayIdx}" data-day="${i}">${DS[i]} <span class="num">${addD(wk,i).getDate()}</span></button>`).join("");
  const L=staff.filter(s=>branch==="ALL"||(cell(s.id,dayIdx).br||s.branch)===branch).sort((a,b)=>a.name.localeCompare(b.name,"th")),cov=new Array(H1-H0).fill(0);
  if(!L.length){$("dayList").innerHTML='<div class="empty">ยังไม่มีพนักงาน</div>'}
  else $("dayList").innerHTML=L.map(s=>{
    const c=cell(s.id,dayIdx),off=isOff(s,dayIdx),a=mins(c.s),b=mins(c.e);let seg="";
    if(!off&&a!=null&&b!=null){let e=b<=a?b+1440:b;const st=Math.max(a,H0*60),en=Math.min(e,H1*60);
      if(en>st){seg=`<div class="seg num" style="left:${(st-H0*60)/SPAN*100}%;width:${(en-st)/SPAN*100}%">${esc(fmtT(c.s))}–${esc(fmtT(c.e))}</div>`;
        for(let h=H0;h<H1;h++){const hs=h*60,he=hs+60;if(Math.min(he,e)-Math.max(hs,a)>=30)cov[h-H0]++}}}
    return `<div class="drow"><div class="who"><b>${esc(s.name)}</b><small>${esc(c.br||s.branch)}</small></div><div>
      <div class="track">${off?'<div class="seg" style="left:0;width:100%;background:transparent;color:var(--mute)">หยุด</div>':seg}</div>
      <div class="ded">${off?`<button class="mini" data-act="${(s.off||[]).includes(dayIdx)?"work":"clear"}" data-s="${esc(s.id)}" data-i="${dayIdx}">มาทำวันนี้</button>`:
      `<span class="lb">เข้า</span>${tsel(c.s,`data-f="s" data-s="${esc(s.id)}" data-i="${dayIdx}"`,s.name+" เข้า")} <span class="lb">ถึง</span> ${tsel(c.e,`data-f="e" data-s="${esc(s.id)}" data-i="${dayIdx}"`,s.name+" ออก")}
       <label class="note" style="margin:0">พัก <input type="number" min="0" step="15" value="${esc(c.b||"")}" data-f="b" data-s="${esc(s.id)}" data-i="${dayIdx}" aria-label="พัก (นาที)"> นาที</label>
       <span class="num" data-h="${esc(s.id)}_${dayIdx}">${hrs(s,dayIdx)?fmtH(hrs(s,dayIdx))+" ชม.":"—"}</span>
       <button class="mini" data-act="off" data-s="${esc(s.id)}" data-i="${dayIdx}">หยุด</button>`}</div></div></div>`}).join("");
  $("hrLbl").innerHTML=[6,9,12,15,18,21,24].map(h=>`<span>${pad(h%24)}.00</span>`).join("");
  const mx=Math.max(1,...cov);
  $("cov").innerHTML=cov.map((n,i)=>`<div title="${pad(H0+i)}.00 น. – ${n} คน" style="background:${n?`color-mix(in srgb,var(--acc) ${20+60*n/mx}%,transparent)`:"var(--off)"}">${n||""}</div>`).join("");
}

/* ---------- my time (self entry) ---------- */
const meSid=()=>$("mWho").value;
const mDateObj=()=>{const v=$("mDate").value;if(!/^\d{4}-\d\d-\d\d$/.test(v))return null;const[y,m,d]=v.split("-").map(Number);return new Date(y,m-1,d)};
function meOpts(){
  const cur=$("mWho").value||LS.get("me")||"";
  const L=[...staff].sort((a,b)=>a.name.localeCompare(b.name,"th"));
  $("mWho").innerHTML='<option value="">— เลือกชื่อ —</option>'+L.map(s=>`<option value="${esc(s.id)}">${esc(s.name)} · ${esc(s.branch)}</option>`).join("");
  if(L.some(s=>s.id===cur))$("mWho").value=cur;
}
async function loadMine(){
  const sid=meSid(),d=mDateObj();meEnt={};if(!sid||!d){fillMe();return}
  const k=iso(monday(d));meWk=k;
  if(k===wkKey()&&entries[sid]){meEnt=entries[sid]}
  else if(live){try{const g=await db.doc("entries/"+k+"_"+sid).get();if(meWk!==k)return;meEnt=g.exists?g.data():{}}catch(e){meEnt={}}}
  else meEnt=LS.get("e_"+k+"_"+sid)||{};
  fillMe();
}
function meCell(){const d=mDateObj();return d?(meEnt?.d?.[(d.getDay()+6)%7]||{}):{}}
function meHrs(){const a=mins(tget("mS")),b=mins(tget("mE"));if(a==null||b==null)return 0;let x=b-a;if(x<=0)x+=1440;return Math.max(0,x-(Number($("mB").value)||0))/60}
function fillMe(){
  const s=staff.find(x=>x.id===meSid()),c=meCell();
  $("mBr").value=c.br||s?.branch||BRANCHES[0];
  tset("mS",c.m==="off"?"":(c.s||""));tset("mE",c.m==="off"?"":(c.e||""));{const d=mDateObj();$("mDateTh").textContent=d?thDate(d):""}$("mB").value=c.b||"";
  $("mMsg").textContent=c.m==="off"?"วันนี้ลงเป็นวันหยุดไว้":(!s?"เลือกชื่อของคุณก่อน (ถ้ายังไม่มีชื่อ ให้หัวหน้าเพิ่มในแท็บรายชื่อพนักงาน)":"");
  updMeHrs();renderMeList();
}
function updMeHrs(){const h=meHrs();$("mHrs").textContent=h?fmtH(h)+" ชม.":"— ชม."}
function renderMeList(){
  const s=staff.find(x=>x.id===meSid()),d=mDateObj();
  if(!s||!d){$("mList").innerHTML='<tr><td colspan="4" class="empty">เลือกชื่อเพื่อดูเวลาของคุณ</td></tr>';$("mTot").textContent="";return}
  const m=monday(d);let T=0;
  $("mList").innerHTML=DN.map((n,i)=>{const c=meEnt?.d?.[i]||{},weekly=(s.off||[]).includes(i),off=c.m==="off"||(weekly&&c.m!=="work");
    let h=0;if(!off){const a=mins(c.s),b=mins(c.e);if(a!=null&&b!=null){let x=b-a;if(x<=0)x+=1440;h=Math.max(0,x-(Number(c.b)||0))/60}}T+=h;
    return `<tr${iso(addD(m,i))===$("mDate").value?' class="today"':""}><td>${n} <span class="num">${fmtD(addD(m,i))}</span></td><td>${off?"":esc(c.br||s.branch)}</td><td class="num">${off?"หยุด":(c.s||c.e?esc(fmtT(c.s)||"?")+" – "+esc(fmtT(c.e)||"?"):"—")}</td><td class="tot num">${h?fmtH(h):""}</td></tr>`}).join("");
  $("mTot").textContent="รวม "+fmtH(T)+" ชั่วโมง"+(s.rate?" · ประมาณ ฿"+money(T*s.rate):"");
}
async function saveMine(patch){
  const sid=meSid(),d=mDateObj();if(!sid||!d){$("mMsg").textContent="เลือกชื่อและวันที่ก่อน";return}
  const k=iso(monday(d)),i=(d.getDay()+6)%7;
  const body=meEnt&&meEnt.d?structuredClone(meEnt):{week:k,sid,d:{}};body.week=k;body.sid=sid;
  body.d[i]={...(body.d[i]||{}),...patch};meEnt=body;
  if(k===wkKey())entries[sid]=body;
  if(live){try{await db.doc("entries/"+k+"_"+sid).set(body)}catch(e){fail(e);return}}else LS.set("e_"+k+"_"+sid,body);
  LS.set("me",sid);
  $("mMsg").textContent="บันทึกแล้ว ✓ "+DN[i]+" "+fmtD(d);toast("บันทึกเวลาแล้ว");renderMeList();
}
function renderMe(){const had=$("mWho").value;meOpts();
  if(!$("mDate").value){$("mDate").value=iso(new Date());loadMine();return}
  if($("mWho").value!==had){loadMine();return}
  const d=mDateObj();if(d&&iso(monday(d))===wkKey()&&entries[meSid()])meEnt=entries[meSid()];renderMeList()}
$("mBr").innerHTML=BRANCHES.map(b=>`<option>${esc(b)}</option>`).join("");
$("mWho").onchange=()=>{LS.set("me",meSid());loadMine()};
$("mDate").onchange=()=>{const d=mDateObj();$("mDateTh").textContent=d?thDate(d):"";loadMine()};
$("mB").addEventListener("input",updMeHrs);
document.querySelectorAll("[data-now]").forEach(b=>b.onclick=()=>{const n=new Date();tset(b.dataset.now,pad(n.getHours())+":"+pad(n.getMinutes()));updMeHrs()});
$("mForm").addEventListener("submit",e=>{e.preventDefault();
  if(!tget("mS")){$("mMsg").textContent="เลือกเวลาเข้าก่อน";return}
  saveMine({s:tget("mS"),e:tget("mE"),b:Number($("mB").value)||0,br:$("mBr").value,m:"work"})});
$("mOff").onclick=()=>saveMine({m:"off",s:"",e:"",b:0}).then(fillMe);
$("mClr").onclick=()=>saveMine({m:null,s:"",e:"",b:0,br:""}).then(fillMe);

/* ---------- staff ---------- */
function renderStaff(){
  $("fOff").innerHTML=DN.map((n,i)=>`<label><input type="checkbox" value="${i}">${n}</label>`).join("");
  $("fBranch").innerHTML=BRANCHES.map(b=>`<option>${esc(b)}</option>`).join("");
  renderStaffList();
}
function renderStaffList(){
  const L=vis();
  $("sBody").innerHTML=L.length?L.map(s=>`<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.branch)}</td><td>${esc(s.type)}</td><td>${(s.off||[]).map(i=>DS[i]).join(" ")||"—"}</td><td class="num">${esc(fmtT(s.s))}–${esc(fmtT(s.e))}</td><td class="tot num">${s.rate?esc(s.rate):"—"}</td>
    <td style="white-space:nowrap"><button class="mini" data-edit="${esc(s.id)}">แก้ไข</button> <button class="mini" data-del="${esc(s.id)}">${delArm===s.id?"ยืนยันลบ":"ลบ"}</button></td></tr>`).join(""):'<tr><td colspan="7" class="empty">ยังไม่มีพนักงาน</td></tr>';
}
function fillForm(s){
  editId=s?s.id:null;$("fTitle").textContent=s?"แก้ไข: "+s.name:"เพิ่มพนักงานพาร์ททาม";
  $("fName").value=s?.name||"";$("fBranch").value=s?.branch||(branch!=="ALL"?branch:BRANCHES[0]);$("fType").value=s?.type||"Part time";
  $("fRate").value=s?.rate||"";tset("fS",s?.s||"09:00");tset("fE",s?.e||"17:00");
  document.querySelectorAll("#fOff input").forEach(c=>c.checked=(s?.off||[]).includes(+c.value));
  $("fCancel").hidden=!s;$("fSave").textContent=s?"บันทึกการแก้ไข":"เพิ่มพนักงาน";
}
async function saveStaff(ev){
  ev.preventDefault();const name=$("fName").value.trim();if(!name)return;
  const s={name,branch:$("fBranch").value,type:$("fType").value,rate:Number($("fRate").value)||0,
    off:[...document.querySelectorAll("#fOff input:checked")].map(c=>+c.value),s:tget("fS"),e:tget("fE")};
  const id=editId||("s"+Date.now().toString(36)+Math.random().toString(36).slice(2,6));
  if(live){try{await db.doc("staff/"+id).set(s)}catch(e){fail(e);return}}
  else{const i=staff.findIndex(x=>x.id===id);i>=0?staff[i]={id,...s}:staff.push({id,...s});LS.set("staff",staff);renderAll()}
  toast(editId?"แก้ไขแล้ว":"เพิ่ม "+name+" แล้ว");fillForm(null);
}
async function delStaff(id){
  if(delArm!==id){delArm=id;renderStaffList();return}
  delArm=null;
  if(live){try{await db.doc("staff/"+id).delete()}catch(e){fail(e)}}
  else{staff=staff.filter(x=>x.id!==id);LS.set("staff",staff);renderAll()}
}

/* ---------- copy ---------- */
async function copySum(){
  const rows=[["ชื่อ","สาขา",...DN.map((n,i)=>n+" "+iso(addD(wk,i))),"รวมชม.","ค่าแรง"]];
  vis().forEach(s=>rows.push([s.name,s.branch,...[0,1,2,3,4,5,6].map(i=>{const c=cell(s.id,i);return isOff(s,i)?"หยุด":(c.s&&c.e?fmtT(c.s)+" - "+fmtT(c.e):"")}),fmtH(wkHrs(s)),s.rate?Math.round(wkHrs(s)*s.rate):""]));
  try{await navigator.clipboard.writeText(rows.map(r=>r.join("\t")).join("\n"));toast("คัดลอกแล้ว — วางใน Google Sheets ได้เลย")}catch(e){toast("คัดลอกไม่ได้ในหน้านี้")}
}

/* ---------- render / events ---------- */
function editing(){const a=document.activeElement;return a&&(a.matches("input[data-f]")||!!a.closest?.(".ts[data-f]"))}
let pend=false;
function goDate(d){const m=monday(d),ch=iso(m)!==wkKey();wk=m;dayIdx=(d.getDay()+6)%7;ch?loadWeek():renderAll()}
function renderAll(){$("wkNav").hidden=tab==="day"||tab==="me";
  if(editing()){pend=true;return}pend=false;
  if(tab==="me"){renderMe()}else if(tab==="week")renderWeek();else if(tab==="day"){renderHead();renderDay()}else{renderHead();renderStaffList()}
}
function brOpts(){$("brFilter").innerHTML='<option value="ALL">ทุกสาขา</option>'+BRANCHES.map(b=>`<option>${esc(b)}</option>`).join("");$("brFilter").value=branch}

document.addEventListener("focusout",()=>setTimeout(()=>{if(pend&&!editing())renderAll()},50));
document.addEventListener("input",e=>{
  const t=e.target;if(!t.matches("input[data-f]"))return;
  setCell(t.dataset.s,+t.dataset.i,{[t.dataset.f]:t.value});liveTotals(t.dataset.s,+t.dataset.i);
});
document.addEventListener("change",e=>{const t=e.target;
  if(t.matches("select[data-tp]")){const w=t.closest(".ts");
    if(t.dataset.tp==="h"&&t.value&&!w.querySelector('[data-tp="m"]').value)w.querySelector('[data-tp="m"]').value="00";
    const v=tval(w);
    if(w.dataset.f){setCell(w.dataset.s,+w.dataset.i,{[w.dataset.f]:v});liveTotals(w.dataset.s,+w.dataset.i);if(tab==="day")pend=true}
    else if(w.id==="mS"||w.id==="mE")updMeHrs();
    return}
  if(t.matches("input[data-f]")&&tab==="day"){pend=true}});
document.addEventListener("click",e=>{
  const b=e.target.closest("button");if(!b)return;
  if(b.dataset.act){const sid=b.dataset.s,i=+b.dataset.i,a=b.dataset.act,s=staff.find(x=>x.id===sid);
    if(a==="off")setCell(sid,i,{m:"off"});
    else if(a==="work")setCell(sid,i,{m:"work",s:cell(sid,i).s||s?.s||"",e:cell(sid,i).e||s?.e||""});
    else if(a==="clear")setCell(sid,i,{m:null});
    else if(a==="fill")setCell(sid,i,{s:s?.s||"09:00",e:s?.e||"17:00"});
    renderAll();return}
  if(b.dataset.day){dayIdx=+b.dataset.day;renderAll();return}
  if(b.dataset.tab){tab=b.dataset.tab;document.querySelectorAll("[data-tab]").forEach(x=>x.setAttribute("aria-selected",x===b));
    ["me","week","day","staff"].forEach(n=>$("tab-"+n).hidden=n!==tab);try{location.hash=tab}catch(_){};renderAll();return}
  if(b.dataset.edit){fillForm(staff.find(x=>x.id===b.dataset.edit));$("fName").focus();return}
  if(b.dataset.del){delStaff(b.dataset.del);return}
});
$("dPrev").onclick=()=>goDate(addD(addD(wk,dayIdx),-1));
$("dNext").onclick=()=>goDate(addD(addD(wk,dayIdx),1));
$("dToday").onclick=()=>goDate(new Date());
$("dPick").onchange=e=>{const v=e.target.value;if(/^\d{4}-\d\d-\d\d$/.test(v)){const[y,m,d]=v.split("-").map(Number);goDate(new Date(y,m-1,d))}};
$("prev").onclick=()=>{wk=addD(wk,-7);loadWeek()};
$("next").onclick=()=>{wk=addD(wk,7);loadWeek()};
$("thisWk").onclick=()=>{wk=monday(new Date());dayIdx=(new Date().getDay()+6)%7;loadWeek()};
$("brFilter").onchange=e=>{branch=e.target.value;LS.set("branch",branch);renderAll()};
$("sForm").addEventListener("submit",saveStaff);
$("fCancel").onclick=()=>fillForm(null);
$("copyBtn").onclick=copySum;

function loadWeek(){
  entries={};
  if(unsubE){unsubE();unsubE=null}
  if(!live){vis();staff.forEach(s=>{const v=LS.get("e_"+wkKey()+"_"+s.id);if(v)entries[s.id]=v});renderAll();return}
  const myWk=wkKey();
  unsubE=db.collection("entries").where("week","==",myWk).onSnapshot(snap=>{
    if(myWk!==wkKey())return;
    const n={};snap.docs.forEach(d=>{const v=d.data();if(v&&typeof v.sid==="string")n[v.sid]=v});
    // keep this viewer's unsaved edits
    Object.keys(timers).forEach(k=>{const sid=k.slice(myWk.length+1);if(k.startsWith(myWk)&&entries[sid]&&timers[k])n[sid]=entries[sid]});
    entries=n;renderAll();
  },e=>status("โหลดตารางเวลาไม่ได้ ("+e.code+")"));
  renderAll();
}

/* ---------- boot ---------- */
branch=LS.get("branch")||"ALL";
const h=(location.hash||"").slice(1);if(["me","week","day","staff"].includes(h)){const b=document.querySelector(`[data-tab="${h}"]`);b&&b.click()}
brOpts();renderStaff();fillForm(null);
staff=(LS.get("staff")||[]);loadWeek();

(async()=>{
  const cfg=window.FIREBASE_CONFIG;
  if(!cfg||!cfg.apiKey||/^ใส่|^YOUR/.test(cfg.apiKey)){status("ยังไม่ได้ตั้งค่า Firebase — ตอนนี้ข้อมูลเก็บไว้ในเครื่องนี้เท่านั้น (ดูวิธีตั้งค่าใน README)");return}
  if(typeof firebase==="undefined"){status("โหลด Firebase ไม่ได้ — ตรวจอินเทอร์เน็ตแล้วรีเฟรชหน้า");return}
  try{if(!firebase.apps.length)firebase.initializeApp(cfg);db=firebase.firestore()}catch(e){db=null}
  if(!db){status("เชื่อมต่อ Firebase ไม่ได้ — ตรวจค่าใน firebase-config.js");return}
  live=true;
  const tm=setTimeout(()=>status("กำลังเชื่อมต่อข้อมูล… ถ้านานเกินไปข้อมูลอาจยังไม่อัปเดต"),10000);
  db.collection("staff").onSnapshot(snap=>{
    if(!snap.metadata.fromCache){clearTimeout(tm);status("")}
    staff=snap.docs.map(d=>{const v=d.data()||{};return{id:d.id,name:String(v.name||""),branch:String(v.branch||""),type:String(v.type||""),rate:Number(v.rate)||0,off:Array.isArray(v.off)?v.off.map(Number).filter(n=>n>=0&&n<7):[],s:String(v.s||""),e:String(v.e||"")}});
    renderAll();
  },e=>{clearTimeout(tm);status("โหลดรายชื่อพนักงานไม่ได้ ("+e.code+")")});
  loadWeek();
})();
}
