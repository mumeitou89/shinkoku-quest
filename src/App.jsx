import { useState, useRef, useEffect } from "react";
import "./App.css";

// ── constants ─────────────────────────────────────────────────────────────────
const DEFAULT_ACCOUNTS = [
  "消耗品費","通信費","旅費交通費","接待交際費","仕入高",
  "外注費","広告宣伝費","水道光熱費","地代家賃",
  "衛生用品費","施術材料費","研修費","雑費",
];
const DEFAULT_SPELLS = [
  { id:"sp1", name:"ホームケア", icon:"🏠", ratio:70, account:"消耗品費" },
  { id:"sp2", name:"ミックス",   icon:"⚖️", ratio:50, account:"" },
  { id:"sp3", name:"サブスク",   icon:"📋", ratio:30, account:"通信費" },
];
const CREDIT_MAP = {
  "楽天カード":         { acct:"未払金",   sub:"楽天カード" },
  "三井住友VISAカード": { acct:"未払金",   sub:"三井住友VISAカード" },
  "楽天銀行":           { acct:"普通預金", sub:"楽天銀行" },
  "三井住友銀行":       { acct:"普通預金", sub:"三井住友銀行" },
};
const SRC_COLOR = {
  "楽天カード":         { bg:"rgba(220,38,38,0.15)",  text:"#fca5a5" },
  "三井住友VISAカード": { bg:"rgba(37,99,235,0.15)",  text:"#93c5fd" },
  "楽天銀行":           { bg:"rgba(220,38,38,0.15)",  text:"#fca5a5" },
  "三井住友銀行":       { bg:"rgba(37,99,235,0.15)",  text:"#93c5fd" },
};
const SOURCES = ["楽天カード","三井住友VISAカード","楽天銀行","三井住友銀行"];
const LEVELS = [
  { lv:1,  exp:0,       title:"見習い申告者" },
  { lv:2,  exp:100000,  title:"経費ハンター" },
  { lv:3,  exp:300000,  title:"領収書コレクター" },
  { lv:4,  exp:600000,  title:"按分の使い手" },
  { lv:5,  exp:1000000, title:"一人前の施術師" },
  { lv:6,  exp:1500000, title:"青色申告の戦士" },
  { lv:7,  exp:2000000, title:"節税マジシャン" },
  { lv:8,  exp:3000000, title:"経費控除の賢者" },
  { lv:9,  exp:4500000, title:"確定申告の勇者" },
  { lv:10, exp:6000000, title:"節税レジェンド" },
];

// ── utilities ─────────────────────────────────────────────────────────────────
const parseLine = line => {
  const cells=[]; let cur="",q=false;
  for(const c of line){ if(c==='"'){q=!q;continue;} if(c===','&&!q){cells.push(cur.trim());cur="";continue;} cur+=c; }
  cells.push(cur.trim()); return cells;
};
const csvRows = t => t.trim().split(/\r?\n/).map(parseLine);
const toAmt   = s => Math.abs(parseInt((s||"0").replace(/[^0-9-]/g,""))||0);
const normD   = s => (s||"").replace(/-/g,"/").trim();
const mkTx    = (id,date,desc,amount,src) => ({
  id, date:normD(date), description:desc||"", amount, source:src,
  status:"pending", debitAccount:"消耗品費", splitRatio:50,
});
const PARSERS = {
  "楽天カード":         t => csvRows(t).slice(1).filter(r=>r[0]&&toAmt(r[4])>0).map((r,i)=>mkTx(`rc${i}-${Date.now()}`,r[0],r[1],toAmt(r[4]),"楽天カード")),
  "三井住友VISAカード": t => csvRows(t).slice(1).filter(r=>r[0]&&toAmt(r[4])>0).map((r,i)=>mkTx(`sc${i}-${Date.now()}`,r[0],r[2],toAmt(r[4]),"三井住友VISAカード")),
  "楽天銀行":           t => csvRows(t).slice(1).filter(r=>r[0]&&parseInt((r[1]||"").replace(/[^0-9-]/g,""))<0).map((r,i)=>mkTx(`rb${i}-${Date.now()}`,r[0],r[4],toAmt(r[1]),"楽天銀行")),
  "三井住友銀行":       t => csvRows(t).slice(1).filter(r=>r[0]&&toAmt(r[2])>0).map((r,i)=>mkTx(`sb${i}-${Date.now()}`,r[0],r[1],toAmt(r[2]),"三井住友銀行")),
};

function buildYayoiCSV(txs) {
  const hdr='"伝票日付","借方勘定科目","借方補助科目","借方税区分","借方金額","貸方勘定科目","貸方補助科目","貸方税区分","貸方金額","摘要","メモ","付箋1","付箋2","調査済み"';
  const q=s=>`"${s}"`;
  const rows=txs.filter(t=>t.status==="business"||t.status==="split").map(t=>{
    const a=t.status==="split"?Math.round(t.amount*t.splitRatio/100):t.amount;
    const cr=CREDIT_MAP[t.source]||{acct:"未払金",sub:""};
    const memo=t.status==="split"?`${t.description}（按分${t.splitRatio}%）`:t.description;
    return[q(t.date),q(t.debitAccount),q(""),q("課対仕入10%"),q(a),q(cr.acct),q(cr.sub),q("対象外"),q(a),q(memo),q(""),q(""),q(""),q("")].join(",");
  });
  return[hdr,...rows].join("\n");
}

function calcLevel(exp) {
  let cur=LEVELS[0], nxt=LEVELS[1]||null;
  for(let i=LEVELS.length-1;i>=0;i--){
    if(exp>=LEVELS[i].exp){ cur=LEVELS[i]; nxt=LEVELS[i+1]||null; break; }
  }
  const progress=nxt?(exp-cur.exp)/(nxt.exp-cur.exp):1;
  return {...cur,progress,nextExp:nxt?.exp||null};
}
const calcExp = txs => txs.filter(t=>t.status==="business"||t.status==="split")
  .reduce((s,t)=>t.status==="business"?s+t.amount:s+Math.round(t.amount*t.splitRatio/100),0);

const lsGet = (k,d) => { try{ const v=localStorage.getItem(k); return v?JSON.parse(v):d; }catch{ return d; } };
const lsSet = (k,v) => { try{ localStorage.setItem(k,JSON.stringify(v)); }catch{} };

const SAMPLE = [
  mkTx("s1","2025/05/10","アスクル",3300,"楽天カード"),
  mkTx("s2","2025/05/11","ドトールコーヒー",540,"三井住友VISAカード"),
  mkTx("s3","2025/05/12","ビックカメラ",12800,"楽天カード"),
  mkTx("s4","2025/05/13","SoftBank",8250,"楽天銀行"),
  mkTx("s5","2025/05/14","マツモトキヨシ",2200,"三井住友VISAカード"),
  mkTx("s6","2025/05/15","Amazon",6600,"楽天カード"),
];

// ── SwipeCard ─────────────────────────────────────────────────────────────────
const SWIPE_T = 80;

// ── Typography ────────────────────────────────────────────────────────────────
// Press Start 2P has no kana/kanji, so fall back to a readable Japanese font.
const JP_FONT   = "'Hiragino Kaku Gothic ProN','Hiragino Sans','Meiryo',sans-serif";
const GAME_FONT = `'Press Start 2P',${JP_FONT}`;
// Root font-size per 文字サイズ setting; fz() sizes scale with it and never drop below 13px.
const FONT_SCALES = [["small","小",14],["medium","中",16],["large","大",18]];
const fz = px => `max(13px, ${Math.max(px,13)/16}rem)`;
function SwipeCard({ tx, onClassify, hint, isGame }) {
  const [drag, setDrag] = useState({x:0,y:0,on:false});
  const start = useRef({x:0,y:0});

  const getDir = (x,y) => {
    if(Math.abs(x)>Math.abs(y)){ if(x>SWIPE_T)return"right"; if(x<-SWIPE_T)return"left"; }
    else if(y<-SWIPE_T) return"up";
    return null;
  };
  const dir = drag.on ? getDir(drag.x,drag.y) : null;
  const sc  = SRC_COLOR[tx.source]||{bg:"rgba(255,255,255,0.1)",text:"#ccc"};
  const OV  = isGame ? {
    right:{bg:"rgba(16,185,129,0.18)",border:"#10b981",text:"たたかう ⚔️",color:"#10b981",rot:"-7deg"},
    left: {bg:"rgba(239,68,68,0.18)", border:"#ef4444",text:"にげる 🏃",   color:"#ef4444",rot:"7deg"},
    up:   {bg:"rgba(245,158,11,0.18)",border:"#f59e0b",text:"まほう ✨",   color:"#f59e0b",rot:"0deg"},
  } : {
    right:{bg:"rgba(16,185,129,0.18)",border:"#10b981",text:"事業用 ✓",color:"#10b981",rot:"-7deg"},
    left: {bg:"rgba(239,68,68,0.18)", border:"#ef4444",text:"私用 ✗",   color:"#ef4444",rot:"7deg"},
    up:   {bg:"rgba(245,158,11,0.18)",border:"#f59e0b",text:"按分 ↕",   color:"#f59e0b",rot:"0deg"},
  };
  const ov = dir && OV[dir];

  const onPD = e=>{ if(e.target.tagName==="BUTTON")return; e.currentTarget.setPointerCapture(e.pointerId); start.current={x:e.clientX,y:e.clientY}; setDrag({x:0,y:0,on:true}); };
  const onPM = e=>{ if(!drag.on)return; setDrag(d=>({...d,x:e.clientX-start.current.x,y:e.clientY-start.current.y})); };
  const onPU = ()=>{ if(!drag.on)return; const d=getDir(drag.x,drag.y); if(d)onClassify(d); setDrag({x:0,y:0,on:false}); };
  const btns = isGame
    ? [["left","にげる","#ef4444"],["up","まほう","#f59e0b"],["right","たたかう","#10b981"]]
    : [["left","私用","#ef4444"],["up","按分","#f59e0b"],["right","事業用","#10b981"]];

  return (
    <div onPointerDown={onPD} onPointerMove={onPM} onPointerUp={onPU} onPointerCancel={onPU}
      style={{position:"absolute",left:"50%",width:"calc(100% - 32px)",maxWidth:340,
        transform:`translateX(-50%) translate(${drag.x}px,${drag.y}px) rotate(${drag.x*0.03}deg)`,
        transition:drag.on?"none":"transform 0.4s cubic-bezier(0.34,1.56,0.64,1)",
        cursor:drag.on?"grabbing":"grab",userSelect:"none",touchAction:"none",zIndex:10}}>
      {ov&&<div style={{position:"absolute",inset:0,borderRadius:20,background:ov.bg,border:`3px solid ${ov.border}`,zIndex:5,display:"flex",alignItems:"center",justifyContent:"center",pointerEvents:"none"}}>
        <span style={{fontSize:fz(24),fontWeight:800,color:ov.color,transform:`rotate(${ov.rot})`}}>{ov.text}</span>
      </div>}
      <div style={{background:"linear-gradient(145deg,#1e2540,#161d30)",borderRadius:20,padding:"24px 20px",boxShadow:"0 20px 50px rgba(0,0,0,0.7),inset 0 1px 0 rgba(255,255,255,0.06)",border:"1px solid rgba(255,255,255,0.09)"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
          <span style={{fontSize:fz(11),fontWeight:700,padding:"3px 10px",borderRadius:6,background:sc.bg,color:sc.text}}>{tx.source}</span>
          <span style={{fontSize:fz(11),color:"#64748b",fontFamily:"monospace"}}>{tx.date}</span>
        </div>
        <div style={{fontSize:fz(22),fontWeight:700,color:"#e2e8f0",marginBottom:8,lineHeight:1.4}}>{tx.description}</div>
        <div style={{fontSize:fz(40),fontWeight:700,color:"#f8fafc",letterSpacing:-2,fontFamily:"monospace",lineHeight:1}}>
          ¥{tx.amount.toLocaleString()}
        </div>
        {hint&&<div style={{marginTop:10,fontSize:fz(11),color:"#93c5fd",background:"rgba(59,130,246,0.12)",padding:"5px 10px",borderRadius:8,border:"1px solid rgba(59,130,246,0.25)"}}>💡 前回: {hint}</div>}
        <div style={{display:"flex",gap:6,marginTop:18}}>
          {btns.map(([d,lb,cl])=>(
            <div key={d} style={{flex:1,textAlign:"center",padding:"7px 4px",background:`${cl}18`,borderRadius:10,border:`1px solid ${cl}30`}}>
              <div style={{fontSize:fz(14),fontWeight:700,color:cl}}>{lb}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── ClassifyModal (勘定科目 + 按分) ──────────────────────────────────────────
function ClassifyModal({ dir, account, onAccount, ratio, onRatio, onConfirm, onCancel, isGame, spells, accounts }) {
  const [step, setStep] = useState(isGame && dir==="up" ? "spell" : "main");
  const isSplit = dir==="up";
  const accent  = isSplit ? "#f59e0b" : "#10b981";

  const applySpell = (sp) => {
    if(sp.account) onAccount(sp.account);
    onRatio(sp.ratio);
    if(isGame) { onConfirm("split", sp.account||account, sp.ratio); return; }
    setStep("main");
  };

  if(step==="spell") return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.92)",zIndex:100,display:"flex",alignItems:"flex-end"}}>
      <div style={{background:"#0a0a14",borderRadius:"20px 20px 0 0",padding:"24px 18px 44px",width:"100%",maxWidth:420,margin:"0 auto",border:"1px solid rgba(245,158,11,0.4)",borderBottom:"none",boxShadow:"0 -20px 60px rgba(0,0,0,0.8)"}}>
        <div style={{fontFamily:GAME_FONT,fontSize:fz(15),color:"#f59e0b",marginBottom:16,letterSpacing:1,lineHeight:2}}>
          ✨ まほう を えらべ
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:8,marginBottom:14}}>
          {spells.map(sp=>(
            <button key={sp.id} onClick={()=>applySpell(sp)} style={{
              padding:"14px 16px",borderRadius:12,border:"1px solid rgba(245,158,11,0.3)",
              background:"rgba(245,158,11,0.06)",cursor:"pointer",fontFamily:GAME_FONT,
              display:"flex",justifyContent:"space-between",alignItems:"center",
            }}>
              <span style={{fontSize:fz(15),color:"#f8fafc",lineHeight:1.6}}>{sp.icon} {sp.name}</span>
              <span style={{fontSize:fz(8),color:"#f59e0b"}}>MP {sp.ratio}%</span>
            </button>
          ))}
          <button onClick={()=>setStep("main")} style={{
            padding:"14px 16px",borderRadius:12,border:"1px solid rgba(255,255,255,0.1)",
            background:"rgba(255,255,255,0.04)",cursor:"pointer",fontFamily:GAME_FONT,
            display:"flex",justifyContent:"space-between",alignItems:"center",
          }}>
            <span style={{fontSize:fz(14),color:"#94a3b8",lineHeight:1.6}}>⚙️ カスタム</span>
          </button>
        </div>
        <button onClick={onCancel} style={{width:"100%",padding:12,borderRadius:12,border:"1px solid rgba(255,255,255,0.1)",background:"transparent",color:"#64748b",fontSize:fz(9),cursor:"pointer",fontFamily:GAME_FONT}}>
          ← もどる
        </button>
      </div>
    </div>
  );

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",zIndex:100,display:"flex",alignItems:"flex-end"}}>
      <div style={{background:"#131927",borderRadius:"20px 20px 0 0",padding:"24px 18px 44px",width:"100%",maxWidth:420,margin:"0 auto",border:"1px solid rgba(255,255,255,0.09)",borderBottom:"none",boxShadow:"0 -20px 60px rgba(0,0,0,0.6)"}}>
        <div style={{textAlign:"center",marginBottom:16}}>
          <div style={{display:"inline-block",padding:"4px 14px",borderRadius:20,background:`${accent}20`,color:accent,fontSize:fz(13),fontWeight:700,marginBottom:4}}>
            {isSplit?"家事按分":"事業用"}
          </div>
          <div style={{fontSize:fz(16),fontWeight:700,color:"#f1f5f9"}}>勘定科目を選択</div>
        </div>

        {isSplit&&(
          <div style={{display:"flex",gap:6,marginBottom:12}}>
            {spells.map(sp=>(
              <button key={sp.id} onClick={()=>applySpell(sp)} style={{
                flex:1,padding:"8px 4px",borderRadius:10,border:"1px solid rgba(245,158,11,0.3)",
                background:"rgba(245,158,11,0.06)",cursor:"pointer",textAlign:"center",
              }}>
                <div style={{fontSize:fz(16)}}>{sp.icon}</div>
                <div style={{fontSize:fz(9),color:"#f59e0b",fontWeight:700}}>{sp.name}</div>
                <div style={{fontSize:fz(9),color:"#64748b"}}>{sp.ratio}%</div>
              </button>
            ))}
          </div>
        )}

        <div style={{display:"flex",flexWrap:"wrap",gap:6,marginBottom:14}}>
          {accounts.map(a=>(
            <button key={a} onClick={()=>onAccount(a)} style={{padding:"6px 12px",borderRadius:10,cursor:"pointer",fontSize:fz(12),fontWeight:600,
              border:account===a?`2px solid ${accent}`:"2px solid rgba(255,255,255,0.1)",
              background:account===a?`${accent}20`:"transparent",
              color:account===a?accent:"#94a3b8",fontFamily:"inherit",transition:"all 0.15s"}}>
              {a}
            </button>
          ))}
        </div>

        {isSplit&&(
          <div style={{marginBottom:14,background:"rgba(255,255,255,0.04)",borderRadius:12,padding:"12px 14px",border:"1px solid rgba(255,255,255,0.07)"}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:8}}>
              <span style={{fontSize:fz(12),color:"#94a3b8"}}>事業用比率</span>
              <span style={{fontSize:fz(22),fontWeight:700,color:"#f59e0b",fontFamily:"monospace"}}>{ratio}%</span>
            </div>
            <input type="range" min="10" max="90" step="10" value={ratio} onChange={e=>onRatio(+e.target.value)} style={{width:"100%",accentColor:"#f59e0b"}}/>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:fz(10),color:"#475569",marginTop:4}}>
              <span>← 私用 {100-ratio}%</span><span>事業用 {ratio}% →</span>
            </div>
          </div>
        )}

        <div style={{display:"flex",gap:10}}>
          <button onClick={onCancel} style={{flex:1,padding:13,borderRadius:12,border:"1px solid rgba(255,255,255,0.1)",background:"transparent",color:"#64748b",fontSize:fz(14),cursor:"pointer",fontFamily:"inherit"}}>
            キャンセル
          </button>
          <button onClick={()=>onConfirm(isSplit?"split":"business",account,ratio)} style={{flex:2,padding:13,borderRadius:12,border:"none",background:accent,color:"#000",fontSize:fz(14),fontWeight:700,cursor:"pointer",fontFamily:"inherit"}}>
            確定する
          </button>
        </div>
      </div>
    </div>
  );
}

// ── EXP Bar ───────────────────────────────────────────────────────────────────
function ExpBar({ exp }) {
  const lvl = calcLevel(exp);
  return (
    <div style={{padding:"8px 16px 10px",background:"rgba(0,0,0,0.5)",borderBottom:"1px solid rgba(255,255,255,0.05)"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:5}}>
        <span style={{fontFamily:GAME_FONT,fontSize:fz(7),color:"#f59e0b",lineHeight:1.8}}>
          Lv{lvl.lv} {lvl.title}
        </span>
        <span style={{fontFamily:GAME_FONT,fontSize:fz(7),color:"#475569"}}>
          {exp.toLocaleString()} EXP
        </span>
      </div>
      <div style={{height:7,borderRadius:4,background:"rgba(255,255,255,0.08)",overflow:"hidden"}}>
        <div style={{height:"100%",borderRadius:4,background:"linear-gradient(90deg,#d97706,#fbbf24)",width:`${(lvl.progress*100).toFixed(1)}%`,transition:"width 0.6s ease"}}/>
      </div>
      {lvl.nextExp&&(
        <div style={{fontSize:fz(7),color:"#374151",marginTop:3,fontFamily:GAME_FONT,textAlign:"right"}}>
          next {lvl.nextExp.toLocaleString()}
        </div>
      )}
    </div>
  );
}

// ── Level Up overlay ──────────────────────────────────────────────────────────
function LevelUpOverlay({ level, onClose }) {
  return (
    <div onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.93)",zIndex:300,display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div style={{textAlign:"center",padding:24}}>
        <div style={{fontFamily:GAME_FONT,fontSize:fz(16),color:"#f59e0b",marginBottom:20,lineHeight:2.5}}>
          ★ LEVEL UP! ★
        </div>
        <div style={{fontFamily:GAME_FONT,fontSize:fz(32),color:"#fbbf24",marginBottom:12,letterSpacing:4}}>
          Lv {level.lv}
        </div>
        <div style={{fontFamily:GAME_FONT,fontSize:fz(16),color:"#f1f5f9",marginBottom:32,lineHeight:2}}>
          {level.title}
        </div>
        <div style={{fontSize:fz(15),color:"#94a3b8",lineHeight:2}}>
          タップして つづける
        </div>
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
const TABS = [
  {id:"import",   icon:"📥", label:"取込"},
  {id:"classify", icon:"🗂",  label:"分類"},
  {id:"export",   icon:"📤", label:"出力"},
  {id:"settings", icon:"⚙️", label:"設定"},
];

export default function App() {
  const [txs,       setTxs]       = useState(()=>lsGet("shinkoku_pending", SAMPLE));
  const [tab,       setTab]       = useState("classify");
  const [isGame,    setIsGame]    = useState(()=>lsGet("shinkoku_mode","normal")==="game");
  const [spells,    setSpells]    = useState(()=>lsGet("shinkoku_spells", DEFAULT_SPELLS));
  const [accounts,  setAccounts]  = useState(()=>lsGet("shinkoku_accounts", DEFAULT_ACCOUNTS));
  const [memoMap,   setMemoMap]   = useState(()=>lsGet("shinkoku_memo",{}));
  const [modal,     setModal]     = useState({open:false,dir:null,txId:null});
  const [selAcc,    setSelAcc]    = useState("消耗品費");
  const [ratio,     setRatio]     = useState(50);
  const [importSrc, setImportSrc] = useState("楽天カード");
  const [recLoad,   setRecLoad]   = useState(false);
  const [levelUp,   setLevelUp]   = useState(null);
  const [fontScale, setFontScale] = useState(()=>lsGet("shinkoku_fontsize","medium"));
  const csvRef = useRef();
  const recRef = useRef();
  const prevExpRef = useRef(null);

  useEffect(()=>{ lsSet("shinkoku_pending",txs); },[txs]);
  useEffect(()=>{ lsSet("shinkoku_mode",isGame?"game":"normal"); },[isGame]);
  useEffect(()=>{ lsSet("shinkoku_spells",spells); },[spells]);
  useEffect(()=>{ lsSet("shinkoku_accounts",accounts); },[accounts]);
  useEffect(()=>{ lsSet("shinkoku_memo",memoMap); },[memoMap]);
  useEffect(()=>{
    lsSet("shinkoku_fontsize",fontScale);
    const px=(FONT_SCALES.find(([k])=>k===fontScale)||FONT_SCALES[1])[2];
    document.documentElement.style.fontSize=`${px}px`;
  },[fontScale]);

  const pending  = txs.filter(t=>t.status==="pending");
  const biz      = txs.filter(t=>t.status==="business");
  const split    = txs.filter(t=>t.status==="split");
  const personal = txs.filter(t=>t.status==="personal");
  const bizTotal = biz.reduce((s,t)=>s+t.amount,0)+split.reduce((s,t)=>s+Math.round(t.amount*t.splitRatio/100),0);
  const totalExp = calcExp(txs);
  const currentTx = pending[0];

  // Level-up detection
  useEffect(()=>{
    if(!isGame){ prevExpRef.current=totalExp; return; }
    if(prevExpRef.current===null){ prevExpRef.current=totalExp; return; }
    const prev=prevExpRef.current;
    if(totalExp!==prev){
      const pLv=calcLevel(prev).lv, cLv=calcLevel(totalExp).lv;
      if(cLv>pLv) setLevelUp(calcLevel(totalExp));
      prevExpRef.current=totalExp;
    }
  },[totalExp,isGame]);

  const openModal = dir => {
    if(!currentTx) return;
    const hint=memoMap[currentTx.description];
    setSelAcc(hint||"消耗品費");
    setRatio(50);
    setModal({open:true,dir,txId:currentTx.id});
  };

  const classify = dir => {
    if(!currentTx) return;
    if(dir==="left"){
      setTxs(ts=>ts.map(x=>x.id===currentTx.id?{...x,status:"personal"}:x));
    } else {
      openModal(dir);
    }
  };

  const confirmModal = (status, acct, splitRatio) => {
    const tx=txs.find(t=>t.id===modal.txId);
    setTxs(ts=>ts.map(x=>x.id===modal.txId?{...x,status,debitAccount:acct,splitRatio}:x));
    if(tx?.description) setMemoMap(m=>({...m,[tx.description]:acct}));
    setModal({open:false,dir:null,txId:null});
  };

  const importCSV = e => {
    const f=e.target.files[0]; if(!f)return;
    const reader=new FileReader();
    reader.onload=ev=>{
      try{
        const newTxs=PARSERS[importSrc](ev.target.result);
        if(!newTxs.length){alert("明細データが見つかりませんでした");return;}
        setTxs(ts=>[...ts,...newTxs]); setTab("classify");
        alert(`${newTxs.length}件を取り込みました`);
      }catch(err){alert("読み込みエラー: "+err.message);}
    };
    reader.readAsText(f,"Shift-JIS"); e.target.value="";
  };

  const importReceipt = async e => {
    const f=e.target.files[0]; if(!f)return;
    setRecLoad(true); e.target.value="";
    try{
      const b64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result.split(",")[1]);r.onerror=rej;r.readAsDataURL(f);});
      const resp=await fetch("https://api.anthropic.com/v1/messages",{
        method:"POST",
        headers:{"Content-Type":"application/json","anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"},
        body:JSON.stringify({model:"claude-sonnet-4-20250514",max_tokens:300,
          messages:[{role:"user",content:[
            {type:"image",source:{type:"base64",media_type:f.type||"image/jpeg",data:b64}},
            {type:"text",text:'このレシートをJSONのみで返してください（他テキスト・マークダウン不要）:\n{"date":"YYYY/MM/DD","amount":数値,"description":"店名"}'}
          ]}]})
      });
      const data=await resp.json();
      const txt=data.content?.find(c=>c.type==="text")?.text||"{}";
      const parsed=JSON.parse(txt.replace(/```[a-z]*|```/g,"").trim());
      const today=new Date().toLocaleDateString("ja-JP",{year:"numeric",month:"2-digit",day:"2-digit"});
      const tx=mkTx(`rec-${Date.now()}`,parsed.date||today,parsed.description||"レシート",parsed.amount||0,importSrc);
      setTxs(ts=>[tx,...ts]); setTab("classify");
    }catch(err){alert("レシート読み取りエラー: "+err.message);}
    finally{setRecLoad(false);}
  };

  const exportCSV = () => {
    const csv=buildYayoiCSV(txs);
    const blob=new Blob(["﻿"+csv],{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a"); a.href=url; a.download="仕訳日記帳.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  const gameFont = GAME_FONT;
  const bodyFont = JP_FONT;

  return (
    <div style={{minHeight:"100svh",background:isGame?"#0d0d12":"#0d1117",color:"#f1f5f9",fontFamily:bodyFont,display:"flex",flexDirection:"column",maxWidth:420,margin:"0 auto",position:"relative"}}>
      {isGame&&<style>{`@import url('https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap');`}</style>}

      {/* ── Header ── */}
      <div style={{padding:"14px 16px 10px",display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0,borderBottom:"1px solid rgba(255,255,255,0.07)"}}>
        <div>
          <div style={{fontSize:fz(13),color:"#475569",letterSpacing:isGame?1:3,fontFamily:isGame?gameFont:"inherit",lineHeight:isGame?2:1}}>
            {isGame?"SHINKOKU QUEST":"SHINKOKU"}
          </div>
          <div style={{fontSize:fz(isGame?16:22),fontWeight:700,letterSpacing:isGame?0:-0.5,fontFamily:isGame?gameFont:"inherit",lineHeight:isGame?2:1.3}}>
            {isGame?"シンコクエスト":"仕訳スワイプ"}
          </div>
        </div>
        <button onClick={()=>setIsGame(v=>!v)} style={{
          padding:"7px 13px",borderRadius:20,border:"1px solid rgba(255,255,255,0.15)",
          background:isGame?"rgba(245,158,11,0.15)":"rgba(255,255,255,0.06)",
          color:isGame?"#f59e0b":"#64748b",fontSize:fz(13),cursor:"pointer",
        }}>
          🎮 {isGame?"ゲーム":"通常"}
        </button>
      </div>

      {isGame&&<ExpBar exp={totalExp}/>}

      {/* ── Import Tab ── */}
      {tab==="import"&&(
        <div style={{flex:1,overflowY:"auto",padding:"14px 16px"}}>
          <div style={{marginBottom:14}}>
            <div style={{fontSize:fz(11),color:"#64748b",marginBottom:8}}>取込元を選択</div>
            <div style={{display:"flex",flexWrap:"wrap",gap:7}}>
              {SOURCES.map(src=>(
                <button key={src} onClick={()=>setImportSrc(src)} style={{padding:"7px 12px",borderRadius:10,cursor:"pointer",fontSize:fz(12),fontWeight:600,fontFamily:"inherit",
                  border:importSrc===src?"2px solid #60a5fa":"2px solid rgba(255,255,255,0.1)",
                  background:importSrc===src?"rgba(96,165,250,0.15)":"rgba(255,255,255,0.04)",
                  color:importSrc===src?"#60a5fa":"#64748b"}}>
                  {src}
                </button>
              ))}
            </div>
          </div>

          <div onClick={()=>csvRef.current?.click()} style={{background:"rgba(255,255,255,0.04)",borderRadius:16,padding:20,border:"2px dashed rgba(255,255,255,0.12)",cursor:"pointer",marginBottom:10,textAlign:"center"}}>
            <div style={{fontSize:fz(28),marginBottom:6}}>📄</div>
            <div style={{fontSize:fz(14),fontWeight:700,color:"#e2e8f0",marginBottom:3}}>CSV明細を取り込む</div>
            <div style={{fontSize:fz(11),color:"#475569"}}>{importSrc}のCSVファイル（Shift-JIS）</div>
            <input ref={csvRef} type="file" accept=".csv,text/csv" style={{display:"none"}} onChange={importCSV}/>
          </div>

          <div onClick={()=>!recLoad&&recRef.current?.click()} style={{background:"rgba(255,255,255,0.04)",borderRadius:16,padding:20,border:"2px dashed rgba(255,255,255,0.12)",cursor:recLoad?"wait":"pointer",marginBottom:14,textAlign:"center"}}>
            {recLoad
              ? <div style={{color:"#a78bfa",fontSize:fz(14),padding:"8px 0"}}>⏳ AI読み取り中...</div>
              : <><div style={{fontSize:fz(28),marginBottom:6}}>📷</div><div style={{fontSize:fz(14),fontWeight:700,color:"#e2e8f0",marginBottom:3}}>レシートを撮影・選択</div><div style={{fontSize:fz(11),color:"#475569"}}>AIが日付・金額・店名を自動抽出</div></>
            }
            <input ref={recRef} type="file" accept="image/*" capture="environment" style={{display:"none"}} onChange={importReceipt}/>
          </div>

          <div style={{background:"rgba(255,255,255,0.03)",borderRadius:14,padding:"14px 16px",border:"1px solid rgba(255,255,255,0.07)",marginBottom:12}}>
            <div style={{fontSize:fz(11),color:"#64748b",marginBottom:10}}>取込状況</div>
            <div style={{display:"flex",gap:10}}>
              {[["未分類",pending.length,"#60a5fa"],["事業用",biz.length+split.length,"#10b981"],["私用",personal.length,"#f87171"]].map(([lb,ct,cl])=>(
                <div key={lb} style={{flex:1,textAlign:"center",padding:"10px 0",background:`${cl}12`,borderRadius:10,border:`1px solid ${cl}25`}}>
                  <div style={{fontSize:fz(22),fontWeight:700,color:cl,fontFamily:"monospace"}}>{ct}</div>
                  <div style={{fontSize:fz(10),color:cl,opacity:0.8}}>{lb}</div>
                </div>
              ))}
            </div>
          </div>

          {txs.length>0&&(
            <button onClick={()=>{ if(window.confirm("全データをリセットしますか？"))setTxs([]); }}
              style={{width:"100%",padding:"10px 0",borderRadius:12,border:"1px solid rgba(239,68,68,0.2)",background:"rgba(239,68,68,0.06)",color:"#f87171",fontSize:fz(12),cursor:"pointer",fontFamily:"inherit"}}>
              🗑 全データをリセット
            </button>
          )}
        </div>
      )}

      {/* ── Classify Tab ── */}
      {tab==="classify"&&(
        <div style={{flex:1,position:"relative",overflow:"hidden"}}>
          {pending.length===0?(
            <div style={{height:"100%",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:20,gap:10}}>
              <div style={{fontSize:fz(52)}}>{isGame?"🏆":"✅"}</div>
              <div style={{fontSize:fz(isGame?16:22),fontWeight:700,color:"#e2e8f0",fontFamily:isGame?gameFont:"inherit",lineHeight:isGame?2.2:1.3,textAlign:"center"}}>
                {isGame?"ぼうけんを おえた！":"分類完了！"}
              </div>
              {isGame&&<div style={{fontSize:fz(18),fontWeight:700,color:"#f59e0b",lineHeight:1.6,textAlign:"center"}}>けいひ ¥{bizTotal.toLocaleString()} を かくとく！</div>}
              <div style={{fontSize:fz(13),color:"#64748b"}}>事業用 {biz.length+split.length}件 / 私用 {personal.length}件</div>
              <button onClick={()=>setTab("export")} style={{padding:"13px 28px",borderRadius:14,border:"none",background:"#10b981",color:"#000",fontSize:fz(isGame?13:16),fontWeight:700,cursor:"pointer",fontFamily:isGame?gameFont:"inherit",marginTop:8}}>
                {isGame?"やよいCSVを だす →":"やよいCSVを出力 →"}
              </button>
            </div>
          ):(
            <>
              <div style={{position:"absolute",top:16,left:16,right:16,bottom:96}}>
                {pending.length>=3&&<div style={{position:"absolute",left:"50%",width:"calc(100% - 32px)",maxWidth:340,transform:"translateX(-50%) translateY(16px) scale(0.93)",transformOrigin:"top center",zIndex:1}}>
                  <div style={{background:"#1a2035",borderRadius:20,height:80,opacity:0.35,border:"1px solid rgba(255,255,255,0.04)"}}/>
                </div>}
                {pending.length>=2&&<div style={{position:"absolute",left:"50%",width:"calc(100% - 32px)",maxWidth:340,transform:"translateX(-50%) translateY(8px) scale(0.965)",transformOrigin:"top center",zIndex:2}}>
                  <div style={{background:"#1c2338",borderRadius:20,height:80,opacity:0.55,border:"1px solid rgba(255,255,255,0.06)"}}/>
                </div>}
                {currentTx&&<SwipeCard key={currentTx.id} tx={currentTx} onClassify={classify} hint={memoMap[currentTx.description]} isGame={isGame}/>}
              </div>

              <div style={{position:"absolute",bottom:0,left:0,right:0}}>
                {isGame&&pending.length>0&&(
                  <div style={{textAlign:"center",paddingBottom:4}}>
                    <span style={{fontSize:fz(14),color:"#64748b"}}>のこり {pending.length} けん</span>
                  </div>
                )}
                <div style={{display:"flex",gap:8,padding:"0 16px 16px"}}>
                  {(isGame
                    ? [["left","にげる","#ef4444"],["up","まほう","#f59e0b"],["right","たたかう","#10b981"]]
                    : [["left","私用","#ef4444"],["up","按分","#f59e0b"],["right","事業用","#10b981"]]
                  ).map(([d,lb,cl])=>(
                    <button key={d} onClick={()=>classify(d)} style={{flex:1,padding:"12px 0",borderRadius:12,border:`2px solid ${cl}40`,background:`${cl}12`,color:cl,fontSize:fz(isGame?13:16),fontWeight:700,cursor:"pointer",fontFamily:isGame?gameFont:"inherit",lineHeight:1.6}}>
                      {lb}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── Export Tab ── */}
      {tab==="export"&&(
        <div style={{flex:1,overflowY:"auto",padding:"14px 16px"}}>
          <div style={{background:"rgba(16,185,129,0.07)",borderRadius:18,padding:20,border:"1px solid rgba(16,185,129,0.2)",marginBottom:14}}>
            <div style={{fontSize:fz(11),color:"#64748b",marginBottom:4}}>事業経費合計（按分後）</div>
            <div style={{fontSize:fz(36),fontWeight:700,fontFamily:"monospace",letterSpacing:-1,color:"#10b981"}}>¥{bizTotal.toLocaleString()}</div>
            <div style={{display:"flex",gap:12,marginTop:14}}>
              {[["事業用",biz.length,"#10b981"],["按分",split.length,"#f59e0b"],["私用",personal.length,"#f87171"],["未分類",pending.length,"#60a5fa"]].map(([lb,ct,cl])=>(
                <div key={lb} style={{flex:1,textAlign:"center"}}>
                  <div style={{fontSize:fz(16),fontWeight:700,color:cl,fontFamily:"monospace"}}>{ct}</div>
                  <div style={{fontSize:fz(9),color:cl,opacity:0.7}}>{lb}</div>
                </div>
              ))}
            </div>
          </div>

          {Object.keys(
            [...biz,...split].reduce((acc,t)=>{ acc[t.debitAccount]=(acc[t.debitAccount]||0)+(t.status==="split"?Math.round(t.amount*t.splitRatio/100):t.amount); return acc; },{})
          ).length>0&&(
            <div style={{background:"rgba(255,255,255,0.03)",borderRadius:14,padding:"14px 16px",border:"1px solid rgba(255,255,255,0.07)",marginBottom:14}}>
              <div style={{fontSize:fz(11),color:"#64748b",marginBottom:8}}>勘定科目別</div>
              {Object.entries(
                [...biz,...split].reduce((acc,t)=>{ const a=t.status==="split"?Math.round(t.amount*t.splitRatio/100):t.amount; acc[t.debitAccount]=(acc[t.debitAccount]||0)+a; return acc; },{})
              ).sort((a,b)=>b[1]-a[1]).map(([acct,amt])=>(
                <div key={acct} style={{display:"flex",justifyContent:"space-between",marginBottom:5}}>
                  <span style={{fontSize:fz(16),color:"#cbd5e1"}}>{acct}</span>
                  <span style={{fontSize:fz(18),fontWeight:700,color:"#e2e8f0",fontFamily:"monospace"}}>¥{amt.toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}

          <div style={{marginBottom:14}}>
            <div style={{fontSize:fz(11),color:"#64748b",marginBottom:8}}>仕訳対象 ({biz.length+split.length}件)</div>
            {[...biz,...split].length===0&&<div style={{textAlign:"center",padding:"20px 0",color:"#475569",fontSize:fz(13)}}>事業用に分類した明細がありません</div>}
            {[...biz,...split].map(t=>{
              const a=t.status==="split"?Math.round(t.amount*t.splitRatio/100):t.amount;
              const cl=t.status==="split"?"#fbbf24":"#34d399";
              return(
                <div key={t.id} style={{background:"rgba(255,255,255,0.04)",borderRadius:12,padding:"11px 14px",marginBottom:6,border:"1px solid rgba(255,255,255,0.07)",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:fz(18),fontWeight:600,color:"#e2e8f0",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t.description}</div>
                    <div style={{fontSize:fz(11),color:"#64748b"}}>{t.date} · {t.debitAccount}{t.status==="split"?` (${t.splitRatio}%)`:""}</div>
                  </div>
                  <div style={{textAlign:"right",flexShrink:0,marginLeft:10}}>
                    <div style={{fontSize:fz(20),fontWeight:700,color:cl,fontFamily:"monospace"}}>¥{a.toLocaleString()}</div>
                    <div style={{fontSize:fz(9),color:"#475569"}}>{t.source.slice(0,4)}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {(biz.length+split.length)>0&&(
            <button onClick={exportCSV} style={{width:"100%",padding:16,borderRadius:14,border:"none",background:"#10b981",color:"#000",fontSize:fz(15),fontWeight:700,cursor:"pointer",marginBottom:10,fontFamily:"inherit"}}>
              📥 やよい仕訳日記帳CSVをDL
            </button>
          )}
          {pending.length>0&&(
            <button onClick={()=>setTab("classify")} style={{width:"100%",padding:12,borderRadius:12,border:"1px solid rgba(96,165,250,0.3)",background:"rgba(96,165,250,0.08)",color:"#60a5fa",fontSize:fz(14),fontWeight:600,cursor:"pointer",marginBottom:20,fontFamily:"inherit"}}>
              残り{pending.length}件を分類する →
            </button>
          )}
        </div>
      )}

      {/* ── Settings Tab ── */}
      {tab==="settings"&&(
        <div style={{flex:1,overflowY:"auto",padding:"14px 16px"}}>
          <div style={{marginBottom:24}}>
            <div style={{fontSize:fz(16),fontWeight:700,color:"#e2e8f0",marginBottom:12}}>🔤 文字サイズ</div>
            <div style={{display:"flex",gap:8}}>
              {FONT_SCALES.map(([k,lb,px])=>(
                <button key={k} onClick={()=>setFontScale(k)} style={{flex:1,padding:"10px 0",borderRadius:12,cursor:"pointer",fontSize:`${px}px`,fontWeight:700,fontFamily:"inherit",
                  border:fontScale===k?"2px solid #60a5fa":"2px solid rgba(255,255,255,0.1)",
                  background:fontScale===k?"rgba(96,165,250,0.15)":"transparent",
                  color:fontScale===k?"#60a5fa":"#94a3b8"}}>
                  {lb}
                </button>
              ))}
            </div>
          </div>

          <div style={{marginBottom:24}}>
            <div style={{fontSize:fz(16),fontWeight:700,color:"#e2e8f0",marginBottom:12}}>✨ 按分スペル</div>
            {spells.map((sp,i)=>(
              <div key={sp.id} style={{background:"rgba(255,255,255,0.04)",borderRadius:12,padding:"12px 14px",marginBottom:8,border:"1px solid rgba(255,255,255,0.07)"}}>
                <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8}}>
                  <span style={{fontSize:fz(18)}}>{sp.icon}</span>
                  <input value={sp.name} onChange={e=>setSpells(ss=>ss.map((s,j)=>j===i?{...s,name:e.target.value}:s))}
                    style={{flex:1,background:"transparent",border:"none",color:"#e2e8f0",fontSize:fz(16),fontWeight:600,outline:"none",fontFamily:"inherit",minHeight:44}}/>
                  <button onClick={()=>setSpells(ss=>ss.filter((_,j)=>j!==i))}
                    style={{background:"transparent",border:"none",color:"#ef4444",fontSize:fz(18),cursor:"pointer",padding:4,lineHeight:1}}>✕</button>
                </div>
                <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
                  <span style={{fontSize:fz(11),color:"#64748b",width:32}}>MP</span>
                  <input type="range" min="10" max="90" step="10" value={sp.ratio} onChange={e=>setSpells(ss=>ss.map((s,j)=>j===i?{...s,ratio:+e.target.value}:s))}
                    style={{flex:1,accentColor:"#f59e0b"}}/>
                  <span style={{fontSize:fz(13),color:"#f59e0b",fontFamily:"monospace",width:44,textAlign:"right"}}>{sp.ratio}%</span>
                </div>
                <select value={sp.account} onChange={e=>setSpells(ss=>ss.map((s,j)=>j===i?{...s,account:e.target.value}:s))}
                  style={{width:"100%",background:"rgba(255,255,255,0.06)",border:"1px solid rgba(255,255,255,0.1)",color:"#94a3b8",borderRadius:8,padding:"6px 10px",fontSize:fz(16),fontFamily:"inherit",minHeight:44}}>
                  <option value="">科目を選択（省略可）</option>
                  {accounts.map(a=><option key={a} value={a}>{a}</option>)}
                </select>
              </div>
            ))}
            <button onClick={()=>setSpells(ss=>[...ss,{id:`sp${Date.now()}`,name:"新しいスペル",icon:"⭐",ratio:50,account:""}])}
              style={{width:"100%",padding:"10px 0",borderRadius:12,border:"2px dashed rgba(245,158,11,0.3)",background:"rgba(245,158,11,0.04)",color:"#f59e0b",fontSize:fz(12),cursor:"pointer",fontFamily:"inherit"}}>
              + スペルを追加
            </button>
          </div>

          <div>
            <div style={{fontSize:fz(16),fontWeight:700,color:"#e2e8f0",marginBottom:12}}>📖 勘定科目</div>
            {accounts.map((a,i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",gap:8,marginBottom:6}}>
                <input value={a} onChange={e=>setAccounts(ac=>ac.map((x,j)=>j===i?e.target.value:x))}
                  style={{flex:1,background:"rgba(255,255,255,0.04)",border:"1px solid rgba(255,255,255,0.08)",color:"#e2e8f0",borderRadius:8,padding:"8px 12px",fontSize:fz(16),fontFamily:"inherit",outline:"none",minHeight:44}}/>
                <button onClick={()=>setAccounts(ac=>ac.filter((_,j)=>j!==i))}
                  style={{background:"transparent",border:"none",color:"#ef4444",fontSize:fz(18),cursor:"pointer",padding:4,lineHeight:1}}>✕</button>
              </div>
            ))}
            <button onClick={()=>setAccounts(ac=>[...ac,"新しい科目"])}
              style={{width:"100%",padding:"10px 0",borderRadius:12,border:"2px dashed rgba(255,255,255,0.15)",background:"rgba(255,255,255,0.03)",color:"#64748b",fontSize:fz(12),cursor:"pointer",fontFamily:"inherit",marginTop:4}}>
              + 科目を追加
            </button>
          </div>
        </div>
      )}

      {/* ── Bottom Nav ── */}
      <div style={{flexShrink:0,background:"#0b0f1e",borderTop:"1px solid rgba(255,255,255,0.07)",display:"flex",paddingBottom:"max(env(safe-area-inset-bottom),12px)"}}>
        {TABS.map(({id,icon,label})=>(
          <button key={id} onClick={()=>setTab(id)} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:2,background:"transparent",border:"none",cursor:"pointer",padding:"10px 0",color:tab===id?"#60a5fa":"#475569",fontFamily:isGame?gameFont:"inherit"}}>
            <span style={{fontSize:fz(22)}}>{icon}</span>
            <span style={{fontSize:fz(13),fontWeight:tab===id?700:400}}>{label}</span>
            {tab===id&&<div style={{width:4,height:4,borderRadius:"50%",background:"#60a5fa",marginTop:2}}/>}
          </button>
        ))}
      </div>

      {/* ── Modal ── */}
      {modal.open&&(
        <ClassifyModal
          dir={modal.dir}
          account={selAcc} onAccount={setSelAcc}
          ratio={ratio} onRatio={setRatio}
          onConfirm={confirmModal}
          onCancel={()=>setModal({open:false,dir:null,txId:null})}
          isGame={isGame} spells={spells} accounts={accounts}
        />
      )}

      {/* ── Level Up ── */}
      {levelUp&&<LevelUpOverlay level={levelUp} onClose={()=>setLevelUp(null)}/>}
    </div>
  );
}
