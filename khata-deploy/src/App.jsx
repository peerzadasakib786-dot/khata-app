import { useState, useEffect, useRef } from "react";
import {
  Landmark, BookOpen, PlusCircle, ArrowLeftRight, RefreshCw,
  Undo2, ListChecks, FileBarChart2, X, Pencil, Trash2, Check, Loader2,
  Building2, ChevronRight, Wallet, TrendingUp, TrendingDown,
  RotateCcw, Upload, GitMerge, AlertCircle, CheckCircle2
} from "lucide-react";

/* ── tokens ─────────────────────────────────── */
const C = {
  ink:"#1C2B39", inkSoft:"#5B6B7A", paper:"#F7F6F0", paperDeep:"#EFEDE3",
  line:"#DEDACB", brass:"#8A6A28", brassLight:"#C9A961", brassBg:"#F3EAD3",
  forest:"#2A6B4A", forestBg:"#E8F1EB", rust:"#9C3B26", rustBg:"#F6E8E3", surface:"#FFFFFF",
};
const ACCOUNT_TYPES = ["Asset","Liability","Equity","Income","Expense"];
const DEBIT_NORMAL  = ["Asset","Expense"];

/* ── helpers ─────────────────────────────────── */
function uid(p){ return p+"-"+Date.now().toString(36)+Math.random().toString(36).slice(2,8); }
function todayStr(){ return new Date().toISOString().slice(0,10); }
function fmtDate(d){
  if(!d) return "";
  return new Date(d+"T00:00:00").toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"});
}
function fmtMoney(n){
  const v=Math.round((n+Number.EPSILON)*100)/100;
  const s=Math.abs(v).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
  return (v<0?"-₹":"₹")+s;
}
function lineSign(account,line){
  const net=line.debit-line.credit;
  return DEBIT_NORMAL.includes(account.type)?net:-net;
}
function balAsOf(db,id,toDate){
  const acc=db.accounts.find(a=>a.id===id); if(!acc) return 0;
  let b=0;
  db.entries.forEach(e=>{
    if(e.reversed) return;
    if(toDate&&e.date>toDate) return;
    e.lines.forEach(l=>{ if(l.accountId===id) b+=lineSign(acc,l); });
  });
  return b;
}
function balRange(db,id,from,to){
  const acc=db.accounts.find(a=>a.id===id); if(!acc) return 0;
  let b=0;
  db.entries.forEach(e=>{
    if(e.reversed) return;
    if(from&&e.date<from) return;
    if(to&&e.date>to) return;
    e.lines.forEach(l=>{ if(l.accountId===id) b+=lineSign(acc,l); });
  });
  return b;
}
function getFromTo(entry){
  const dr=entry.lines.find(l=>l.debit>0);
  const cr=entry.lines.find(l=>l.credit>0);
  return {toId:dr?dr.accountId:null, fromId:cr?cr.accountId:null, amount:dr?dr.debit:0};
}
function accLabel(accounts,id){
  const a=accounts.find(x=>x.id===id); return a?a.code+"·"+a.name:"—";
}
function dayBefore(d){
  const dt=new Date(d+"T00:00:00"); dt.setDate(dt.getDate()-1);
  return dt.toISOString().slice(0,10);
}

/* ── seed ────────────────────────────────────── */
function seedDb(){
  const bankId=uid("acc");
  return {
    accounts:[
      {id:bankId,  code:"1000",name:"Bank Account",      type:"Asset",    isBank:true },
      {id:uid("acc"),code:"1100",name:"Accounts Receivable",type:"Asset",  isBank:false},
      {id:uid("acc"),code:"2000",name:"Accounts Payable",  type:"Liability",isBank:false},
      {id:uid("acc"),code:"3000",name:"Owner's Equity",    type:"Equity",  isBank:false},
      {id:uid("acc"),code:"4000",name:"Sales Income",      type:"Income",  isBank:false},
      {id:uid("acc"),code:"5000",name:"Office Expenses",   type:"Expense", isBank:false},
      {id:uid("acc"),code:"5100",name:"Utilities",         type:"Expense", isBank:false},
      {id:uid("acc"),code:"5200",name:"Bank Charges",      type:"Expense", isBank:false},
    ],
    entries:[], bankTx:[], recoMonths:{}, bankStatements:[], bankRules:[],
  };
}

/* ── storage (localStorage — works on any device/browser) ── */
const KEY="khata-db-v2";
async function loadDb(){
  try{
    const raw=localStorage.getItem(KEY);
    if(raw) return JSON.parse(raw);
  }catch(e){}
  return null;
}
async function saveDb(db){
  try{ localStorage.setItem(KEY,JSON.stringify(db)); }catch(e){}
}

/* ── Toast ───────────────────────────────────── */
function Toast({t}){
  if(!t) return null;
  return(
    <div style={{position:"fixed",bottom:24,right:24,background:t.type==="error"?C.rustBg:C.forestBg,
      color:t.type==="error"?C.rust:C.forest,padding:"10px 16px",borderRadius:8,fontSize:13.5,
      fontWeight:600,boxShadow:"0 6px 20px rgba(28,43,57,0.18)",zIndex:100}}>
      {t.text}
    </div>
  );
}
function Empty({icon:I,title,sub}){
  return(
    <div style={{textAlign:"center",padding:"52px 20px",color:C.inkSoft}}>
      <I size={28} style={{margin:"0 auto 12px",opacity:0.4}}/>
      <div style={{fontWeight:600,color:C.ink,fontSize:15}}>{title}</div>
      {sub&&<div style={{fontSize:13,marginTop:4}}>{sub}</div>}
    </div>
  );
}
function Field({label,children}){
  return(
    <div style={{marginBottom:12}}>
      <div style={{fontSize:12,fontWeight:600,color:C.inkSoft,marginBottom:5}}>{label}</div>
      {children}
    </div>
  );
}
function TypePill({type}){
  const m={Asset:C.ink,Liability:C.rust,Equity:C.brass,Income:C.forest,Expense:C.rust};
  const col=m[type]||C.ink;
  return <span style={{fontSize:11.5,fontWeight:600,color:col,background:col+"14",padding:"3px 9px",borderRadius:20}}>{type}</span>;
}
function NavBtn({active,onClick,icon:I,label}){
  return(
    <button className={"khata-nav-btn"+(active?" active":"")} onClick={onClick}>
      <I size={15}/> {label}
    </button>
  );
}

/* ══ APP ══════════════════════════════════════ */
export default function App(){
  const [db,setDb]=useState(null);
  const [loading,setLoading]=useState(true);
  const [tab,setTab]=useState("dashboard");
  const [toast,setToast]=useState(null);
  const [resetStep,setResetStep]=useState(0); // 0=off, 1=step1, 2=step2
  const timer=useRef(null);

  useEffect(()=>{
    (async()=>{
      const d=await loadDb();
      setDb(d||seedDb());
      setLoading(false);
    })();
  },[]);

  function notify(text,type="ok"){
    setToast({text,type});
    if(timer.current) clearTimeout(timer.current);
    timer.current=setTimeout(()=>setToast(null),2800);
  }
  function updateDb(fn){
    setDb(prev=>{ const next=fn(prev); saveDb(next); return next; });
  }

  /* ── accounts ── */
  function addAccount(p){
    updateDb(prev=>{
      let accs=prev.accounts.slice();
      if(p.isBank) accs=accs.map(a=>({...a,isBank:false}));
      accs.push({id:uid("acc"),...p,isBank:!!p.isBank});
      return {...prev,accounts:accs};
    });
    notify("Account bana diya");
  }
  function editAccount(id,p){
    updateDb(prev=>{
      let accs=prev.accounts.slice();
      if(p.isBank) accs=accs.map(a=>({...a,isBank:false}));
      accs=accs.map(a=>a.id===id?{...a,...p}:a);
      return {...prev,accounts:accs};
    });
    notify("Account update ho gaya");
  }
  function deleteAccount(id){
    if(db.entries.some(e=>e.lines.some(l=>l.accountId===id))){
      notify("Is account me entries hain","error"); return;
    }
    updateDb(prev=>({...prev,accounts:prev.accounts.filter(a=>a.id!==id)}));
    notify("Account delete ho gaya");
  }

  /* ── entries ── */
  function postManualEntry({date,description,fromId,toId,amount}){
    if(!date||!description||!fromId||!toId||!amount||amount<=0){notify("Sab fields bharein","error");return false;}
    if(fromId===toId){notify("From/To alag hone chahiye","error");return false;}
    const je={id:uid("je"),date,description,source:"manual",reversed:false,
      reversalOf:null,reversedBy:null,bankTxId:null,
      lines:[{accountId:toId,debit:amount,credit:0},{accountId:fromId,debit:0,credit:amount}]};
    updateDb(prev=>({...prev,entries:[...prev.entries,je]}));
    notify("Entry post ho gayi"); return true;
  }
  function postBankTx(txId,catId){
    updateDb(prev=>{
      const bank=prev.accounts.find(a=>a.isBank);
      const tx=prev.bankTx.find(t=>t.id===txId);
      if(!bank||!tx) return prev;
      const lines=tx.direction==="in"
        ?[{accountId:bank.id,debit:tx.amount,credit:0},{accountId:catId,debit:0,credit:tx.amount}]
        :[{accountId:catId,debit:tx.amount,credit:0},{accountId:bank.id,debit:0,credit:tx.amount}];
      const je={id:uid("je"),date:tx.date,description:tx.description,source:"bankfeed",
        reversed:false,reversalOf:null,reversedBy:null,bankTxId:tx.id,lines};
      return {...prev,
        entries:[...prev.entries,je],
        bankTx:prev.bankTx.map(t=>t.id===txId?{...t,posted:true,jeId:je.id}:t)};
    });
    notify("Transaction post ho gayi");
  }
  function undoEntry(jeId){
    updateDb(prev=>{
      const e=prev.entries.find(x=>x.id===jeId);
      if(!e||e.reversed) return prev;
      const rev={id:uid("je"),date:todayStr(),description:"Reversal: "+e.description,
        source:"reversal",reversed:false,reversalOf:jeId,reversedBy:null,bankTxId:null,
        lines:e.lines.map(l=>({accountId:l.accountId,debit:l.credit,credit:l.debit}))};
      let entries=prev.entries.map(x=>x.id===jeId?{...x,reversed:true,reversedBy:rev.id}:x);
      entries=[...entries,rev];
      let bankTx=prev.bankTx;
      if(e.bankTxId) bankTx=prev.bankTx.map(t=>t.id===e.bankTxId?{...t,posted:false,jeId:null}:t);
      return {...prev,entries,bankTx};
    });
    notify("Transaction undo ho gayi");
  }

  function permanentDeleteEntry(jeId, bankTxId){
    updateDb(prev=>{
      let entries = prev.entries;
      let bankTx = prev.bankTx;

      if(jeId){
        // collect all linked IDs — original + reversal + reversed-of
        const linkedIds = new Set();
        function collect(id){
          if(!id || linkedIds.has(id)) return;
          linkedIds.add(id);
          const e = prev.entries.find(x=>x.id===id);
          if(!e) return;
          if(e.reversedBy) collect(e.reversedBy);
          if(e.reversalOf) collect(e.reversalOf);
        }
        collect(jeId);
        entries = prev.entries.filter(x=>!linkedIds.has(x.id));
        bankTx = prev.bankTx.filter(t=>!linkedIds.has(t.jeId));
      } else if(bankTxId){
        bankTx = prev.bankTx.filter(t=>t.id!==bankTxId);
      }

      return {...prev, entries, bankTx};
    });
    notify("Entry permanently delete ho gayi");
  }

  /* ── apply rules to a list of txns (pure fn, returns updated list) ── */
  function applyRulesToList(txList, rules){
    return txList.map(t=>{
      if(t.posted) return t; // don't touch already-posted
      for(const rule of rules){
        const keywords=(rule.keywords||[]);
        const matched=keywords.some(kw=>
          kw.trim() && t.description.toLowerCase().includes(kw.trim().toLowerCase())
        );
        if(matched){
          return {...t, suggestedAccountId: rule.accountId, matchedRule: rule.id};
        }
      }
      return {...t, suggestedAccountId: null, matchedRule: null};
    });
  }

  /* ── bank statement / PDF import ── */
  function importBankTx(list, fileName){
    const stmtId = uid("stmt");
    const uploadedAt = new Date().toISOString();
    updateDb(prev=>{
      const ids=new Set(prev.bankTx.map(t=>t.id));
      const rules = prev.bankRules || [];
      let fresh=list.filter(t=>!ids.has(t.id)).map(t=>({...t,posted:false,jeId:null,stmtId}));
      fresh = applyRulesToList(fresh, rules);
      const stmt = {id:stmtId, fileName:fileName||"Bank Statement", uploadedAt, count:fresh.length};
      return {
        ...prev,
        bankTx:[...fresh,...prev.bankTx],
        bankStatements:[stmt,...(prev.bankStatements||[])],
      };
    });
    notify(`${list.length} transactions import ho gayi`);
    return stmtId;
  }

  /* ── manually apply rules to all unposted txns ── */
  function applyRulesManually(){
    updateDb(prev=>{
      const rules = prev.bankRules || [];
      const bankTx = applyRulesToList(prev.bankTx, rules);
      return {...prev, bankTx};
    });
    notify("Rules apply ho gaye");
  }

  /* ── rule CRUD ── */
  function addRule(payload){
    updateDb(prev=>({...prev, bankRules:[...( prev.bankRules||[]), {id:uid("rule"),...payload}]}));
    notify("Rule ban gaya");
  }
  function editRule(id, payload){
    updateDb(prev=>({...prev, bankRules:(prev.bankRules||[]).map(r=>r.id===id?{...r,...payload}:r)}));
    notify("Rule update ho gaya");
  }
  function deleteRule(id){
    updateDb(prev=>({...prev, bankRules:(prev.bankRules||[]).filter(r=>r.id!==id)}));
    notify("Rule delete ho gaya");
  }

  /* ── delete bank statement ── */
  function deleteBankStatement(stmtId, alsoDeleteJEs){
    updateDb(prev=>{
      // find all bankTx belonging to this statement
      const txIds = new Set(prev.bankTx.filter(t=>t.stmtId===stmtId).map(t=>t.id));
      // find JE ids linked to these txns
      const jeIds = new Set(prev.bankTx.filter(t=>txIds.has(t.id)&&t.jeId).map(t=>t.jeId));

      let entries = prev.entries;
      if(alsoDeleteJEs){
        // also add reversal JE ids if they exist
        const reversalIds = new Set(
          prev.entries.filter(e=>jeIds.has(e.reversalOf)).map(e=>e.id)
        );
        entries = prev.entries.filter(e=>!jeIds.has(e.id)&&!reversalIds.has(e.id));
      }
      const bankTx = prev.bankTx.filter(t=>!txIds.has(t.id));
      const bankStatements = (prev.bankStatements||[]).filter(s=>s.id!==stmtId);
      return {...prev, entries, bankTx, bankStatements};
    });
    notify(alsoDeleteJEs?"Statement aur uski entries delete ho gayi":"Statement delete ho gayi");
  }

  /* ── bank reco ── */
  function saveReco(monthKey,data){
    updateDb(prev=>({...prev,recoMonths:{...prev.recoMonths,[monthKey]:data}}));
    notify("Reconciliation save ho gayi");
  }

  if(loading||!db) return(
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:420,
      fontFamily:"Inter,sans-serif",color:C.inkSoft}}>
      <Loader2 className="animate-spin" size={20} style={{marginRight:8}}/> Loading khata…
    </div>
  );

  return(
    <div style={{fontFamily:"'Inter',sans-serif",background:C.paper,minHeight:640,color:C.ink,
      display:"flex",borderRadius:12,overflow:"hidden",border:`1px solid ${C.line}`}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:wght@500;600&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap');
        .khata-scope *{box-sizing:border-box;}
        .khata-nav-btn{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:9px 14px;border-radius:8px;font-size:13.5px;font-weight:500;color:#DCE3E8;background:transparent;border:none;cursor:pointer;transition:background .15s;}
        .khata-nav-btn:hover{background:rgba(255,255,255,0.08);}
        .khata-nav-btn.active{background:${C.brass};color:#fff;font-weight:600;}
        .khata-table{width:100%;border-collapse:collapse;font-size:13.5px;}
        .khata-table th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:${C.inkSoft};font-weight:600;padding:9px 12px;border-bottom:1.5px solid ${C.line};}
        .khata-table td{padding:10px 12px;border-bottom:1px solid ${C.line};vertical-align:middle;}
        .khata-table tr:last-child td{border-bottom:none;}
        .khata-mono{font-family:'IBM Plex Mono',monospace;}
        .khata-input{width:100%;padding:8px 10px;border:1px solid ${C.line};border-radius:7px;font-size:13.5px;font-family:inherit;background:#fff;color:${C.ink};}
        .khata-input:focus{outline:2px solid ${C.brassLight};border-color:${C.brass};}
        .khata-btn{display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:7px;font-size:13.5px;font-weight:600;cursor:pointer;border:none;font-family:inherit;}
        .khata-btn-primary{background:${C.ink};color:#fff;}
        .khata-btn-primary:hover{background:#0f1a24;}
        .khata-btn-ghost{background:transparent;color:${C.ink};border:1px solid ${C.line};}
        .khata-btn-ghost:hover{background:${C.paperDeep};}
        .khata-btn-danger{background:${C.rustBg};color:${C.rust};}
        .khata-card{background:${C.surface};border:1px solid ${C.line};border-radius:12px;}
        .posted-stamp{display:inline-block;border:1.5px solid ${C.brass};color:${C.brass};font-family:'IBM Plex Mono',monospace;font-size:10px;font-weight:700;letter-spacing:.12em;padding:2px 7px;border-radius:3px;transform:rotate(-4deg);text-transform:uppercase;background:${C.brassBg};}
      `}</style>

      {/* Sidebar */}
      <div style={{width:208,background:C.ink,padding:"20px 12px",display:"flex",flexDirection:"column",gap:4,flexShrink:0}} className="khata-scope">
        <div style={{display:"flex",alignItems:"center",gap:8,padding:"4px 10px 20px"}}>
          <div style={{width:30,height:30,borderRadius:7,background:C.brass,display:"flex",alignItems:"center",justifyContent:"center"}}>
            <BookOpen size={16} color="#fff"/>
          </div>
          <div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:17,color:"#fff",fontWeight:600,lineHeight:1}}>Khata</div>
            <div style={{fontSize:9.5,color:"#93A3AF",letterSpacing:".05em",textTransform:"uppercase",marginTop:2}}>Simple Accounting</div>
          </div>
        </div>
        <NavBtn active={tab==="dashboard"} onClick={()=>setTab("dashboard")} icon={Wallet}       label="Dashboard"/>
        <NavBtn active={tab==="coa"}       onClick={()=>setTab("coa")}       icon={BookOpen}     label="Chart of Accounts"/>
        <NavBtn active={tab==="newentry"}  onClick={()=>setTab("newentry")}  icon={PlusCircle}   label="New Entry"/>
        <NavBtn active={tab==="bankfeed"}  onClick={()=>setTab("bankfeed")}  icon={Upload}       label="Bank Statement"/>
        <NavBtn active={tab==="bankrules"} onClick={()=>setTab("bankrules")} icon={ListChecks}   label="Bank Rules"/>
        <NavBtn active={tab==="recon"}     onClick={()=>setTab("recon")}     icon={GitMerge}     label="Bank Reco"/>
        <NavBtn active={tab==="txns"}      onClick={()=>setTab("txns")}      icon={ListChecks}   label="Transactions"/>
        <NavBtn active={tab==="reports"}   onClick={()=>setTab("reports")}   icon={FileBarChart2} label="Reports"/>
        <div style={{marginTop:"auto",paddingTop:16}}>
          <button className="khata-nav-btn" style={{color:"#93A3AF"}}
            onClick={()=>setResetStep(1)}>
            <RotateCcw size={14}/> Reset Data
          </button>
        </div>
      </div>

      {/* Main */}
      <div className="khata-scope" style={{flex:1,padding:"24px 30px",overflowY:"auto",maxHeight:720}}>
        {tab==="dashboard" && <Dashboard db={db} setTab={setTab}/>}
        {tab==="coa"       && <ChartOfAccounts db={db} addAccount={addAccount} editAccount={editAccount} deleteAccount={deleteAccount}/>}
        {tab==="newentry"  && <NewEntry db={db} postManualEntry={postManualEntry}/>}
        {tab==="bankfeed"  && <BankFeed db={db} importBankTx={importBankTx} postBankTx={postBankTx} undoEntry={undoEntry} deleteBankStatement={deleteBankStatement} applyRulesManually={applyRulesManually} permanentDeleteEntry={permanentDeleteEntry}/>}
        {tab==="bankrules" && <BankRules db={db} addRule={addRule} editRule={editRule} deleteRule={deleteRule} applyRulesManually={applyRulesManually}/>}
        {tab==="recon"     && <BankReco db={db} saveReco={saveReco}/>}
        {tab==="txns"      && <Transactions db={db} undoEntry={undoEntry} permanentDeleteEntry={permanentDeleteEntry}/>}
        {tab==="reports" && <Reports db={db}/>}
      </div>
      <Toast t={toast}/>

      {/* ── 2-step Reset Confirmation Modal ── */}
      {resetStep>0&&(
        <div style={{position:"fixed",inset:0,background:"rgba(28,43,57,0.6)",display:"flex",
          alignItems:"center",justifyContent:"center",zIndex:200}} onClick={()=>setResetStep(0)}>
          <div className="khata-card" style={{width:420,padding:28}} onClick={e=>e.stopPropagation()}>

            {resetStep===1&&(<>
              <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:16}}>
                <div style={{width:42,height:42,borderRadius:10,background:C.rustBg,display:"flex",
                  alignItems:"center",justifyContent:"center",flexShrink:0}}>
                  <RotateCcw size={20} color={C.rust}/>
                </div>
                <div style={{fontWeight:700,fontSize:17}}>Reset Data?</div>
              </div>
              <p style={{fontSize:13.5,color:C.inkSoft,margin:"0 0 6px"}}>
                Is action se <strong>sara data delete</strong> ho jayega:
              </p>
              <ul style={{fontSize:13,color:C.inkSoft,margin:"0 0 20px",paddingLeft:18,lineHeight:1.8}}>
                <li>Sab accounts (Chart of Accounts)</li>
                <li>Sab journal entries</li>
                <li>Sab bank transactions aur statements</li>
                <li>Sab bank rules</li>
                <li>Sab reconciliation records</li>
              </ul>
              <div style={{display:"flex",gap:10}}>
                <button className="khata-btn khata-btn-ghost" style={{flex:1,justifyContent:"center"}}
                  onClick={()=>setResetStep(0)}>
                  Cancel
                </button>
                <button className="khata-btn" style={{flex:1,justifyContent:"center",
                  background:C.rust,color:"#fff",fontWeight:700}}
                  onClick={()=>setResetStep(2)}>
                  Haan, Aage Badho →
                </button>
              </div>
            </>)}

            {resetStep===2&&(<>
              <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:16}}>
                <div style={{width:42,height:42,borderRadius:10,background:C.rustBg,display:"flex",
                  alignItems:"center",justifyContent:"center",flexShrink:0}}>
                  <AlertCircle size={20} color={C.rust}/>
                </div>
                <div style={{fontWeight:700,fontSize:17,color:C.rust}}>Aakhri Baar Confirm Karein</div>
              </div>
              <div style={{background:C.rustBg,border:`1px solid ${C.rust}33`,borderRadius:8,
                padding:"14px 16px",marginBottom:20}}>
                <p style={{fontSize:14,fontWeight:700,color:C.rust,margin:"0 0 4px"}}>
                  ⚠ Yeh action permanent hai — undo nahi hoga.
                </p>
                <p style={{fontSize:13,color:C.rust,margin:0}}>
                  Ek baar reset hone ke baad koi bhi data wapas nahi aayega.
                </p>
              </div>
              <div style={{display:"flex",gap:10}}>
                <button className="khata-btn khata-btn-ghost" style={{flex:1,justifyContent:"center"}}
                  onClick={()=>setResetStep(0)}>
                  Nahi, Cancel Karo
                </button>
                <button className="khata-btn" style={{flex:1,justifyContent:"center",
                  background:C.rust,color:"#fff",fontWeight:700}}
                  onClick={()=>{
                    const s=seedDb();
                    updateDb(()=>s);
                    setResetStep(0);
                    notify("Sara data reset ho gaya");
                  }}>
                  <RotateCcw size={14}/> Haan, Reset Karo
                </button>
              </div>
            </>)}

          </div>
        </div>
      )}
    </div>
  );
}

/* ══ Dashboard ═══════════════════════════════ */
function Dashboard({db,setTab}){
  const bank=db.accounts.find(a=>a.isBank);
  const bankBal=bank?balAsOf(db,bank.id,todayStr()):0;
  const ms=todayStr().slice(0,7)+"-01";
  const income=db.accounts.filter(a=>a.type==="Income").reduce((s,a)=>s+balRange(db,a.id,ms,todayStr()),0);
  const expense=db.accounts.filter(a=>a.type==="Expense").reduce((s,a)=>s+balRange(db,a.id,ms,todayStr()),0);
  const unposted=db.bankTx.filter(t=>!t.posted).length;
  return(
    <div>
      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:24,margin:"0 0 4px"}}>Dashboard</h1>
      <p style={{color:C.inkSoft,fontSize:13.5,margin:"0 0 22px"}}>Aapke khata ka summary, {fmtDate(todayStr())}</p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:14,marginBottom:22}}>
        <StatCard icon={Landmark}    label="Bank Balance"        value={fmtMoney(bankBal)} color={C.ink}/>
        <StatCard icon={TrendingUp}  label="Income (this month)"  value={fmtMoney(income)}  color={C.forest}/>
        <StatCard icon={TrendingDown} label="Expense (this month)" value={fmtMoney(expense)} color={C.rust}/>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
        <div className="khata-card" style={{padding:18}}>
          <div style={{fontWeight:600,fontSize:14,marginBottom:8}}>📄 Bank Statement</div>
          <p style={{fontSize:13,color:C.inkSoft,margin:"0 0 10px"}}>
            {unposted>0?`${unposted} transaction(s) categorize karne baaki hain.`:"Sab transactions post ho chuki hain."}
          </p>
          <button className="khata-btn khata-btn-ghost" onClick={()=>setTab("bankfeed")}>PDF Upload <ChevronRight size={14}/></button>
        </div>
        <div className="khata-card" style={{padding:18}}>
          <div style={{fontWeight:600,fontSize:14,marginBottom:8}}>⚖️ Bank Reconciliation</div>
          <p style={{fontSize:13,color:C.inkSoft,margin:"0 0 10px"}}>Monthly bank statement se accounts match karein.</p>
          <button className="khata-btn khata-btn-ghost" onClick={()=>setTab("recon")}>Reco Karo <ChevronRight size={14}/></button>
        </div>
      </div>
    </div>
  );
}
function StatCard({icon:I,label,value,color}){
  return(
    <div className="khata-card" style={{padding:"16px 18px"}}>
      <div style={{display:"flex",alignItems:"center",gap:8,color:C.inkSoft,fontSize:12,fontWeight:600,textTransform:"uppercase",letterSpacing:".04em",marginBottom:8}}>
        <I size={14}/> {label}
      </div>
      <div className="khata-mono" style={{fontSize:24,fontWeight:600,color}}>{value}</div>
    </div>
  );
}

/* ══ Chart of Accounts ═══════════════════════ */
function ChartOfAccounts({db,addAccount,editAccount,deleteAccount}){
  const [modal,setModal]=useState(null);
  return(
    <div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-end",marginBottom:18}}>
        <div>
          <h1 style={{fontFamily:"'Fraunces',serif",fontSize:24,margin:"0 0 4px"}}>Chart of Accounts</h1>
          <p style={{color:C.inkSoft,fontSize:13.5,margin:0}}>GL accounts banayein aur manage karein</p>
        </div>
        <button className="khata-btn khata-btn-primary" onClick={()=>setModal("new")}><PlusCircle size={15}/> New Account</button>
      </div>
      <div className="khata-card" style={{overflow:"hidden"}}>
        <table className="khata-table">
          <thead><tr><th>Code</th><th>Name</th><th>Type</th><th>Bank</th><th style={{textAlign:"right"}}>Balance</th><th></th></tr></thead>
          <tbody>
            {ACCOUNT_TYPES.flatMap(t=>db.accounts.filter(a=>a.type===t)).map(a=>(
              <tr key={a.id}>
                <td className="khata-mono" style={{color:C.inkSoft}}>{a.code}</td>
                <td style={{fontWeight:500}}>{a.name}</td>
                <td><TypePill type={a.type}/></td>
                <td>{a.isBank&&<span style={{fontSize:10.5,fontWeight:700,color:C.brass,background:C.brassBg,padding:"2px 7px",borderRadius:4}}>BANK</span>}</td>
                <td className="khata-mono" style={{textAlign:"right"}}>{fmtMoney(balAsOf(db,a.id,todayStr()))}</td>
                <td>
                  <div style={{display:"flex",gap:6,justifyContent:"flex-end"}}>
                    <button className="khata-btn khata-btn-ghost" style={{padding:6}} onClick={()=>setModal(a)}><Pencil size={13}/></button>
                    <button className="khata-btn khata-btn-danger" style={{padding:6}} onClick={()=>deleteAccount(a.id)}><Trash2 size={13}/></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {modal&&<AccountModal initial={modal==="new"?null:modal} onClose={()=>setModal(null)}
        onSave={p=>{ modal==="new"?addAccount(p):editAccount(modal.id,p); setModal(null); }}/>}
    </div>
  );
}
function AccountModal({initial,onClose,onSave}){
  const [code,setCode]=useState(initial?.code||"");
  const [name,setName]=useState(initial?.name||"");
  const [type,setType]=useState(initial?.type||"Asset");
  const [isBank,setIsBank]=useState(initial?.isBank||false);
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(28,43,57,0.45)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:50}} onClick={onClose}>
      <div className="khata-card" style={{width:380,padding:22}} onClick={e=>e.stopPropagation()}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
          <div style={{fontWeight:600,fontSize:15.5}}>{initial?"Account Edit Karein":"Naya Account"}</div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:C.inkSoft}}><X size={17}/></button>
        </div>
        <Field label="Code"><input className="khata-input" value={code} onChange={e=>setCode(e.target.value)} placeholder="e.g. 5300"/></Field>
        <Field label="Name"><input className="khata-input" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Travel Expenses"/></Field>
        <Field label="Type">
          <select className="khata-input" value={type} onChange={e=>setType(e.target.value)}>
            {ACCOUNT_TYPES.map(t=><option key={t} value={t}>{t}</option>)}
          </select>
        </Field>
        {type==="Asset"&&(
          <label style={{display:"flex",alignItems:"center",gap:8,fontSize:13,marginBottom:16,color:C.inkSoft}}>
            <input type="checkbox" checked={isBank} onChange={e=>setIsBank(e.target.checked)}/> Yeh Bank Feed account hai
          </label>
        )}
        <div style={{display:"flex",gap:8,marginTop:6}}>
          <button className="khata-btn khata-btn-ghost" style={{flex:1,justifyContent:"center"}} onClick={onClose}>Cancel</button>
          <button className="khata-btn khata-btn-primary" style={{flex:1,justifyContent:"center"}}
            onClick={()=>{ if(!code.trim()||!name.trim()) return; onSave({code:code.trim(),name:name.trim(),type,isBank}); }}>
            <Check size={14}/> Save
          </button>
        </div>
      </div>
    </div>
  );
}

/* ══ New Entry ═══════════════════════════════ */
function NewEntry({db,postManualEntry}){
  const [date,setDate]=useState(todayStr());
  const [desc,setDesc]=useState("");
  const [fromId,setFromId]=useState("");
  const [toId,setToId]=useState("");
  const [amount,setAmount]=useState("");
  function submit(){
    const ok=postManualEntry({date,description:desc.trim(),fromId,toId,amount:parseFloat(amount)});
    if(ok){setDesc("");setAmount("");}
  }
  return(
    <div>
      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:24,margin:"0 0 4px"}}>New Entry</h1>
      <p style={{color:C.inkSoft,fontSize:13.5,margin:"0 0 22px"}}>Do accounts ke beech paisa move karein.</p>
      <div className="khata-card" style={{padding:22,maxWidth:480}}>
        <Field label="Date"><input className="khata-input" type="date" value={date} onChange={e=>setDate(e.target.value)}/></Field>
        <Field label="Description"><input className="khata-input" value={desc} onChange={e=>setDesc(e.target.value)} placeholder="e.g. Office rent paid"/></Field>
        <Field label="Money From (kis account se nikla)">
          <select className="khata-input" value={fromId} onChange={e=>setFromId(e.target.value)}>
            <option value="">Select account</option>
            {db.accounts.map(a=><option key={a.id} value={a.id}>{a.code}·{a.name}</option>)}
          </select>
        </Field>
        <Field label="Money To (kahan gaya)">
          <select className="khata-input" value={toId} onChange={e=>setToId(e.target.value)}>
            <option value="">Select account</option>
            {db.accounts.map(a=><option key={a.id} value={a.id}>{a.code}·{a.name}</option>)}
          </select>
        </Field>
        <Field label="Amount"><input className="khata-input" type="number" min="0" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00"/></Field>
        <button className="khata-btn khata-btn-primary" style={{width:"100%",justifyContent:"center",marginTop:4}} onClick={submit}>
          <ArrowLeftRight size={15}/> Post Entry
        </button>
      </div>
    </div>
  );
}

/* ══ Bank Statement PDF Upload ═══════════════ */
function BankFeed({db,importBankTx,postBankTx,undoEntry,deleteBankStatement,applyRulesManually,permanentDeleteEntry}){
  const [innerTab,setInnerTab]=useState("feed");
  const [catFor,setCatFor]=useState(null);
  const [catVal,setCatVal]=useState("");
  const [parsing,setParsing]=useState(false);
  const [parseLog,setParseLog]=useState("");
  const [deleteModal,setDeleteModal]=useState(null);
  const [confirmTx,setConfirmTx]=useState(null);
  const [stmtType,setStmtType]=useState("auto"); // "auto"|"slice"|"hdfc"|"sbi"|"axis"|"icici"|"kotak"|"paytm"
  const fileRef=useRef();
  const nonBank=db.accounts.filter(a=>!a.isBank);
  const allSorted=db.bankTx.slice().sort((a,b)=>a.date<b.date?1:-1);
  const feedTx=allSorted.filter(t=>!t.posted);
  const postedTx=allSorted.filter(t=>t.posted);
  const statements=db.bankStatements||[];

  function getPrompt(type){
    const base=`You are a bank statement parser. Extract ALL transactions from this PDF bank statement and return ONLY a valid JSON array — no markdown, no explanation, no extra text.

OUTPUT FORMAT (strict):
[{"date":"YYYY-MM-DD","description":"full narration","amount":1234.56,"direction":"in","balance":9999.00}]

RULES:
- "direction" must be exactly "in" (credit/deposit) or "out" (debit/payment/withdrawal)
- Negative amount OR debit column = "out"; positive OR credit column = "in"
- "amount" must be a positive number (absolute value)
- "balance" is the running balance after the transaction; use null if not available
- Convert all date formats to YYYY-MM-DD (e.g. "14 Oct '25" → "2025-10-14", "14/10/2025" → "2025-10-14")
- "description" must be the FULL narration text — do not truncate. Include merchant name, UPI ID, reference text, everything shown.
- Do NOT merge or skip any transaction row
- Do NOT include opening/closing balance summary rows as transactions`;

    const sliceExtra=`

SLICE CREDIT CARD STATEMENT SPECIFIC RULES:
- This is a Slice credit card statement. Transactions appear in a table with columns: Date | Description | Reference No. | Amount | Balance
- The description may span multiple lines — combine all lines into one string
- Amount column: negative value (like -₹390) = "out" (debit/payment); positive value (like ₹1,000) = "in" (credit/refund/payment received)
- Reference number column: IGNORE it (do not include in description)
- "Add Funds" or "Payment" entries = "in"; all purchase/debit entries = "out"
- Remove ₹ symbol and commas from amounts before parsing as numbers`;

    const hdfcExtra=`

HDFC BANK STATEMENT SPECIFIC RULES:
- Columns are usually: Date | Narration | Chq/Ref No | Value Date | Withdrawal (Dr) | Deposit (Cr) | Balance
- If "Withdrawal" column has value → direction = "out"
- If "Deposit" column has value → direction = "in"
- Narration is the full description — include all text
- Date format is usually DD/MM/YY or DD/MM/YYYY`;

    const sbiExtra=`

SBI BANK STATEMENT SPECIFIC RULES:
- Columns: Txn Date | Value Date | Description | Ref No/Cheque No | Debit | Credit | Balance
- Debit column has value → direction = "out"; Credit column → direction = "in"
- Include full description text`;

    const genericExtra=`

ADDITIONAL RULES:
- Look carefully for debit/credit columns — some statements have separate Dr and Cr columns
- If amount has "Dr" suffix or is in debit column → direction = "out"
- If amount has "Cr" suffix or is in credit column → direction = "in"
- Include the complete narration/description without cutting`;

    if(type==="slice") return base+sliceExtra;
    if(type==="hdfc") return base+hdfcExtra;
    if(type==="sbi") return base+sbiExtra;
    return base+genericExtra;
  }

  async function handleFile(e){
    const file=e.target.files[0]; if(!file) return;
    setParsing(true); setParseLog("PDF padh raha hoon…");
    try{
      const b64=await new Promise((res,rej)=>{
        const r=new FileReader();
        r.onload=()=>res(r.result.split(",")[1]);
        r.onerror=()=>rej(new Error("Read failed"));
        r.readAsDataURL(file);
      });
      setParseLog(`AI se transactions extract kar raha hoon (${stmtType==="auto"?"Auto":stmtType.toUpperCase()} mode)…`);
      const resp=await fetch("https://api.anthropic.com/v1/messages",{
        method:"POST",
        headers:{
          "Content-Type":"application/json",
          ...(import.meta.env.VITE_ANTHROPIC_KEY?{"x-api-key":import.meta.env.VITE_ANTHROPIC_KEY}:{})
        },
        body:JSON.stringify({
          model:"claude-sonnet-4-6",
          max_tokens:8000,
          messages:[{role:"user",content:[
            {type:"document",source:{type:"base64",media_type:"application/pdf",data:b64}},
            {type:"text",text:getPrompt(stmtType)}
          ]}]
        })
      });
      const data=await resp.json();
      const raw=data.content?.map(c=>c.text||"").join("").trim();
      let txns=[];
      try{
        const clean=raw.replace(/```json|```/g,"").trim();
        const jsonStart=clean.indexOf("[");
        const jsonEnd=clean.lastIndexOf("]");
        txns=JSON.parse(jsonStart>=0?clean.slice(jsonStart,jsonEnd+1):clean);
      }catch(pe){ setParseLog("Parse error — dobara try karein ya doosra bank type select karein."); setParsing(false); return; }
      const final=txns.filter(t=>t&&t.date).map(t=>({
        id:uid("btx"),
        date:t.date||todayStr(),
        description:(t.description||"Unknown").trim(),
        amount:Math.abs(parseFloat(String(t.amount||0).replace(/[₹,]/g,""))),
        direction:t.direction==="in"?"in":"out",
        balance:t.balance!=null?parseFloat(String(t.balance).replace(/[₹,]/g,"")):null,
      }));
      importBankTx(final, file.name);
      setParseLog(`✓ ${final.length} transactions import ho gayi!`);
    }catch(err){ setParseLog("Error: "+err.message); }
    setParsing(false);
    if(fileRef.current) fileRef.current.value="";
  }

  function TxTable({list, mode}){
    return(
      <div className="khata-card" style={{overflow:"hidden"}}>
        <table className="khata-table">
          <thead>
            <tr>
              <th>Date</th><th>Description</th><th>Statement</th>
              <th style={{textAlign:"right"}}>Amount</th>
              <th style={{textAlign:"right"}}>Bank Bal</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {list.map(t=>{
              const stmt=statements.find(s=>s.id===t.stmtId);
              return(
                <tr key={t.id}>
                  <td style={{color:C.inkSoft}}>{fmtDate(t.date)}</td>
                  <td style={{fontWeight:500}}>{t.description}</td>
                  <td style={{fontSize:11.5,color:C.inkSoft}}>{stmt?stmt.fileName:"—"}</td>
                  <td className="khata-mono" style={{textAlign:"right",color:t.direction==="in"?C.forest:C.rust}}>
                    {t.direction==="in"?"+":"-"}{fmtMoney(t.amount)}
                  </td>
                  <td className="khata-mono" style={{textAlign:"right",color:C.inkSoft}}>
                    {t.balance!=null?fmtMoney(t.balance):"—"}
                  </td>
                  <td>
                    {mode==="posted"?(
                      /* Posted tab: show Undo + Delete */
                      <div style={{display:"flex",alignItems:"center",gap:6}}>
                        <span className="posted-stamp">Posted</span>
                        <button className="khata-btn khata-btn-ghost" style={{padding:"4px 9px",fontSize:12}}
                          onClick={()=>undoEntry(t.jeId)}>
                          <Undo2 size={12}/> Undo
                        </button>
                        <button className="khata-btn khata-btn-danger" style={{padding:"4px 9px",fontSize:12}}
                          onClick={()=>setConfirmTx(t)}>
                          <Trash2 size={12}/> Delete
                        </button>
                      </div>
                    ):catFor===t.id?(
                      /* Feed tab: categorize open */
                      <div style={{display:"flex",gap:6}}>
                        <select className="khata-input" style={{width:180}} value={catVal} onChange={e=>setCatVal(e.target.value)}>
                          <option value="">Category account</option>
                          {nonBank.map(a=><option key={a.id} value={a.id}>{a.code}·{a.name}</option>)}
                        </select>
                        <button className="khata-btn khata-btn-primary" style={{padding:"6px 10px"}} disabled={!catVal}
                          onClick={()=>{ postBankTx(t.id,catVal); setCatFor(null); setCatVal(""); }}>
                          <Check size={13}/>
                        </button>
                        <button className="khata-btn khata-btn-ghost" style={{padding:"6px 8px"}}
                          onClick={()=>{setCatFor(null);setCatVal("");}}>
                          <X size={13}/>
                        </button>
                      </div>
                    ):(
                      /* Feed tab: categorize button + delete */
                      <div style={{display:"flex",alignItems:"center",gap:6}}>
                        <button className="khata-btn khata-btn-ghost" style={{padding:"5px 10px",fontSize:12.5,
                          background:t.suggestedAccountId?C.forestBg:undefined,
                          color:t.suggestedAccountId?C.forest:undefined,
                          border:t.suggestedAccountId?`1px solid ${C.forest}44`:undefined,
                        }} onClick={()=>{setCatFor(t.id);setCatVal(t.suggestedAccountId||"");}}>
                          {t.suggestedAccountId?<><Check size={12}/> Rule matched — Post</>:"Categorize & Post"}
                        </button>
                        <button className="khata-btn khata-btn-danger" style={{padding:"5px 9px",fontSize:12}}
                          onClick={()=>setConfirmTx(t)}>
                          <Trash2 size={12}/>
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list.length===0&&<Empty icon={Upload}
          title={mode==="feed"?"Sab transactions post ho chuki hain":"Koi posted transaction nahi"}
          sub={mode==="feed"?"Naya PDF upload karein":"Bank Feed tab se transactions post karein"}/>}
      </div>
    );
  }

  return(
    <div>
      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:24,margin:"0 0 4px"}}>Bank Statement</h1>
      <p style={{color:C.inkSoft,fontSize:13.5,margin:"0 0 18px"}}>PDF upload karein, categorize karein, post karein.</p>

      {/* Upload bar */}
      <div className="khata-card" style={{padding:16,marginBottom:16}}>
        <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",marginBottom:10}}>
          <div style={{fontSize:12,fontWeight:600,color:C.inkSoft,textTransform:"uppercase",letterSpacing:".04em"}}>
            Bank / Statement Type:
          </div>
          {[["auto","🔍 General"],["slice","Slice"]].map(([v,l])=>(
            <button key={v} className="khata-btn" onClick={()=>setStmtType(v)} style={{
              padding:"5px 12px",fontSize:12.5,
              background:stmtType===v?C.ink:"transparent",
              color:stmtType===v?"#fff":C.inkSoft,
              border:`1px solid ${stmtType===v?C.ink:C.line}`,
            }}>{l}</button>
          ))}
        </div>
        <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>
          <input ref={fileRef} type="file" accept="application/pdf" style={{display:"none"}} onChange={handleFile}/>
          <button className="khata-btn khata-btn-primary" disabled={parsing} onClick={()=>fileRef.current?.click()}>
            {parsing?<Loader2 size={15} className="animate-spin"/>:<Upload size={15}/>}
            {parsing?"Parsing…":"PDF Upload Karein"}
          </button>
          <button className="khata-btn khata-btn-ghost" onClick={applyRulesManually}>
            <RefreshCw size={14}/> Apply Rules
          </button>
          {parseLog&&<span style={{fontSize:13,color:parseLog.startsWith("✓")?C.forest:parseLog.startsWith("Error")||parseLog.startsWith("Parse")?C.rust:C.inkSoft,fontWeight:600}}>{parseLog}</span>}
          <span style={{fontSize:12,color:C.inkSoft,marginLeft:"auto"}}>Negative = Debit · Positive = Credit</span>
        </div>
      </div>

      {/* Uploaded statements list */}
      {statements.length>0&&(
        <div className="khata-card" style={{padding:14,marginBottom:16}}>
          <div style={{fontWeight:600,fontSize:13,marginBottom:10,color:C.inkSoft}}>UPLOADED STATEMENTS</div>
          <div style={{display:"flex",flexDirection:"column",gap:8}}>
            {statements.map(s=>{
              const count=db.bankTx.filter(t=>t.stmtId===s.id).length;
              const postedCount=db.bankTx.filter(t=>t.stmtId===s.id&&t.posted).length;
              return(
                <div key={s.id} style={{display:"flex",alignItems:"center",gap:12,padding:"8px 10px",
                  background:C.paperDeep,borderRadius:8,border:`1px solid ${C.line}`}}>
                  <div style={{fontSize:13,fontWeight:600,flex:1}}>{s.fileName}</div>
                  <div style={{fontSize:12,color:C.inkSoft}}>
                    {new Date(s.uploadedAt).toLocaleDateString("en-IN")} · {count} txns · {postedCount} posted
                  </div>
                  <button className="khata-btn khata-btn-danger" style={{padding:"5px 10px",fontSize:12}}
                    onClick={()=>setDeleteModal(s)}>
                    <Trash2 size={12}/> Delete
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Inner tabs */}
      <div style={{display:"flex",gap:0,marginBottom:0,borderBottom:`2px solid ${C.line}`}}>
        {[["feed",`Bank Feed (${feedTx.length} pending)`],["posted",`Posted Transactions (${postedTx.length})`]].map(([k,l])=>(
          <button key={k} onClick={()=>setInnerTab(k)} style={{
            padding:"9px 18px",fontSize:13.5,fontWeight:600,border:"none",cursor:"pointer",fontFamily:"inherit",
            background:"transparent",
            color:innerTab===k?C.brass:C.inkSoft,
            borderBottom:innerTab===k?`2px solid ${C.brass}`:"2px solid transparent",
            marginBottom:"-2px",
          }}>{l}</button>
        ))}
      </div>
      <div style={{marginTop:0}}>
        {innerTab==="feed"&&<TxTable list={feedTx} mode="feed"/>}
        {innerTab==="posted"&&<TxTable list={postedTx} mode="posted"/>}
      </div>

      {/* Permanent delete confirm modal (from Posted tab) */}
      {confirmTx&&(
        <div style={{position:"fixed",inset:0,background:"rgba(28,43,57,0.55)",display:"flex",
          alignItems:"center",justifyContent:"center",zIndex:60}} onClick={()=>setConfirmTx(null)}>
          <div className="khata-card" style={{width:420,padding:26}} onClick={e=>e.stopPropagation()}>
            <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:16}}>
              <div style={{width:38,height:38,borderRadius:8,background:C.rustBg,display:"flex",
                alignItems:"center",justifyContent:"center",flexShrink:0}}>
                <Trash2 size={18} color={C.rust}/>
              </div>
              <div style={{fontWeight:700,fontSize:16}}>Permanently Delete?</div>
            </div>
            <div style={{background:C.paperDeep,border:`1px solid ${C.line}`,borderRadius:8,
              padding:"12px 14px",marginBottom:16}}>
              <div style={{fontWeight:600,fontSize:13.5,marginBottom:3}}>{confirmTx.description}</div>
              <div style={{fontSize:13,color:C.inkSoft}}>
                {fmtDate(confirmTx.date)} · {confirmTx.direction==="in"?"+":"-"}{fmtMoney(confirmTx.amount)}
              </div>
            </div>
            <p style={{fontSize:13.5,color:C.rust,fontWeight:600,margin:"0 0 6px"}}>
              ⚠ Yeh action permanent hai — undo nahi ho sakta.
            </p>
            <p style={{fontSize:13,color:C.inkSoft,margin:"0 0 20px"}}>
              GL, Balance Sheet aur P&L sab jagah se yeh entry hatt jayegi. Transaction bank feed se bhi delete ho jayega.
            </p>
            <div style={{display:"flex",gap:10}}>
              <button className="khata-btn khata-btn-ghost" style={{flex:1,justifyContent:"center"}}
                onClick={()=>setConfirmTx(null)}>
                Cancel
              </button>
              <button style={{flex:1,justifyContent:"center",display:"flex",alignItems:"center",gap:6,
                padding:"9px 14px",borderRadius:7,fontSize:13.5,fontWeight:700,cursor:"pointer",
                border:"none",background:C.rust,color:"#fff",fontFamily:"inherit"}}
                onClick={()=>{
                  if(confirmTx.jeId){
                    // posted: delete the JE + bankTx entry
                    permanentDeleteEntry(confirmTx.jeId);
                  } else {
                    // unposted: just remove from bankTx
                    permanentDeleteEntry(null, confirmTx.id);
                  }
                  setConfirmTx(null);
                }}>
                <Trash2 size={14}/> Haan, Delete Karo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete modal */}
      {deleteModal&&(
        <div style={{position:"fixed",inset:0,background:"rgba(28,43,57,0.5)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:60}}
          onClick={()=>setDeleteModal(null)}>
          <div className="khata-card" style={{width:400,padding:24}} onClick={e=>e.stopPropagation()}>
            <div style={{fontWeight:700,fontSize:16,marginBottom:8}}>Statement Delete Karein?</div>
            <p style={{fontSize:13.5,color:C.inkSoft,marginBottom:20}}>
              <strong>"{deleteModal.fileName}"</strong> — {db.bankTx.filter(t=>t.stmtId===deleteModal.id).length} transactions hain,
              {" "}{db.bankTx.filter(t=>t.stmtId===deleteModal.id&&t.posted).length} post hui hain.
            </p>
            <div style={{display:"flex",flexDirection:"column",gap:10}}>
              <button className="khata-btn khata-btn-ghost" style={{justifyContent:"flex-start",padding:"10px 14px"}}
                onClick={()=>{ deleteBankStatement(deleteModal.id,false); setDeleteModal(null); }}>
                <Trash2 size={14}/> Sirf statement delete karo (posted entries rahein)
              </button>
              <button className="khata-btn" style={{background:C.rustBg,color:C.rust,justifyContent:"flex-start",padding:"10px 14px",border:`1px solid ${C.rust}33`}}
                onClick={()=>{ deleteBankStatement(deleteModal.id,true); setDeleteModal(null); }}>
                <Trash2 size={14}/> Statement + sari linked JE entries bhi delete karo
              </button>
              <button className="khata-btn khata-btn-ghost" style={{justifyContent:"center"}} onClick={()=>setDeleteModal(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ══ Bank Rules ══════════════════════════════ */
function BankRules({db, addRule, editRule, deleteRule, applyRulesManually}){
  const [modal, setModal] = useState(null);
  const rules = db.bankRules || [];

  function matchCount(rule){
    const kws = rule.keywords || [];
    return db.bankTx.filter(t=>
      !t.posted &&
      kws.some(kw=> kw.trim() && t.description.toLowerCase().includes(kw.trim().toLowerCase()))
    ).length;
  }

  return(
    <div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-end",marginBottom:18}}>
        <div>
          <h1 style={{fontFamily:"'Fraunces',serif",fontSize:24,margin:"0 0 4px"}}>Bank Rules</h1>
          <p style={{color:C.inkSoft,fontSize:13.5,margin:0}}>Keyword rules — matching transactions auto-categorize ho jaati hain.</p>
        </div>
        <div style={{display:"flex",gap:8}}>
          <button className="khata-btn khata-btn-ghost" onClick={applyRulesManually}><RefreshCw size={14}/> Apply All Rules</button>
          <button className="khata-btn khata-btn-primary" onClick={()=>setModal("new")}><PlusCircle size={15}/> New Rule</button>
        </div>
      </div>

      {rules.length===0 ? (
        <div className="khata-card" style={{padding:40,textAlign:"center"}}>
          <ListChecks size={28} style={{margin:"0 auto 12px",opacity:0.35}}/>
          <div style={{fontWeight:600,fontSize:15,marginBottom:6}}>Koi rule nahi hai</div>
          <p style={{fontSize:13,color:C.inkSoft,margin:"0 0 16px"}}>
            "New Rule" se banayein — jaise "Zomato" → Food Expense, "salary" → Sales Income.
          </p>
          <button className="khata-btn khata-btn-primary" style={{margin:"0 auto"}} onClick={()=>setModal("new")}>
            <PlusCircle size={14}/> Pehla Rule Banayein
          </button>
        </div>
      ) : (
        <div className="khata-card" style={{overflow:"hidden"}}>
          <table className="khata-table">
            <thead><tr><th>Rule Name</th><th>Keywords</th><th>Post To Account</th><th>Matches Now</th><th></th></tr></thead>
            <tbody>
              {rules.map(r=>{
                const acc=db.accounts.find(a=>a.id===r.accountId);
                const mc=matchCount(r);
                return(
                  <tr key={r.id}>
                    <td style={{fontWeight:600}}>{r.name}</td>
                    <td>
                      <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>
                        {(r.keywords||[]).map((kw,i)=>(
                          <span key={i} style={{fontSize:12,background:C.brassBg,color:C.brass,
                            padding:"2px 8px",borderRadius:20,fontWeight:600}}>{kw}</span>
                        ))}
                      </div>
                    </td>
                    <td>
                      {acc
                        ? <span style={{fontSize:13}}><span className="khata-mono" style={{color:C.inkSoft}}>{acc.code}</span> · {acc.name}</span>
                        : <span style={{color:C.rust,fontSize:13}}>Account deleted</span>}
                    </td>
                    <td>
                      <span style={{fontWeight:600,color:mc>0?C.forest:C.inkSoft,fontSize:13}}>
                        {mc} transaction{mc!==1?"s":""}
                      </span>
                    </td>
                    <td>
                      <div style={{display:"flex",gap:6,justifyContent:"flex-end"}}>
                        <button className="khata-btn khata-btn-ghost" style={{padding:6}} onClick={()=>setModal(r)}><Pencil size={13}/></button>
                        <button className="khata-btn khata-btn-danger" style={{padding:6}}
                          onClick={()=>{ deleteRule(r.id); }}><Trash2 size={13}/></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {modal&&<RuleModal initial={modal==="new"?null:modal} accounts={db.accounts} onClose={()=>setModal(null)}
        onSave={p=>{ modal==="new"?addRule(p):editRule(modal.id,p); setModal(null); }}/>}
    </div>
  );
}

function RuleModal({initial,accounts,onClose,onSave}){
  const [name,setName]=useState(initial?.name||"");
  const [kwInput,setKwInput]=useState("");
  const [keywords,setKeywords]=useState(initial?.keywords||[]);
  const [accountId,setAccountId]=useState(initial?.accountId||"");

  function addKw(){ const v=kwInput.trim(); if(v&&!keywords.includes(v)){setKeywords([...keywords,v]);setKwInput("");} }
  function removeKw(kw){ setKeywords(keywords.filter(k=>k!==kw)); }

  return(
    <div style={{position:"fixed",inset:0,background:"rgba(28,43,57,0.45)",display:"flex",
      alignItems:"center",justifyContent:"center",zIndex:50}} onClick={onClose}>
      <div className="khata-card" style={{width:440,padding:24}} onClick={e=>e.stopPropagation()}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:18}}>
          <div style={{fontWeight:700,fontSize:16}}>{initial?"Rule Edit":"Naya Bank Rule"}</div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:C.inkSoft}}><X size={17}/></button>
        </div>
        <Field label="Rule Ka Naam">
          <input className="khata-input" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Zomato Food, Monthly Rent"/>
        </Field>
        <Field label="Keywords (description me search hoga, case-insensitive)">
          <div style={{display:"flex",gap:6,marginBottom:8}}>
            <input className="khata-input" value={kwInput} placeholder="e.g. ZOMATO ya HDFC NEFT"
              onChange={e=>setKwInput(e.target.value)}
              onKeyDown={e=>{ if(e.key==="Enter"){e.preventDefault();addKw();} }}/>
            <button className="khata-btn khata-btn-ghost" style={{flexShrink:0}} onClick={addKw}><PlusCircle size={14}/> Add</button>
          </div>
          {keywords.length>0&&(
            <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:6}}>
              {keywords.map((kw,i)=>(
                <span key={i} style={{display:"inline-flex",alignItems:"center",gap:4,fontSize:12.5,
                  background:C.brassBg,color:C.brass,padding:"3px 10px",borderRadius:20,fontWeight:600}}>
                  {kw}
                  <button onClick={()=>removeKw(kw)} style={{background:"none",border:"none",cursor:"pointer",
                    color:C.brass,padding:0,display:"flex",alignItems:"center"}}><X size={11}/></button>
                </span>
              ))}
            </div>
          )}
          <div style={{fontSize:11.5,color:C.inkSoft}}>Enter ya "Add" — ek transaction me koi bhi keyword mile to rule match hoga.</div>
        </Field>
        <Field label="GL Account (Yahan post ho)">
          <select className="khata-input" value={accountId} onChange={e=>setAccountId(e.target.value)}>
            <option value="">— Account select karein —</option>
            {ACCOUNT_TYPES.flatMap(type=>
              accounts.filter(a=>a.type===type&&!a.isBank).map(a=>(
                <option key={a.id} value={a.id}>{a.code} · {a.name} ({type})</option>
              ))
            )}
          </select>
        </Field>
        <div style={{display:"flex",gap:8,marginTop:8}}>
          <button className="khata-btn khata-btn-ghost" style={{flex:1,justifyContent:"center"}} onClick={onClose}>Cancel</button>
          <button className="khata-btn khata-btn-primary" style={{flex:1,justifyContent:"center"}}
            onClick={()=>{ if(!name.trim()||keywords.length===0||!accountId) return; onSave({name:name.trim(),keywords,accountId}); }}>
            <Check size={14}/> Save Rule
          </button>
        </div>
      </div>
    </div>
  );
}

/* ══ Bank Reconciliation (QBO-style) ════════ */
function BankReco({db,saveReco}){
  const bank=db.accounts.find(a=>a.isBank);
  const [month,setMonth]=useState(todayStr().slice(0,7));
  const saved=db.recoMonths?.[month]||{};

  // opening/closing balance from statement
  const [openingBal,setOpeningBal]=useState(saved.openingBal!=null?String(saved.openingBal):"");
  const [closingBal,setClosingBal]=useState(saved.closingBal!=null?String(saved.closingBal):"");

  // which bankTx ids are "cleared" (checked)
  const [cleared,setCleared]=useState(()=>new Set(saved.cleared||[]));

  // when month changes, reload saved state
  function changeMonth(m){
    setMonth(m);
    const s=db.recoMonths?.[m]||{};
    setOpeningBal(s.openingBal!=null?String(s.openingBal):"");
    setClosingBal(s.closingBal!=null?String(s.closingBal):"");
    setCleared(new Set(s.cleared||[]));
  }

  function toggleCleared(id){
    setCleared(prev=>{
      const next=new Set(prev);
      next.has(id)?next.delete(id):next.add(id);
      return next;
    });
  }

  // all posted txns for this bank account
  const mFrom=month+"-01";
  const mTo=month+"-31";
  const allPosted=db.bankTx.filter(t=>t.posted&&!db.entries.find(e=>e.id===t.jeId)?.reversed);

  // split into payments (out) and deposits (in)
  const payments=allPosted.filter(t=>t.direction==="out").sort((a,b)=>a.date<b.date?-1:1);
  const deposits=allPosted.filter(t=>t.direction==="in").sort((a,b)=>a.date<b.date?-1:1);

  // cleared totals
  const clearedPayments=payments.filter(t=>cleared.has(t.id));
  const clearedDeposits=deposits.filter(t=>cleared.has(t.id));
  const clearedPayTotal=clearedPayments.reduce((s,t)=>s+t.amount,0);
  const clearedDepTotal=clearedDeposits.reduce((s,t)=>s+t.amount,0);

  const openingNum=parseFloat(openingBal)||0;
  const closingNum=parseFloat(closingBal)||0;

  // cleared balance = opening + cleared deposits - cleared payments
  const clearedBal=openingNum+clearedDepTotal-clearedPayTotal;
  const diff=closingNum-clearedBal;
  const reconciled=closingBal!==""&&Math.abs(diff)<0.01;

  function doFinish(){
    saveReco(month,{
      openingBal:openingNum, closingBal:closingNum,
      cleared:[...cleared], savedAt:new Date().toISOString(), reconciled
    });
  }

  return(
    <div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-end",marginBottom:18}}>
        <div>
          <h1 style={{fontFamily:"'Fraunces',serif",fontSize:24,margin:"0 0 4px"}}>Bank Reconciliation</h1>
          <p style={{color:C.inkSoft,fontSize:13.5,margin:0}}>Transactions clear karein jab tak difference zero na ho jaye.</p>
        </div>
        <input className="khata-input" type="month" value={month} style={{width:160}}
          onChange={e=>changeMonth(e.target.value)}/>
      </div>

      {/* QBO-style top summary bar */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:10,marginBottom:18}}>
        {[
          ["Statement Opening Balance","",openingBal,setOpeningBal,C.ink,true],
          ["Statement Closing Balance","",closingBal,setClosingBal,C.ink,true],
          ["Cleared Balance","",fmtMoney(clearedBal),null,C.ink,false],
          ["Difference","",fmtMoney(diff),null,reconciled?C.forest:diff!==0&&closingBal?C.rust:C.ink,false],
        ].map(([label,,val,setter,color,editable])=>(
          <div key={label} className="khata-card" style={{padding:"12px 14px"}}>
            <div style={{fontSize:11,fontWeight:600,color:C.inkSoft,textTransform:"uppercase",
              letterSpacing:".04em",marginBottom:6}}>{label}</div>
            {editable?(
              <input className="khata-input" type="number" step="0.01" value={val}
                onChange={e=>setter(e.target.value)} placeholder="0.00"
                style={{fontFamily:"'IBM Plex Mono',monospace",fontWeight:700,fontSize:16,
                  border:"none",padding:0,background:"transparent",color}}/>
            ):(
              <div className="khata-mono" style={{fontSize:18,fontWeight:700,color}}>{val}</div>
            )}
          </div>
        ))}
      </div>

      {/* Reconciled banner */}
      {reconciled&&(
        <div style={{background:C.forestBg,border:`1px solid ${C.forest}44`,borderRadius:10,
          padding:"12px 18px",marginBottom:14,display:"flex",alignItems:"center",gap:10}}>
          <CheckCircle2 size={18} color={C.forest}/>
          <span style={{fontWeight:700,color:C.forest,fontSize:14}}>
            Reconciled! Difference ₹0.00 hai — "Finish Reconciliation" dabao.
          </span>
        </div>
      )}
      {!reconciled&&closingBal&&(
        <div style={{background:C.rustBg,border:`1px solid ${C.rust}33`,borderRadius:10,
          padding:"10px 18px",marginBottom:14,display:"flex",alignItems:"center",gap:10}}>
          <AlertCircle size={16} color={C.rust}/>
          <span style={{fontWeight:600,color:C.rust,fontSize:13}}>
            {fmtMoney(Math.abs(diff))} ka difference baaki hai — transactions clear karte rahein.
          </span>
        </div>
      )}

      {/* Two-column: Payments + Deposits */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14,marginBottom:16}}>

        {/* Payments (out) */}
        <div className="khata-card" style={{overflow:"hidden"}}>
          <div style={{padding:"12px 14px",borderBottom:`1px solid ${C.line}`,display:"flex",
            justifyContent:"space-between",alignItems:"center"}}>
            <div style={{fontWeight:700,fontSize:13.5}}>💸 Payments (Debit)</div>
            <div style={{fontSize:12,color:C.inkSoft}}>
              {clearedPayments.length}/{payments.length} cleared · {fmtMoney(clearedPayTotal)}
            </div>
          </div>
          <div style={{maxHeight:320,overflowY:"auto"}}>
            <table className="khata-table">
              <thead><tr><th style={{width:32}}></th><th>Date</th><th>Description</th><th style={{textAlign:"right"}}>Amount</th></tr></thead>
              <tbody>
                {payments.map(t=>(
                  <tr key={t.id} style={{background:cleared.has(t.id)?C.forestBg+"55":undefined,
                    cursor:"pointer"}} onClick={()=>toggleCleared(t.id)}>
                    <td>
                      <input type="checkbox" checked={cleared.has(t.id)} onChange={()=>toggleCleared(t.id)}
                        style={{accentColor:C.forest,width:15,height:15,cursor:"pointer"}}/>
                    </td>
                    <td style={{color:C.inkSoft,whiteSpace:"nowrap"}}>{fmtDate(t.date)}</td>
                    <td style={{fontSize:12.5,fontWeight:cleared.has(t.id)?600:400}}>{t.description}</td>
                    <td className="khata-mono" style={{textAlign:"right",color:C.rust}}>{fmtMoney(t.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {payments.length===0&&<Empty icon={ArrowLeftRight} title="Koi payment nahi" sub="Bank Statement se transactions post karein"/>}
          </div>
        </div>

        {/* Deposits (in) */}
        <div className="khata-card" style={{overflow:"hidden"}}>
          <div style={{padding:"12px 14px",borderBottom:`1px solid ${C.line}`,display:"flex",
            justifyContent:"space-between",alignItems:"center"}}>
            <div style={{fontWeight:700,fontSize:13.5}}>💰 Deposits (Credit)</div>
            <div style={{fontSize:12,color:C.inkSoft}}>
              {clearedDeposits.length}/{deposits.length} cleared · {fmtMoney(clearedDepTotal)}
            </div>
          </div>
          <div style={{maxHeight:320,overflowY:"auto"}}>
            <table className="khata-table">
              <thead><tr><th style={{width:32}}></th><th>Date</th><th>Description</th><th style={{textAlign:"right"}}>Amount</th></tr></thead>
              <tbody>
                {deposits.map(t=>(
                  <tr key={t.id} style={{background:cleared.has(t.id)?C.forestBg+"55":undefined,
                    cursor:"pointer"}} onClick={()=>toggleCleared(t.id)}>
                    <td>
                      <input type="checkbox" checked={cleared.has(t.id)} onChange={()=>toggleCleared(t.id)}
                        style={{accentColor:C.forest,width:15,height:15,cursor:"pointer"}}/>
                    </td>
                    <td style={{color:C.inkSoft,whiteSpace:"nowrap"}}>{fmtDate(t.date)}</td>
                    <td style={{fontSize:12.5,fontWeight:cleared.has(t.id)?600:400}}>{t.description}</td>
                    <td className="khata-mono" style={{textAlign:"right",color:C.forest}}>{fmtMoney(t.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {deposits.length===0&&<Empty icon={ArrowLeftRight} title="Koi deposit nahi" sub="Bank Statement se transactions post karein"/>}
          </div>
        </div>
      </div>

      {/* Finish button */}
      <div style={{display:"flex",justifyContent:"flex-end",gap:10}}>
        <button className="khata-btn khata-btn-ghost" onClick={()=>setCleared(new Set())}>
          Clear All
        </button>
        <button className="khata-btn" style={{
          background:reconciled?C.forest:C.inkSoft,color:"#fff",
          opacity:reconciled?1:0.6,cursor:reconciled?"pointer":"not-allowed"}}
          onClick={()=>{ if(reconciled) doFinish(); }}>
          <Check size={14}/> Finish Reconciliation
        </button>
      </div>

      {saved.savedAt&&(
        <div style={{marginTop:14,fontSize:12.5,color:C.inkSoft,textAlign:"right"}}>
          Last reconciled: {new Date(saved.savedAt).toLocaleDateString("en-IN")}
          {saved.reconciled&&<span style={{color:C.forest,fontWeight:600}}> ✓</span>}
        </div>
      )}
    </div>
  );
}

/* ══ Transactions ════════════════════════════ */
function Transactions({db,undoEntry,permanentDeleteEntry}){
  const [confirmId,setConfirmId]=useState(null);
  const sorted=db.entries.slice().sort((a,b)=>a.date<b.date?1:-1);
  const confirmEntry=confirmId?db.entries.find(e=>e.id===confirmId):null;
  const {amount:confirmAmt}=confirmEntry?getFromTo(confirmEntry):{amount:0};

  return(
    <div>
      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:24,margin:"0 0 4px"}}>Transactions</h1>
      <p style={{color:C.inkSoft,fontSize:13.5,margin:"0 0 22px"}}>Sab posted transactions — undo ya permanently delete karein.</p>
      <div className="khata-card" style={{overflow:"hidden"}}>
        <table className="khata-table">
          <thead>
            <tr><th>Date</th><th>Description</th><th>From</th><th>To</th><th style={{textAlign:"right"}}>Amount</th><th>Source</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            {sorted.map(e=>{
              const {fromId,toId,amount}=getFromTo(e);
              return(
                <tr key={e.id} style={{opacity:e.reversed?0.45:1}}>
                  <td style={{color:C.inkSoft}}>{fmtDate(e.date)}</td>
                  <td style={{fontWeight:500,textDecoration:e.reversed?"line-through":"none"}}>{e.description}</td>
                  <td style={{fontSize:12.5,color:C.inkSoft}}>{accLabel(db.accounts,fromId)}</td>
                  <td style={{fontSize:12.5,color:C.inkSoft}}>{accLabel(db.accounts,toId)}</td>
                  <td className="khata-mono" style={{textAlign:"right"}}>{fmtMoney(amount)}</td>
                  <td><SrcPill s={e.source}/></td>
                  <td>
                    {e.reversed
                      ?<span style={{fontSize:11.5,color:C.rust,fontWeight:600}}>Reversed</span>
                      :e.reversalOf
                        ?<span style={{fontSize:11.5,color:C.brass,fontWeight:600}}>Reversal</span>
                        :<span style={{fontSize:11.5,color:C.forest,fontWeight:600}}>Active</span>}
                  </td>
                  <td>
                    <div style={{display:"flex",gap:6,justifyContent:"flex-end"}}>
                      {!e.reversed&&!e.reversalOf&&(
                        <button className="khata-btn khata-btn-ghost" style={{padding:"4px 9px",fontSize:12}}
                          onClick={()=>undoEntry(e.id)}>
                          <Undo2 size={12}/> Undo
                        </button>
                      )}
                      <button className="khata-btn khata-btn-danger" style={{padding:"4px 9px",fontSize:12}}
                        onClick={()=>setConfirmId(e.id)}>
                        <Trash2 size={12}/> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {sorted.length===0&&<Empty icon={ListChecks} title="Koi transaction nahi" sub="New Entry ya Bank Statement se shuru karein"/>}
      </div>

      {confirmEntry&&(
        <div style={{position:"fixed",inset:0,background:"rgba(28,43,57,0.55)",display:"flex",
          alignItems:"center",justifyContent:"center",zIndex:60}} onClick={()=>setConfirmId(null)}>
          <div className="khata-card" style={{width:420,padding:26}} onClick={e=>e.stopPropagation()}>
            <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:16}}>
              <div style={{width:38,height:38,borderRadius:8,background:C.rustBg,display:"flex",
                alignItems:"center",justifyContent:"center",flexShrink:0}}>
                <Trash2 size={18} color={C.rust}/>
              </div>
              <div style={{fontWeight:700,fontSize:16}}>Permanently Delete?</div>
            </div>
            <div style={{background:C.paperDeep,border:`1px solid ${C.line}`,borderRadius:8,
              padding:"12px 14px",marginBottom:16}}>
              <div style={{fontWeight:600,fontSize:13.5,marginBottom:3}}>{confirmEntry.description}</div>
              <div style={{fontSize:13,color:C.inkSoft}}>{fmtDate(confirmEntry.date)} · {fmtMoney(confirmAmt)}</div>
            </div>
            <p style={{fontSize:13.5,color:C.rust,fontWeight:600,margin:"0 0 6px"}}>
              ⚠ Yeh action permanent hai — undo nahi ho sakta.
            </p>
            <p style={{fontSize:13,color:C.inkSoft,margin:"0 0 22px"}}>
              Is entry se linked koi bhi reversal bhi delete hogi. Balance Sheet aur P&L turant update ho jayenge.
            </p>
            <div style={{display:"flex",gap:10}}>
              <button className="khata-btn khata-btn-ghost" style={{flex:1,justifyContent:"center"}}
                onClick={()=>setConfirmId(null)}>
                Cancel — Wapas Jao
              </button>
              <button style={{flex:1,justifyContent:"center",display:"flex",alignItems:"center",gap:6,
                padding:"9px 14px",borderRadius:7,fontSize:13.5,fontWeight:700,cursor:"pointer",
                border:"none",background:C.rust,color:"#fff",fontFamily:"inherit"}}
                onClick={()=>{ permanentDeleteEntry(confirmId); setConfirmId(null); }}>
                <Trash2 size={14}/> Haan, Delete Karo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
function SrcPill({s}){
  const m={manual:[C.ink,"Manual"],bankfeed:[C.brass,"Statement"],reversal:[C.rust,"Reversal"]};
  const [col,lbl]=m[s]||[C.inkSoft,"—"];
  return <span style={{fontSize:11,fontWeight:600,color:col,background:col+"14",padding:"3px 8px",borderRadius:20}}>{lbl}</span>;
}


/* ══ Reports ════════════════════════════════ */
function Reports({db}){
  const [sub,setSub]=useState("gl");
  return(
    <div>
      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:24,margin:"0 0 4px"}}>Reports</h1>
      <p style={{color:C.inkSoft,fontSize:13.5,margin:"0 0 18px"}}>General Ledger, Balance Sheet aur P&L</p>
      <div style={{display:"flex",gap:6,marginBottom:18}}>
        {[["gl","General Ledger"],["bs","Balance Sheet"],["pl","Profit & Loss"]].map(([k,l])=>(
          <button key={k} className="khata-btn"
            style={{background:sub===k?C.ink:"transparent",color:sub===k?"#fff":C.ink,border:`1px solid ${sub===k?C.ink:C.line}`}}
            onClick={()=>setSub(k)}>{l}</button>
        ))}
      </div>
      {sub==="gl"&&<GLReport db={db}/>}
      {sub==="bs"&&<BSReport db={db}/>}
      {sub==="pl"&&<PLReport db={db}/>}
    </div>
  );
}

function GLReport({db}){
  const [accId,setAccId]=useState(db.accounts[0]?.id||"");
  const [allTime,setAllTime]=useState(true);
  const [from,setFrom]=useState(todayStr().slice(0,8)+"01");
  const [to,setTo]=useState(todayStr());
  const [view,setView]=useState("active"); // "active" | "deleted" | "all"
  const acc=db.accounts.find(a=>a.id===accId);
  const eFrom=allTime?null:from; const eTo=allTime?todayStr():to;
  const opening=eFrom?balAsOf(db,accId,dayBefore(eFrom)):0;

  // Build all rows first (for running balance calculation on active entries)
  let run=opening;
  const allRows=db.entries
    .filter(e=>e.lines.some(l=>l.accountId===accId))
    .filter(e=>!eTo||e.date<=eTo)
    .filter(e=>!eFrom||e.date>=eFrom)
    .sort((a,b)=>a.date<b.date?-1:1)
    .map(e=>{
      const line=e.lines.find(l=>l.accountId===accId);
      const signed=acc?lineSign(acc,line):0;
      // only active entries affect running balance
      if(!e.reversed) run+=signed;
      const other=e.lines.find(l=>l.accountId!==accId);
      return{id:e.id,date:e.date,desc:e.description,
        other:other?accLabel(db.accounts,other.accountId):"—",
        signed,run:e.reversed?null:run,
        rev:e.reversed,isRev:!!e.reversalOf};
    });

  // Apply view filter
  const rows = view==="active"
    ? allRows.filter(r=>!r.rev&&!r.isRev)
    : view==="deleted"
    ? allRows.filter(r=>r.rev||r.isRev)
    : allRows;

  // Recalculate running balance for filtered active view
  let runActive=opening;
  const rowsWithBalance=rows.map(r=>{
    if(view==="active"){
      runActive+=r.signed;
      return {...r, displayRun:runActive};
    }
    return {...r, displayRun:r.run};
  });

  return(
    <div>
      <div className="khata-card" style={{padding:16,marginBottom:16,display:"flex",gap:14,alignItems:"flex-end",flexWrap:"wrap"}}>
        <Field label="Account">
          <select className="khata-input" style={{width:240}} value={accId} onChange={e=>setAccId(e.target.value)}>
            {db.accounts.map(a=><option key={a.id} value={a.id}>{a.code}·{a.name}</option>)}
          </select>
        </Field>
        <label style={{display:"flex",alignItems:"center",gap:7,fontSize:13,marginBottom:12,color:C.inkSoft}}>
          <input type="checkbox" checked={allTime} onChange={e=>setAllTime(e.target.checked)}/> All Time
        </label>
        {!allTime&&<>
          <Field label="From"><input className="khata-input" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></Field>
          <Field label="To"><input className="khata-input" type="date" value={to} onChange={e=>setTo(e.target.value)}/></Field>
        </>}
      </div>

      {/* View toggle */}
      <div style={{display:"flex",gap:6,marginBottom:14}}>
        {[["active","✓ Sirf Posted (Active)"],["deleted","🗑 Sirf Deleted/Reversed"],["all","Sab Entries"]].map(([k,l])=>(
          <button key={k} className="khata-btn" onClick={()=>setView(k)} style={{
            fontSize:12.5,
            background:view===k?C.ink:"transparent",
            color:view===k?"#fff":C.inkSoft,
            border:`1px solid ${view===k?C.ink:C.line}`,
          }}>{l}</button>
        ))}
      </div>

      <div className="khata-card" style={{overflow:"hidden"}}>
        <table className="khata-table">
          <thead>
            <tr><th>Date</th><th>Description</th><th>Related Account</th><th style={{textAlign:"right"}}>Amount</th><th style={{textAlign:"right"}}>Balance</th></tr>
          </thead>
          <tbody>
            {view==="active"&&!allTime&&(
              <tr>
                <td colSpan={4} style={{fontWeight:600,color:C.inkSoft}}>Opening Balance</td>
                <td className="khata-mono" style={{textAlign:"right",fontWeight:600}}>{fmtMoney(opening)}</td>
              </tr>
            )}
            {rowsWithBalance.map(r=>(
              <tr key={r.id} style={{opacity:r.rev||r.isRev?0.45:1,
                background:r.rev||r.isRev?C.rustBg+"66":undefined}}>
                <td style={{color:C.inkSoft}}>{fmtDate(r.date)}</td>
                <td style={{fontWeight:500,textDecoration:r.rev?"line-through":"none"}}>
                  {r.isRev?"↺ ":""}{r.desc}
                  {(r.rev||r.isRev)&&<span style={{fontSize:10.5,fontWeight:700,color:C.rust,
                    background:C.rustBg,padding:"1px 6px",borderRadius:4,marginLeft:8}}>
                    {r.rev?"REVERSED":"REVERSAL"}
                  </span>}
                </td>
                <td style={{fontSize:12.5,color:C.inkSoft}}>{r.other}</td>
                <td className="khata-mono" style={{textAlign:"right",color:r.signed<0?C.rust:C.forest}}>
                  {r.signed>=0?"+":""}{fmtMoney(r.signed)}
                </td>
                <td className="khata-mono" style={{textAlign:"right",fontWeight:600}}>
                  {r.displayRun!=null?fmtMoney(r.displayRun):"—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rowsWithBalance.length===0&&(
          <Empty icon={BookOpen}
            title={view==="deleted"?"Koi deleted entry nahi":"Is period me koi entry nahi"}
            sub={view==="deleted"?"Koi bhi entry delete ya reverse nahi hui":"Transactions post karein"}/>
        )}
      </div>
    </div>
  );
}

function BSReport({db}){
  const [asOf,setAsOf]=useState(todayStr());
  const assets=db.accounts.filter(a=>a.type==="Asset");
  const liab=db.accounts.filter(a=>a.type==="Liability");
  const eq=db.accounts.filter(a=>a.type==="Equity");
  const netInc=db.accounts.filter(a=>a.type==="Income").reduce((s,a)=>s+balAsOf(db,a.id,asOf),0)
              -db.accounts.filter(a=>a.type==="Expense").reduce((s,a)=>s+balAsOf(db,a.id,asOf),0);
  const aTotal=assets.reduce((s,a)=>s+balAsOf(db,a.id,asOf),0);
  const lTotal=liab.reduce((s,a)=>s+balAsOf(db,a.id,asOf),0);
  const eTotal=eq.reduce((s,a)=>s+balAsOf(db,a.id,asOf),0)+netInc;
  return(
    <div>
      <div className="khata-card" style={{padding:16,marginBottom:16}}>
        <Field label="As of Date"><input className="khata-input" type="date" value={asOf} style={{width:180}} onChange={e=>setAsOf(e.target.value)}/></Field>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
        <BSBlock title="Assets" rows={assets} db={db} asOf={asOf} total={aTotal} tc={C.ink}/>
        <div style={{display:"flex",flexDirection:"column",gap:14}}>
          <BSBlock title="Liabilities" rows={liab} db={db} asOf={asOf} total={lTotal} tc={C.rust}/>
          <BSBlock title="Equity" rows={eq} db={db} asOf={asOf} total={eTotal} tc={C.brass} extra={{label:"Current Earnings",value:netInc}}/>
        </div>
      </div>
      <div className="khata-card" style={{padding:14,marginTop:14,display:"flex",justifyContent:"space-between",fontWeight:700}}>
        <span>Assets = Liabilities + Equity</span>
        <span className="khata-mono">{fmtMoney(aTotal)} = {fmtMoney(lTotal+eTotal)}</span>
      </div>
    </div>
  );
}
function BSBlock({title,rows,db,asOf,total,tc,extra}){
  return(
    <div className="khata-card" style={{padding:16}}>
      <div style={{fontWeight:600,fontSize:14,marginBottom:10}}>{title}</div>
      {rows.map(a=>(
        <div key={a.id} style={{display:"flex",justifyContent:"space-between",fontSize:13,padding:"6px 0",borderBottom:`1px solid ${C.line}`}}>
          <span style={{color:C.inkSoft}}>{a.name}</span>
          <span className="khata-mono">{fmtMoney(balAsOf(db,a.id,asOf))}</span>
        </div>
      ))}
      {extra&&<div style={{display:"flex",justifyContent:"space-between",fontSize:13,padding:"6px 0",borderBottom:`1px solid ${C.line}`}}>
        <span style={{color:C.inkSoft}}>{extra.label}</span><span className="khata-mono">{fmtMoney(extra.value)}</span>
      </div>}
      <div style={{display:"flex",justifyContent:"space-between",fontWeight:700,paddingTop:10,color:tc}}>
        <span>Total</span><span className="khata-mono">{fmtMoney(total)}</span>
      </div>
    </div>
  );
}

function PLReport({db}){
  const [allTime,setAllTime]=useState(true);
  const [from,setFrom]=useState(todayStr().slice(0,8)+"01");
  const [to,setTo]=useState(todayStr());
  const eF=allTime?null:from; const eT=allTime?null:to;
  const incAccs=db.accounts.filter(a=>a.type==="Income");
  const expAccs=db.accounts.filter(a=>a.type==="Expense");
  const iTotal=incAccs.reduce((s,a)=>s+balRange(db,a.id,eF,eT),0);
  const eTotal=expAccs.reduce((s,a)=>s+balRange(db,a.id,eF,eT),0);
  const net=iTotal-eTotal;
  return(
    <div>
      <div className="khata-card" style={{padding:16,marginBottom:16,display:"flex",gap:14,alignItems:"flex-end"}}>
        <label style={{display:"flex",alignItems:"center",gap:7,fontSize:13,marginBottom:12,color:C.inkSoft}}>
          <input type="checkbox" checked={allTime} onChange={e=>setAllTime(e.target.checked)}/> All Time
        </label>
        {!allTime&&<>
          <Field label="From"><input className="khata-input" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></Field>
          <Field label="To"><input className="khata-input" type="date" value={to} onChange={e=>setTo(e.target.value)}/></Field>
        </>}
      </div>
      <div className="khata-card" style={{padding:18}}>
        <div style={{fontWeight:600,fontSize:14,marginBottom:8,color:C.forest}}>Income</div>
        {incAccs.map(a=><Row key={a.id} label={a.name} value={fmtMoney(balRange(db,a.id,eF,eT))}/>)}
        <Row label="Total Income" value={fmtMoney(iTotal)} bold/>
        <div style={{fontWeight:600,fontSize:14,margin:"18px 0 8px",color:C.rust}}>Expenses</div>
        {expAccs.map(a=><Row key={a.id} label={a.name} value={fmtMoney(balRange(db,a.id,eF,eT))}/>)}
        <Row label="Total Expenses" value={fmtMoney(eTotal)} bold/>
        <div style={{display:"flex",justifyContent:"space-between",fontWeight:700,fontSize:16,paddingTop:16,marginTop:10,
          borderTop:`1.5px solid ${C.line}`,color:net>=0?C.forest:C.rust}}>
          <span>Net {net>=0?"Profit":"Loss"}</span><span className="khata-mono">{fmtMoney(net)}</span>
        </div>
      </div>
    </div>
  );
}
function Row({label,value,bold}){
  return(
    <div style={{display:"flex",justifyContent:"space-between",fontSize:13,padding:"6px 0",
      borderBottom:`1px solid ${C.line}`,fontWeight:bold?700:400}}>
      <span style={{color:bold?C.ink:C.inkSoft}}>{label}</span>
      <span className="khata-mono">{value}</span>
    </div>
  );
}
