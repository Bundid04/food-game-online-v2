
const express=require("express");
const http=require("http");
const path=require("path");
const fs=require("fs");
const QRCode=require("qrcode");
const multer=require("multer");
const XLSX=require("xlsx");
const {Server}=require("socket.io");

const app=express();
const server=http.createServer(app);
const io=new Server(server,{cors:{origin:"*"},pingInterval:25000,pingTimeout:20000});

app.set("trust proxy",1);
app.use(express.json({limit:"1mb"}));
app.use(express.static(path.join(__dirname,"public"),{maxAge:"1h"}));

const upload=multer({
  dest:path.join(__dirname,"uploads"),
  limits:{fileSize:5*1024*1024}
});

const rooms=new Map();
const colors=["#ef5545","#3b8eea","#47ad61","#9b59d0","#f2a71b","#ef6fa8","#00a8a8","#ff7f50","#5567d9","#7b9d28"];

let questionBank=JSON.parse(fs.readFileSync(path.join(__dirname,"data","questions.json"),"utf8"));
const bonusCards=JSON.parse(fs.readFileSync(path.join(__dirname,"data","bonus_cards.json"),"utf8"));
const missions=JSON.parse(fs.readFileSync(path.join(__dirname,"data","health_missions.json"),"utf8"));

const tiles=[
 {type:"start",icon:"🚩",label:"START"},
 {type:"question",icon:"❓",label:"คำถาม"},
 {type:"bonus",icon:"🎁",label:"โบนัส"},
 {type:"mission",icon:"🏃",label:"ภารกิจ"},
 {type:"question",icon:"❓",label:"คำถาม"},
 {type:"knowledge",icon:"📖",label:"ความรู้"},
 {type:"penalty",icon:"💔",label:"-2",score:-2},
 {type:"bonus",icon:"⭐",label:"โบนัส"},
 {type:"question",icon:"❓",label:"คำถาม"},
 {type:"mission",icon:"🤸",label:"ภารกิจ"},
 {type:"bonus",icon:"🎁",label:"โบนัส"},
 {type:"knowledge",icon:"🧠",label:"ความรู้"},
 {type:"move",icon:"⏪",label:"หลัง 2",move:-2},
 {type:"question",icon:"❓",label:"คำถาม"},
 {type:"bonus",icon:"🌟",label:"โบนัส"},
 {type:"penalty",icon:"💔",label:"-3",score:-3},
 {type:"mission",icon:"💪",label:"ภารกิจ"},
 {type:"bonus",icon:"🎁",label:"โบนัส"},
 {type:"question",icon:"❓",label:"คำถาม"},
 {type:"knowledge",icon:"📘",label:"ความรู้"},
 {type:"move",icon:"⏩",label:"หน้า 3",move:3},
 {type:"question",icon:"❓",label:"คำถาม"},
 {type:"penalty",icon:"🍭",label:"-1",score:-1},
 {type:"bonus",icon:"🎁",label:"โบนัส"},
 {type:"mission",icon:"🏅",label:"ภารกิจ"},
 {type:"question",icon:"❓",label:"คำถาม"},
 {type:"knowledge",icon:"📖",label:"ความรู้"},
 {type:"move",icon:"⏪",label:"หลัง 1",move:-1},
 {type:"question",icon:"❓",label:"คำถาม"},
 {type:"mission",icon:"🏃",label:"ภารกิจ"},
 {type:"bonus",icon:"⭐",label:"โบนัส"},
 {type:"finish",icon:"👑",label:"FINISH",score:10}
];

const knowledge=[
 "ผักและผลไม้มีวิตามิน แร่ธาตุ และใยอาหาร",
 "โปรตีนช่วยซ่อมแซมส่วนที่สึกหรอและสร้างกล้ามเนื้อ",
 "คาร์โบไฮเดรตเป็นแหล่งพลังงานหลักของร่างกาย",
 "ไขมันดีควรกินในปริมาณพอเหมาะ",
 "ควรดื่มน้ำสะอาดและลดเครื่องดื่มหวานจัด",
 "การอ่านฉลากโภชนาการช่วยให้เลือกอาหารได้เหมาะสม"
];

function makeCode(){
  const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c;
  do{c="";for(let i=0;i<6;i++)c+=chars[Math.floor(Math.random()*chars.length)]}while(rooms.has(c));
  return c;
}
function getRoom(code){return rooms.get(String(code||"").trim().toUpperCase())}
function randomItem(arr){return arr[Math.floor(Math.random()*arr.length)]}
function randomQuestion(category){
  const source=category?questionBank.filter(q=>q.category===category):questionBank;
  return randomItem(source.length?source:questionBank);
}
function ranking(r){
  return [...r.players].sort((a,b)=>b.score-a.score || a.name.localeCompare(b.name,"th"));
}
function view(r){
  return {
    code:r.code,
    started:r.started,
    paused:r.paused,
    currentTeam:r.currentTeam,
    createdAt:r.createdAt,
    finishedAt:r.finishedAt,
    players:r.players.map(p=>({
      id:p.id,name:p.name,color:p.color,pos:p.pos,score:p.score,connected:p.connected,
      rolls:p.rolls,correct:p.correct,wrong:p.wrong,bonusCount:p.bonusCount,missionCount:p.missionCount
    })),
    pendingQuestion:r.pendingQuestion?{
      teamId:r.pendingQuestion.teamId,q:r.pendingQuestion.q,a:r.pendingQuestion.a,category:r.pendingQuestion.category
    }:null,
    pendingCard:r.pendingCard,
    lastEvent:r.lastEvent,
    lastRoll:r.lastRoll,
    winner:r.winner,
    questionCount:questionBank.length,
    eventCount:r.eventCount,
    tiles:tiles.map(t=>({type:t.type,icon:t.icon,label:t.label}))
  };
}
function emit(r){io.to(r.code).emit("room:update",view(r))}
function next(r){if(r.players.length)r.currentTeam=(r.currentTeam+1)%r.players.length}
function touch(r){r.eventCount++;r.updatedAt=Date.now()}

function resolve(r,p){
  const tile=tiles[p.pos];
  r.pendingCard=null;

  if(tile.type==="question"){
    const q=randomQuestion();
    r.pendingQuestion={teamId:p.id,q:q.question,a:q.options,c:q.answer,category:q.category};
    r.lastEvent=`❓ ${p.name} พบคำถามหมวด ${q.category}`;
    touch(r); return;
  }

  if(tile.type==="bonus"){
    const card=randomItem(bonusCards);
    r.pendingCard={type:"bonus",teamId:p.id,...card};
    p.bonusCount++;
    if(card.score)p.score=Math.max(0,p.score+card.score);
    if(card.move)p.pos=Math.max(0,Math.min(31,p.pos+card.move));
    r.lastEvent=`${card.icon} ${p.name}: ${card.title} — ${card.text}`;
    touch(r); return;
  }

  if(tile.type==="mission"){
    const m=randomItem(missions);
    r.pendingCard={type:"mission",teamId:p.id,...m};
    p.missionCount++;
    p.score+=m.score;
    r.lastEvent=`${m.icon} ${p.name}: ${m.text} (+${m.score})`;
    touch(r); return;
  }

  if(tile.score){
    p.score=Math.max(0,p.score+tile.score);
    r.lastEvent=`${tile.score>0?"⭐":"💔"} ${p.name} ${tile.score>0?"+":""}${tile.score} คะแนน`;
  }
  if(tile.type==="move"){
    p.pos=Math.max(0,Math.min(31,p.pos+tile.move));
    r.lastEvent=`${tile.move>0?"⏩":"⏪"} ${p.name} ${tile.move>0?"เดินหน้า":"ถอยหลัง"} ${Math.abs(tile.move)} ช่อง`;
  }
  if(tile.type==="knowledge"){
    p.score+=1;
    r.lastEvent=`📖 ${p.name}: ${randomItem(knowledge)} (+1)`;
  }
  if(tile.type==="finish"){
    r.winner=p.id;
    r.finishedAt=Date.now();
    r.lastEvent=`🏆 ${p.name} ชนะเกม! +10 คะแนน`;
  }
  touch(r);
}

function safeFileName(v){
  return String(v||"scores").replace(/[^a-zA-Z0-9ก-๙_-]+/g,"_");
}

app.get("/api/health",(req,res)=>res.json({
  ok:true,rooms:rooms.size,questions:questionBank.length,time:new Date().toISOString()
}));

app.get("/api/questions/stats",(req,res)=>{
  const byCategory={};questionBank.forEach(q=>byCategory[q.category]=(byCategory[q.category]||0)+1);
  res.json({ok:true,total:questionBank.length,byCategory});
});

app.get("/api/room/:code/dashboard",(req,res)=>{
  const r=getRoom(req.params.code);
  if(!r)return res.status(404).json({ok:false,message:"ไม่พบห้อง"});
  const ranked=ranking(r);
  res.json({
    ok:true,
    room:view(r),
    stats:{
      players:r.players.length,
      online:r.players.filter(p=>p.connected).length,
      totalScore:r.players.reduce((s,p)=>s+p.score,0),
      totalRolls:r.players.reduce((s,p)=>s+p.rolls,0),
      totalCorrect:r.players.reduce((s,p)=>s+p.correct,0),
      totalWrong:r.players.reduce((s,p)=>s+p.wrong,0),
      leader:ranked[0]?{id:ranked[0].id,name:ranked[0].name,score:ranked[0].score}:null
    }
  });
});

app.get("/api/room/:code/export.xlsx",(req,res)=>{
  const r=getRoom(req.params.code);
  if(!r)return res.status(404).send("Room not found");

  const ranked=ranking(r);
  const rows=ranked.map((p,i)=>({
    "อันดับ":i+1,
    "ชื่อทีม":p.name,
    "คะแนน":p.score,
    "ตำแหน่งช่อง":p.pos+1,
    "จำนวนครั้งทอย":p.rolls,
    "ตอบถูก":p.correct,
    "ตอบผิด":p.wrong,
    "การ์ดโบนัส":p.bonusCount,
    "ภารกิจสุขภาพ":p.missionCount,
    "สถานะ":p.connected?"ออนไลน์":"ออฟไลน์"
  }));

  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.json_to_sheet(rows);
  ws["!cols"]=[
    {wch:8},{wch:24},{wch:12},{wch:14},{wch:16},
    {wch:10},{wch:10},{wch:14},{wch:16},{wch:12}
  ];
  XLSX.utils.book_append_sheet(wb,ws,"คะแนน");

  const summary=[
    ["Room Code",r.code],
    ["เริ่มเกม",new Date(r.createdAt).toLocaleString("th-TH")],
    ["จบเกม",r.finishedAt?new Date(r.finishedAt).toLocaleString("th-TH"):"-"],
    ["จำนวนทีม",r.players.length],
    ["คลังคำถาม",questionBank.length],
    ["ผู้ชนะ",r.winner?(r.players.find(p=>p.id===r.winner)?.name||"-"):"-"]
  ];
  const sws=XLSX.utils.aoa_to_sheet(summary);
  sws["!cols"]=[{wch:20},{wch:35}];
  XLSX.utils.book_append_sheet(wb,sws,"สรุป");

  const buffer=XLSX.write(wb,{type:"buffer",bookType:"xlsx"});
  res.setHeader("Content-Type","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition",`attachment; filename="${safeFileName(r.code)}_scores.xlsx"`);
  res.send(buffer);
});

app.get("/api/qr/:code",async(req,res)=>{
  const r=getRoom(req.params.code);
  if(!r)return res.status(404).send("Room not found");
  const proto=req.headers["x-forwarded-proto"]||req.protocol;
  const url=`${proto}://${req.get("host")}/player.html?room=${r.code}`;
  res.type("png").send(await QRCode.toBuffer(url,{width:480,margin:1,errorCorrectionLevel:"M"}));
});

app.post("/api/questions/import",upload.single("file"),(req,res)=>{
  try{
    if(!req.file)return res.status(400).json({ok:false,message:"กรุณาเลือกไฟล์ Excel"});
    const wb=XLSX.readFile(req.file.path);
    const ws=wb.Sheets[wb.SheetNames[0]];
    const rows=XLSX.utils.sheet_to_json(ws,{defval:""});
    const imported=[];

    for(const row of rows){
      const category=String(row["หมวด"]||row["Category"]||"ทั่วไป").trim();
      const question=String(row["คำถาม"]||row["Question"]||"").trim();
      const options=[
        String(row["ตัวเลือก A"]||row["A"]||"").trim(),
        String(row["ตัวเลือก B"]||row["B"]||"").trim(),
        String(row["ตัวเลือก C"]||row["C"]||"").trim(),
        String(row["ตัวเลือก D"]||row["D"]||"").trim()
      ];
      const answerRaw=String(row["คำตอบ"]||row["Answer"]||"").trim();
      const difficulty=String(row["ระดับ"]||row["Difficulty"]||"ปานกลาง").trim();

      if(!question||options.some(x=>!x)||!answerRaw)continue;

      let answer=answerRaw;
      if(/^[1-4]$/.test(answerRaw))answer=options[Number(answerRaw)-1];
      if(/^[A-Da-d]$/.test(answerRaw))answer=options["ABCD".indexOf(answerRaw.toUpperCase())];
      if(!options.includes(answer))continue;

      imported.push({category,question,options,answer,difficulty});
    }

    fs.unlinkSync(req.file.path);
    if(!imported.length)return res.status(400).json({ok:false,message:"ไม่พบแถวคำถามที่ถูกต้อง"});

    // Runtime import is available immediately. On free Render, filesystem is ephemeral.
    questionBank=[...questionBank,...imported];
    try{
      fs.writeFileSync(path.join(__dirname,"data","questions.json"),JSON.stringify(questionBank,null,2),"utf8");
    }catch(e){console.warn("Could not persist imported questions:",e.message)}

    res.json({ok:true,imported:imported.length,total:questionBank.length});
  }catch(e){
    console.error(e);
    res.status(500).json({ok:false,message:"อ่านไฟล์ Excel ไม่สำเร็จ"});
  }
});

io.on("connection",s=>{
  s.on("host:createRoom",cb=>{
    const code=makeCode();
    const r={
      code,hostSocketId:s.id,started:false,paused:false,currentTeam:0,players:[],
      pendingQuestion:null,pendingCard:null,lastEvent:"สร้างห้องแล้ว รอผู้เล่น",
      lastRoll:null,winner:null,createdAt:Date.now(),updatedAt:Date.now(),finishedAt:null,eventCount:0
    };
    rooms.set(code,r);
    s.join(code);
    s.data={role:"host",roomCode:code};
    cb?.({ok:true,room:view(r)});
    emit(r);
  });

  s.on("host:rejoinRoom",({code},cb)=>{
    const r=getRoom(code);
    if(!r)return cb?.({ok:false});
    r.hostSocketId=s.id;
    s.join(r.code);
    s.data={role:"host",roomCode:r.code};
    cb?.({ok:true,room:view(r)});
    emit(r);
  });

  s.on("player:joinRoom",({code,name},cb)=>{
    const r=getRoom(code);
    if(!r)return cb?.({ok:false,message:"ไม่พบ Room Code"});
    if(r.started)return cb?.({ok:false,message:"เกมเริ่มแล้ว"});
    if(r.players.length>=30)return cb?.({ok:false,message:"ห้องเต็ม (สูงสุด 30 ทีม)"});

    const i=r.players.length;
    const p={
      id:`${r.code}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      socketId:s.id,
      name:String(name||"").trim().slice(0,24)||`ทีม ${i+1}`,
      color:colors[i%colors.length],
      pos:0,score:0,connected:true,
      rolls:0,correct:0,wrong:0,bonusCount:0,missionCount:0
    };

    r.players.push(p);
    touch(r);
    s.join(r.code);
    s.data={role:"player",roomCode:r.code,playerId:p.id};
    r.lastEvent=`👋 ${p.name} เข้าร่วมเกม`;

    cb?.({ok:true,playerId:p.id,room:view(r)});
    emit(r);
  });

  s.on("player:rejoinRoom",({code,playerId},cb)=>{
    const r=getRoom(code);
    if(!r)return cb?.({ok:false});
    const p=r.players.find(x=>x.id===playerId);
    if(!p)return cb?.({ok:false});
    p.socketId=s.id;p.connected=true;
    s.join(r.code);
    s.data={role:"player",roomCode:r.code,playerId:p.id};
    cb?.({ok:true,room:view(r)});
    emit(r);
  });

  s.on("host:start",({code},cb)=>{
    const r=getRoom(code);
    if(!r||r.hostSocketId!==s.id)return;
    if(r.players.length<2)return cb?.({ok:false,message:"ต้องมีอย่างน้อย 2 ทีม"});
    r.started=true;r.paused=false;
    r.lastEvent=`▶ เริ่มเกม — ถึงตา ${r.players[r.currentTeam].name}`;
    touch(r);cb?.({ok:true});emit(r);
  });

  s.on("host:pause",({code,paused})=>{
    const r=getRoom(code);
    if(!r||r.hostSocketId!==s.id)return;
    r.paused=Boolean(paused);
    r.lastEvent=r.paused?"⏸ ครูพักเกมชั่วคราว":"▶ เล่นเกมต่อ";
    touch(r);emit(r);
  });

  s.on("host:adjustScore",({code,playerId,delta})=>{
    const r=getRoom(code);
    if(!r||r.hostSocketId!==s.id)return;
    const p=r.players.find(x=>x.id===playerId);
    if(!p)return;
    const d=Math.max(-20,Math.min(20,Number(delta)||0));
    p.score=Math.max(0,p.score+d);
    r.lastEvent=`🧑‍🏫 ครูปรับคะแนน ${p.name} ${d>=0?"+":""}${d}`;
    touch(r);emit(r);
  });

  s.on("host:reset",({code})=>{
    const r=getRoom(code);
    if(!r||r.hostSocketId!==s.id)return;
    r.started=false;r.paused=false;r.currentTeam=0;r.pendingQuestion=null;r.pendingCard=null;
    r.lastRoll=null;r.winner=null;r.finishedAt=null;
    r.players.forEach(p=>{
      p.pos=0;p.score=0;p.rolls=0;p.correct=0;p.wrong=0;p.bonusCount=0;p.missionCount=0;
    });
    r.lastEvent="↻ เริ่มเกมใหม่";
    touch(r);emit(r);
  });

  s.on("game:roll",({code,playerId},cb)=>{
    const r=getRoom(code);
    if(!r?.started)return cb?.({ok:false,message:"เกมยังไม่เริ่ม"});
    if(r.paused)return cb?.({ok:false,message:"ครูพักเกมอยู่"});
    if(r.pendingQuestion)return cb?.({ok:false,message:"ตอบคำถามก่อน"});
    if(r.winner)return cb?.({ok:false,message:"เกมจบแล้ว"});

    const p=r.players[r.currentTeam];
    if(!p||p.id!==playerId)return cb?.({ok:false,message:"ยังไม่ถึงตาของคุณ"});

    const roll=1+Math.floor(Math.random()*6),from=p.pos;
    p.rolls++;
    p.pos=Math.min(31,p.pos+roll);
    r.lastRoll={playerId:p.id,value:roll,from,to:p.pos,at:Date.now()};
    r.lastEvent=`🎲 ${p.name} ทอยได้ ${roll}`;
    touch(r);
    resolve(r,p);

    if(!r.pendingQuestion&&!r.winner)next(r);
    emit(r);
    cb?.({ok:true,roll,from,to:p.pos});
  });

  s.on("game:answer",({code,playerId,index},cb)=>{
    const r=getRoom(code);
    if(!r?.pendingQuestion||r.pendingQuestion.teamId!==playerId)return cb?.({ok:false});

    const p=r.players.find(x=>x.id===playerId);
    const selected=r.pendingQuestion.a[Number(index)];
    const correct=selected===r.pendingQuestion.c;

    if(correct){
      p.score+=3;p.correct++;
      r.lastEvent=`✅ ${p.name} ตอบถูก +3 คะแนน`;
    }else{
      p.score=Math.max(0,p.score-1);p.wrong++;
      r.lastEvent=`❌ ${p.name} ตอบผิด -1 คะแนน`;
    }

    r.pendingQuestion=null;
    touch(r);
    next(r);
    emit(r);
    cb?.({ok:true,correct,answer:selected});
  });

  s.on("disconnect",()=>{
    const r=getRoom(s.data?.roomCode);
    if(!r)return;
    if(s.data.role==="player"){
      const p=r.players.find(x=>x.id===s.data.playerId);
      if(p)p.connected=false;
      emit(r);
    }
    if(s.data.role==="host"&&r.hostSocketId===s.id)r.hostSocketId=null;
  });
});

setInterval(()=>{
  const now=Date.now();
  for(const [code,r] of rooms){
    const active=r.hostSocketId||r.players.some(p=>p.connected);
    if(!active && now-r.updatedAt>6*60*60*1000)rooms.delete(code);
  }
},30*60*1000);

const PORT=process.env.PORT||3000;
server.listen(PORT,"0.0.0.0",()=>console.log(`Phase 4 running on ${PORT}`));
