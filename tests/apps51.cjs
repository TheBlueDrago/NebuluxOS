// What came with 4.9.3, end to end in a browser: the new Paint (brushes, shapes, selecting, layers, text, saving) and the new
// Clock (cities, stopwatch, timers, focus plans, alarms, countdowns) and Snipping Tool. node tests/apps51.cjs [W H] (port 9333, muted)
const puppeteer = require("C:/nebulux-orbit/node_modules/puppeteer-core"), wait = (ms) => new Promise((r) => setTimeout(r, ms)), OS = "http://127.0.0.1:7777/";
const w = +process.argv[2] || 1366, h = +process.argv[3] || 768, theme = "dark"; let failed = 0;
const ok = (c, m, x) => { if (!c) { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  ", m); };
async function part(b, name, fn) {
  console.log("-- " + name); const c = await b.createBrowserContext(), p = await c.newPage(), errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.setViewport({ width: w, height: h }); await p.goto(OS + "?fast", { waitUntil: "load" }); await wait(700);
  const H = await p.evaluate(() => ({ "x-nx": window.NX_NATIVE.token, "Content-Type": "application/json" })); await p.evaluate((q) => fetch("/api/fake/reset", { method: "POST", headers: q }), H); await require("./setup.cjs")(p, "Ada", "nebula1"); await wait(700);
  try { await fn(p); } catch (e) { ok(false, name + " stopped: " + e.message); } ok(!errs.length, name + ": no errors", errs.slice(0, 3)); await c.close();
}
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 120000 });
  await part(b, "Paint", async (p) => {
await p.evaluate((t)=>{NX.setPref("theme",t);document.documentElement.dataset.theme=t;NX.closeAll();NX.setData("pt-brush","brush");NX.open("paint")},theme);await wait(900);
const T=(f,...a)=>p.evaluate((f,a)=>{const t=NX.wins.get("paint").paintTest;const r=t[f](...a);return r&&r.then?r.then(()=>1):r},f,a);
const box=async()=>p.evaluate(()=>{const r=document.querySelector(".pt-page").getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}});
const drag=async(a,b,c,d,st=8)=>{const r=await box(),z=await T("zoom");await p.mouse.move(r.x+a*z,r.y+b*z);await p.mouse.down();await p.mouse.move(r.x+c*z,r.y+d*z,{steps:st});await p.mouse.up();await wait(60)};

const small=w<600; const sz=await T("size");
const K=small?["brush","high"]:["brush","marker","high","pen","crayon","spray","water"];
await T("setSize",14);let y=24;for(const k of K){await T("brush",k);await T("setCol",["#7c5cff","#ef4444","#facc15","#3b82f6","#22c55e","#ec4899","#14b8a6"][K.indexOf(k)]);await drag(30,y,200,y+12,14);const n=await p.evaluate((y)=>{const d=document.querySelector(".p-wrap canvas").getContext("2d").getImageData(30,y-10,170,34).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]<250||d[i+1]<250||d[i+2]<250)n++;return n},y);ok(n>150,"brush "+k+" draws "+n);y+=36}
await T("setSize",4);await T("setCol","#111827");await T("opt",true,true);
if(!small){const SH=["line","arrow","rect","round","ellipse","tri","dia","penta","hexa","ar","star5","star6","heart","talk","bolt"];for(let i=0;i<SH.length;i++){await p.click(`.win[data-app=paint] [data-t=${SH[i]}]`);const x=240+(i%5)*90,yy=20+Math.floor(i/5)*80;await drag(x,yy,x+70,yy+60,4)}ok((await T("pixel",240,50))!==null,"shapes drawn");}
await T("opt",true,false);
// fill
await T("setCol","#22c55e");
// select + move
await T("setTool","select");await drag(20,10,120,60);const s=await T("sel");ok(s&&Math.abs(s[2]-100)<3,"a part is selected "+s);
await drag(60,40,100,90);const s2=await T("sel");ok(s2&&Math.abs(s2[0]-60)<3&&Math.abs(s2[1]-60)<3,"and moves "+s2);ok((await T("pixel",40,26)).join()==="255,255,255","where it was is empty");
await T("copy");await T("paste");ok((await T("sel"))[0]===0,"copy and paste");await p.keyboard.press("ArrowRight");ok((await T("sel"))[0]===1,"an arrow key moves it one dot");await p.keyboard.press("Escape");ok(!(await T("sel")),"Esc puts it down");
const px=await T("size");await T("turn",90);ok((await T("size")).join()===[px[1],px[0]].join(),"turns");await T("undo");ok((await T("size")).join()===px.join(),"and Undo turns it back");
await T("setTool","select");await drag(10,10,160,110);await T("crop");await wait(80);ok((await T("size")).map(Math.round).join()==="150,100","crop "+await T("size"));await T("undo");
// layers
await p.evaluate(()=>document.querySelector(".win[data-app=paint] [data-t=layers]").click());await p.evaluate(()=>document.querySelector(".win[data-app=paint] [data-l=add]").click());ok((await T("layers")).length===2,"layer added");await T("brush","brush");await T("setSize",20);await drag(20,150,180,170);ok(await T("alpha",100,160)>200,"draws on the new layer");await T("setTool","eraser");await drag(60,140,60,190);ok(await T("alpha",60,160)===0,"eraser makes it see-through "+await T("alpha",60,160));
await p.evaluate(()=>document.querySelector(".win[data-app=paint] [data-l=merge]").click());ok((await T("layers")).length===1,"joined");
await p.evaluate(()=>document.querySelector(".win[data-app=paint] [data-t=layers]").click());
// text
await T("setTool","text");{const r=await box();await p.mouse.click(r.x+40,r.y+120);await wait(200);await p.keyboard.type("Hello there");await p.keyboard.press("Enter");await wait(100)}
ok(!(await p.evaluate(()=>document.querySelector(".pt-ta"))),"text is on the picture");
await T("zoom",2);await wait(60);
await p.evaluate(()=>document.querySelector(".win[data-app=paint] [data-t=image]").click());await wait(250);await p.keyboard.press("Escape");await wait(100);
await p.evaluate(()=>{document.querySelector(".win[data-app=paint] [data-t=image]").click()});await wait(200);await p.evaluate(()=>{[...document.querySelectorAll("button,[role=menuitem]")].find(b=>/^\s*Resize\.\.\./.test(b.textContent)).click()});await wait(250);ok(!!(await p.evaluate(()=>document.querySelector(".pt-dlg"))),"resize box opens");await p.evaluate(()=>{const f=document.querySelector(".pt-dlg");f.querySelector("[data-n='50']").click();f.requestSubmit()});await wait(150);ok(Math.abs((await T("size"))[0]-px[0]/2)<2,"resized "+await T("size"));
// save, close question
await p.evaluate(()=>NX.close("paint"));await wait(400);ok(await p.evaluate(()=>!!document.querySelector(".nx-ask-card")),"asks before closing");await p.evaluate(()=>document.querySelector(".nx-ask-card").requestSubmit());await wait(500);await p.evaluate(()=>{const f=document.querySelector(".nx-ask-card");if(f)f.requestSubmit()});await wait(1300);ok(!(await p.evaluate(()=>!!NX.wins.get("paint"))),"saves and closes");
const last=await p.evaluate(async()=>{const d=await NX.folder("Pictures");const e=(await NX.fs.list(d)).entries.filter(e=>/^Painting/.test(e.name)).sort((a,b)=>(b.mtime||0)-(a.mtime||0))[0];return e&&e.path});ok(last,"file "+last);
await p.evaluate((q)=>NX.open("paint",{path:q}),last);await wait(900);ok(Math.abs((await T("size"))[0]-px[0]/2)<2&&!(await T("dirty")),"opens again "+await T("size"));await p.evaluate(async(q)=>{NX.close("paint",true);await NX.fs.remove([q],true)},last);
  });
  await part(b, "Clock", async (p) => {
const E=(f,...a)=>p.evaluate(f,...a), go=async(v)=>{await E((v)=>document.querySelector(`.win[data-app=clock] [data-v=${v}]`).click(),v);await wait(150)}, tap=(s)=>E((s)=>document.querySelector(".win[data-app=clock] "+s).click(),s);
await E((t)=>{NX.setPref("theme",t);document.documentElement.dataset.theme=t;NX.closeAll();NX.setData("world-clocks",["Asia/Tokyo","Europe/London","America/New_York","Australia/Sydney","Asia/Kolkata"]);NX.setData("timers",null);NX.setData("alarms",[]);NX.setData("countdowns",[]);const D=86400000,n=Date.now();NX.setData("focus-log",[{at:n-D,min:75},{at:n-2*D,min:60},{at:n-3*D,min:25},{at:n-5*D,min:90}]);NX.open("clock")},theme);await wait(900);
ok(await E(()=>document.querySelectorAll(".ck-city").length===5),"five cities");
const t0=await E(()=>document.querySelector(".ck-city strong").textContent);await E(()=>{const i=document.querySelector(".ck-cmp input");i.value=12;i.dispatchEvent(new Event("input",{bubbles:true}))});ok(t0!==await E(()=>document.querySelector(".ck-city strong").textContent)&&/In 3 h/.test(await E(()=>document.querySelector(".ck-cmp b").textContent)),"the slider shows three hours later");await tap("[data-a=now]");ok(t0===await E(()=>document.querySelector(".ck-city strong").textContent),"and goes back to now");
await go("sw");await tap("[data-a=sws]");for(const d of [400,250,500]){await wait(d);await tap("[data-a=swl]")}ok(await E(()=>document.querySelectorAll(".clk-laps li").length===3&&!!document.querySelector(".best")&&!!document.querySelector(".worst")),"laps with best and worst");
await E(()=>NX.close("clock"));await wait(700);await E(()=>NX.open("clock"));await wait(500);await go("sw");ok(await E(()=>parseFloat(document.querySelector(".clk-big").textContent.slice(3))>2.2),"keeps going while Clock is closed "+await E(()=>document.querySelector(".clk-big").textContent));await tap("[data-a=swr]");
await go("tm");await tap("[data-a=tq5]");await tap("[data-a=tq15]");await wait(1200);const l0=await E(()=>NX.timers.left(NX.timers.list()[1]));await tap(".tmr:nth-child(2) [data-a=tplus]");ok(await E((l)=>NX.timers.left(NX.timers.list()[1])>l+50000,l0),"one more minute");await wait(100);ok(await E(()=>/ends /.test(document.querySelector(".tmr.on").textContent)),"says when it ends");
await go("fo");await E(()=>{const f=document.querySelector(".ck-plan");f.len.value=25;f.n.value=2;f.brk.value=5;f.requestSubmit()});await wait(200);ok(await E(()=>/Session 1 of 2/.test(document.querySelector(".ck-fs").textContent)&&NX.focusSession.on()),"a plan starts");
await E(()=>NX.focusSession.finish(true));await wait(200);ok(await E(()=>/Break/.test(document.querySelector(".ck-fs").textContent)&&!NX.focusSession.on()),"then a break");await tap("[data-a=foskip]");await wait(150);ok(await E(()=>/Session 2 of 2/.test(document.querySelector(".ck-fs").textContent)),"then the next session");await E(()=>NX.focusSession.finish(true));await wait(200);ok(await E(()=>!NX.focusPlan.state().left&&!NX.focusPlan.state().end&&/2 sessions today/.test(document.querySelector(".ck-main").innerText)),"and the plan ends");
await go("al");await E(()=>{const f=document.querySelector(".al-new");f.t.value="06:30";f.n.value="School";[1,2,3,4,5].forEach(i=>f.querySelectorAll(".al-days input")[i].checked=true);f.requestSubmit()});await wait(150);await E(()=>{const f=document.querySelector(".al-new");f.t.value="21:15";f.n.value="Bed";f.requestSubmit()});await wait(300);ok(await E(()=>/Weekdays, rings in/.test(document.querySelector(".al-list").innerText)),"alarm says when it rings "+await E(()=>document.querySelector(".al-list").innerText.replace(/\n/g," ")));
await tap(".al-row [data-a=aledit]");await wait(100);await E(()=>{const f=document.querySelector(".al-new");f.t.value="07:10";f.requestSubmit()});await wait(150);ok(await E(()=>NX.alarms.list().length===2&&NX.alarms.list()[0].time==="07:10"&&NX.alarms.list()[0].days.length===5),"an alarm can be changed");
await go("cd");for(const [n,d] of [["My birthday",23],["Trip to the beach",60],["Math test",1]])await E((n,d)=>{const f=document.querySelector(".cd-new"),x=new Date();x.setDate(x.getDate()+d);f.n.value=n;f.d.value=x.toLocaleDateString("en-CA");f.requestSubmit()},n,d);await wait(200);ok(await E(()=>document.querySelectorAll(".cd-row").length===3),"countdowns");
ok(await E(()=>{const m=document.querySelector(".ck-main");return m.scrollWidth<=m.clientWidth+1}),"nothing sticks out");
await E(()=>{NX.closeAll();NX.setData("world-clocks",[]);NX.setData("timers",null);NX.setData("alarms",[]);NX.setData("countdowns",[]);NX.setData("focus-log",[])});
  });
  await part(b, "Snipping Tool", async (p) => {
const E=(f,...a)=>p.evaluate(f,...a), tap=(s)=>E((s)=>document.querySelector(".win[data-app=snip] "+s).click(),s), I=(...a)=>E((a)=>{const i=NX.wins.get("snip").snipInk;const r=i[a[0]](...a.slice(1));return Array.isArray(r)||typeof r==="number"?r:1},a);
await E(async(t)=>{NX.setPref("theme",t);document.documentElement.dataset.theme=t;NX.closeAll();NX.setData("snip-mode","full");
 const c=document.createElement("canvas");c.width=1366;c.height=768;const g=c.getContext("2d");const q=g.createLinearGradient(0,0,1366,768);q.addColorStop(0,"#1e3a8a");q.addColorStop(1,"#a855f7");g.fillStyle=q;g.fillRect(0,0,1366,768);g.fillStyle="#fff";g.fillRect(180,120,700,460);g.fillStyle="#111";g.font="28px Noto Sans";["Dear Sam,","","The password for the door is 4471.","Please bring the blue folder on Monday.","","See you soon"].forEach((l,i)=>g.fillText(l,220,190+i*48));
 const b=await new Promise(r=>c.toBlob(r,"image/png"));const P=await NX.folder("Pictures");for(let i=0;i<5;i++)await NX.fs.upload(P,"Screenshot 2026-12-1"+(i+1)+" 10"+(10+i)+"00.png",b);NX.open("snip")},"dark");await wait(1500);
ok(await E(()=>document.querySelectorAll(".snx-shot").length>=5&&[...document.querySelectorAll(".snx-shot img")].slice(0,4).every(i=>i.naturalWidth)),"latest screenshots");
await E(()=>{[...document.querySelectorAll(".snx-shot")].find(b=>/2026-12-15/.test(b.title)).click()});await wait(700);ok(await E(()=>document.querySelector(".snx-pic img").naturalWidth===1366),"opens in the editor");
const box=()=>E(()=>{const r=document.querySelector(".snx-pic canvas").getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}});const drag=async(a,b,c,d)=>{const r=await box(),k=r.w/1366;await p.mouse.move(r.x+a*k,r.y+b*k);await p.mouse.down();await p.mouse.move(r.x+c*k,r.y+d*k,{steps:6});await p.mouse.up();await wait(40)};
for(const [t,...q] of [["pen",220,490,420,480],["high",220,322,620,322],["arrow",1100,200,900,260],["box",205,395,420,450],["ring",930,480,1200,620],["hide",560,250,680,300]]){await tap(`[data-tool=${t}]`);await drag(...q)}
await tap("[data-tool=num]");{const r=await box(),k=r.w/1366;await p.mouse.click(r.x+1150*k,r.y+180*k);await p.mouse.click(r.x+1230*k,r.y+500*k)}await tap("[data-tool=text]");{const r=await box(),k=r.w/1366;await p.mouse.click(r.x+940*k,r.y+300*k);await wait(150);await p.keyboard.type("Look here");await p.keyboard.press("Enter");await wait(100)}
const m=await I("marks");ok(m.join()==="pen,high,arrow,box,ring,hide,num,num,text","nine marks "+m);
await p.keyboard.down("Control");await p.keyboard.press("z");await p.keyboard.up("Control");ok((await I("strokes"))===8,"Undo");await tap("[data-d=redo]");ok((await I("strokes"))===9,"Redo");
await tap("[data-d=save]");await wait(1500);ok(await E(()=>/\(drawing\)\.png$/.test(NX.wins.get("snip").snipLast.name)&&NX.wins.get("snip").snipInk.strokes()===0),"saves a copy");
await tap("[data-o=crop]");await drag(180,120,880,580);await tap("[data-c=save]");await wait(1500);const n=await E(()=>[document.querySelector(".snx-pic img").naturalWidth,document.querySelector(".snx-pic img").naturalHeight]);ok(Math.abs(n[0]-700)<8&&Math.abs(n[1]-460)<8,"crops "+n);
// a click takes the window under it
await E(()=>{NX.open("calculator");NX.open("snip")});await wait(500);await tap("[data-mode=part]");await tap("[data-s]");await p.waitForFunction(()=>document.querySelector("#nx-snip img")&&document.querySelector("#nx-snip img").naturalWidth,{timeout:6000});await wait(300);const r=await E(()=>{const r=document.querySelector(".win[data-app=calculator]").getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2,r.width,r.height]});await p.mouse.move(r[0],r[1]);await p.mouse.move(r[0]+2,r[1]+1);await wait(120);const b=await E(()=>{const r=document.querySelector(".sa-box").getBoundingClientRect();return[r.width,r.height]});ok(Math.abs(b[0]-r[2])<6,"the window lights up "+b+" "+r);await p.mouse.down();await p.mouse.up();await wait(1800);ok(await E(()=>/\(part\)/.test((document.querySelector(".snx-ed")&&document.querySelector(".win[data-app=snip]")?NX.wins.get("snip").el.querySelector(".snx-pic img").src:"")+"")||!!document.querySelector(".snx-pic img")),"and opens here");
await I("add","arrow",10,10,60,60);await E(()=>NX.close("snip"));await wait(400);ok(await E(()=>!!document.querySelector(".nx-ask-card")),"asks before losing marks");await E(()=>NX.close("snip",true));
await E(async()=>{NX.closeAll();NX.setData("snip-mode","full");const P=await NX.folder("Pictures");for(const D of [P,NX.fs.join(P,"Screenshots")]){const del=((await NX.fs.list(D).catch(()=>({entries:[]}))).entries||[]).filter(e=>/^Screenshot/.test(e.name)&&/png$/.test(e.name)).map(e=>e.path);if(del.length)await NX.fs.remove(del,true)}});
  });
  console.log(failed ? failed + " FAILED" : "all passed"); b.disconnect(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
