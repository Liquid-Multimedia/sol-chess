import { useState, useEffect, useRef, useCallback } from "react";
import * as Tone from "tone";

// ============================================================
// SOL CHESS — COMPLETE APP WITH 1v1 + TOURNAMENT
// ============================================================

// ── SOUND ENGINE (clean chess sounds — no low-end thud) ─────
const SoundEngine = {
  _initialized: false,
  async init() {
    if (this._initialized) return;
    await Tone.start();
    this._initialized = true;
  },
  // Piece placement — clean mid-range click
  move() {
    if (!this._initialized) return;
    const synth = new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.001, decay: 0.06, sustain: 0, release: 0.03 },
      volume: -14,
    }).toDestination();
    synth.triggerAttackRelease("E5", "64n");
    setTimeout(() => synth.dispose(), 150);
  },
  // Capture — two-layer snap: mid tap + higher ping
  capture() {
    if (!this._initialized) return;
    const tap = new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.04 },
      volume: -11,
    }).toDestination();
    const ping = new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.06 },
      volume: -16,
    }).toDestination();
    tap.triggerAttackRelease("G4", "32n");
    ping.triggerAttackRelease("E6", "64n", Tone.now() + 0.03);
    setTimeout(() => { tap.dispose(); ping.dispose(); }, 250);
  },
  // Check — firm double tone, unmistakable
  check() {
    if (!this._initialized) return;
    const synth = new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.003, decay: 0.15, sustain: 0, release: 0.1 },
      volume: -10,
    }).toDestination();
    const now = Tone.now();
    synth.triggerAttackRelease("E5", "16n", now);
    synth.triggerAttackRelease("B5", "16n", now + 0.12);
    setTimeout(() => synth.dispose(), 450);
  },
  // Checkmate — warm triumphant chord, building
  checkmate() {
    if (!this._initialized) return;
    const synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "triangle" },
      envelope: { attack: 0.02, decay: 0.5, sustain: 0.1, release: 0.5 },
      volume: -9,
    }).toDestination();
    const now = Tone.now();
    synth.triggerAttackRelease("C5", "8n", now);
    synth.triggerAttackRelease("E5", "8n", now + 0.12);
    synth.triggerAttackRelease("G5", "8n", now + 0.24);
    synth.triggerAttackRelease(["C5","E5","G5"], "4n", now + 0.4);
    synth.triggerAttackRelease(["E5","G5","B5","E6"], "2n", now + 0.7);
    setTimeout(() => synth.dispose(), 2200);
  },
  // Piece select — soft subtle tick
  select() {
    if (!this._initialized) return;
    const synth = new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.015 },
      volume: -22,
    }).toDestination();
    synth.triggerAttackRelease("B5", "64n");
    setTimeout(() => synth.dispose(), 100);
  },
  // Game start — ascending chime
  gameStart() {
    if (!this._initialized) return;
    const synth = new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.01, decay: 0.3, sustain: 0.03, release: 0.25 },
      volume: -11,
    }).toDestination();
    const now = Tone.now();
    synth.triggerAttackRelease("C5", "16n", now);
    synth.triggerAttackRelease("E5", "16n", now + 0.13);
    synth.triggerAttackRelease("G5", "8n", now + 0.26);
    setTimeout(() => synth.dispose(), 700);
  },
  // Timer — soft tick
  timer() {
    if (!this._initialized) return;
    const synth = new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.015 },
      volume: -24,
    }).toDestination();
    synth.triggerAttackRelease("A5", "64n");
    setTimeout(() => synth.dispose(), 100);
  },
};

// ── MOCK LIVE MATCHES (would come from on-chain in production) ──
const MOCK_LIVE_MATCHES = [
  { id: "m001", creator: "3bR2..n8Lq", wager: 0.5, createdAgo: "2m ago", rating: 1450 },
  { id: "m002", creator: "9eF5..p2Ws", wager: 0.1, createdAgo: "45s ago", rating: 1280 },
  { id: "m003", creator: "5tH1..k7Jv", wager: 0.25, createdAgo: "5m ago", rating: 1620 },
  { id: "m004", creator: "2mN8..r4Cx", wager: 1.0, createdAgo: "1m ago", rating: 1550 },
  { id: "m005", creator: "8pQ3..s9Dh", wager: 0.05, createdAgo: "30s ago", rating: 1100 },
];

// ── CHESS ENGINE (compact) ──────────────────────────────────
const PIECE_KEYS = { K:"K",Q:"Q",R:"R",B:"B",N:"N",P:"P",k:"k",q:"q",r:"r",b:"b",n:"n",p:"p" };

// Custom piece renderer — much clearer than Unicode glyphs
// Each piece gets a distinct visual so Bishop ≠ Pawn
function PieceIcon({ piece, size = 30 }) {
  const isWhite = piece === piece.toUpperCase();
  const fill = isWhite ? "#f0e6ff" : "#4a3580";
  const glow = "rgba(20,241,149,0.8)";
  const type = piece.toLowerCase();

  const s = size;
  const common = {
    width: s, height: s, display: "flex", alignItems: "center", justifyContent: "center",
    userSelect: "none", lineHeight: 1,
  };

  const symbols = {
    k: { text: "♚", size: s * 1.1 },
    q: { text: "♛", size: s * 1.05 },
    r: { text: "♜", size: s * 0.95 },
    b: { text: "♝", size: s * 0.95 },
    n: { text: "♞", size: s * 1.0 },
    p: { text: "♟", size: s * 0.72 },
  };

  const sym = symbols[type];
  const darkStroke = !isWhite ? { WebkitTextStroke: "0.5px rgba(255,255,255,0.45)" } : {};

  if (type === "b") {
    return (
      <div style={common}>
        <span style={{
          fontSize: sym.size,
          color: fill,
          filter: `drop-shadow(0 0 ${isWhite ? "2px" : "3px"} ${glow})`,
          ...darkStroke,
        }}>
          {sym.text}
        </span>
      </div>
    );
  }

  if (type === "p") {
    return (
      <div style={common}>
        <span style={{
          fontSize: sym.size,
          color: fill,
          filter: `drop-shadow(0 0 ${isWhite ? "2px" : "3px"} ${glow})`,
          opacity: isWhite ? 0.85 : 0.9,
          ...darkStroke,
        }}>
          {sym.text}
        </span>
      </div>
    );
  }

  return (
    <div style={common}>
      <span style={{
        fontSize: sym.size,
        color: fill,
        filter: `drop-shadow(0 0 ${isWhite ? "2px" : "3px"} ${glow})`,
        ...darkStroke,
      }}>
        {sym.text}
      </span>
    </div>
  );
}
const INIT = [
  ["r","n","b","q","k","b","n","r"],["p","p","p","p","p","p","p","p"],
  [null,null,null,null,null,null,null,null],[null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null],[null,null,null,null,null,null,null,null],
  ["P","P","P","P","P","P","P","P"],["R","N","B","Q","K","B","N","R"],
];
const FILES="abcdefgh".split(""), RANKS="87654321".split("");
const isW=p=>p&&p===p.toUpperCase(), isB=p=>p&&p===p.toLowerCase();
const isAlly=(p,t)=>t==="white"?isW(p):isB(p), isEnemy=(p,t)=>t==="white"?isB(p):isW(p);
const inB=(r,c)=>r>=0&&r<8&&c>=0&&c<8, clone=b=>b.map(r=>[...r]);

function getPM(board,row,col,ep,cast){
  const p=board[row][col]; if(!p)return[];
  const mv=[],color=isW(p)?"white":"black",dir=color==="white"?-1:1;
  const add=(r,c)=>{if(inB(r,c)&&!isAlly(board[r][c],color))mv.push([r,c])};
  const slide=(dr,dc)=>{let r=row+dr,c=col+dc;while(inB(r,c)){if(board[r][c]){if(isEnemy(board[r][c],color))mv.push([r,c]);break}mv.push([r,c]);r+=dr;c+=dc}};
  switch(p.toLowerCase()){
    case"p":{if(inB(row+dir,col)&&!board[row+dir][col]){mv.push([row+dir,col]);const sr=color==="white"?6:1;if(row===sr&&!board[row+2*dir][col])mv.push([row+2*dir,col])}for(const dc of[-1,1]){const nr=row+dir,nc=col+dc;if(inB(nr,nc)){if(isEnemy(board[nr][nc],color))mv.push([nr,nc]);if(ep&&ep[0]===nr&&ep[1]===nc)mv.push([nr,nc])}}break}
    case"n":for(const[dr,dc]of[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]])add(row+dr,col+dc);break;
    case"b":for(const[dr,dc]of[[-1,-1],[-1,1],[1,-1],[1,1]])slide(dr,dc);break;
    case"r":for(const[dr,dc]of[[-1,0],[1,0],[0,-1],[0,1]])slide(dr,dc);break;
    case"q":for(const[dr,dc]of[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]])slide(dr,dc);break;
    case"k":{for(const[dr,dc]of[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]])add(row+dr,col+dc);
      if(cast){const rk=color==="white"?7:0;if(row===rk&&col===4){
        const ks=color==="white"?"K":"k";if(cast[ks]&&!board[rk][5]&&!board[rk][6]&&board[rk][7]?.toLowerCase()==="r"&&!isSA(board,rk,4,color)&&!isSA(board,rk,5,color)&&!isSA(board,rk,6,color))mv.push([rk,6]);
        const qs=color==="white"?"Q":"q";if(cast[qs]&&!board[rk][3]&&!board[rk][2]&&!board[rk][1]&&board[rk][0]?.toLowerCase()==="r"&&!isSA(board,rk,4,color)&&!isSA(board,rk,3,color)&&!isSA(board,rk,2,color))mv.push([rk,2]);
      }}break}
  }return mv;
}
function isSA(board,row,col,byColor){const ec=byColor==="white"?"black":"white";for(let r=0;r<8;r++)for(let c=0;c<8;c++){const p=board[r][c];if(p&&((ec==="white"&&isW(p))||(ec==="black"&&isB(p)))){const m=getPM(board,r,c,null,null);if(m.some(([mr,mc])=>mr===row&&mc===col))return true}}return false}
function findK(board,color){const k=color==="white"?"K":"k";for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(board[r][c]===k)return[r,c];return null}
function inCheck(board,color){const kp=findK(board,color);return kp?isSA(board,kp[0],kp[1],color):false}
function mkMv(board,from,to,ep){const nb=clone(board);const p=nb[from[0]][from[1]];if(p.toLowerCase()==="p"&&ep&&to[0]===ep[0]&&to[1]===ep[1])nb[from[0]][to[1]]=null;if(p.toLowerCase()==="k"&&Math.abs(to[1]-from[1])===2){const rk=from[0];if(to[1]===6){nb[rk][5]=nb[rk][7];nb[rk][7]=null}if(to[1]===2){nb[rk][3]=nb[rk][0];nb[rk][0]=null}}nb[to[0]][to[1]]=p;nb[from[0]][from[1]]=null;return nb}
function getLM(board,row,col,ep,cast){const p=board[row][col];if(!p)return[];const color=isW(p)?"white":"black";return getPM(board,row,col,ep,cast).filter(([tr,tc])=>{const nb=mkMv(board,[row,col],[tr,tc],ep);return!inCheck(nb,color)})}
function hasLM(board,color,ep,cast){for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(board[r][c]&&isAlly(board[r][c],color)&&(color==="white"===isW(board[r][c])))if(getLM(board,r,c,ep,cast).length>0)return true;return false}
function toAlg(r,c){return FILES[c]+RANKS[r]}

// ── TOURNAMENT CONFIG ───────────────────────────────────────
const BRACKET_CONFIGS = {
  32: { rounds: 5, prize: 5.0, entry: 0.2, pool: 6.4, fee: 1.4, priority: 1 },
  16: { rounds: 4, prize: 2.0, entry: 0.2, pool: 3.2, fee: 1.2, priority: 2 },
  8:  { rounds: 3, prize: 1.0, entry: 0.2, pool: 1.6, fee: 0.6, priority: 3 },
};
const ROUND_NAMES = {
  8:["Quarter-Finals","Semi-Finals","Grand Final"],
  16:["Round of 16","Quarter-Finals","Semi-Finals","Grand Final"],
  32:["Round of 32","Round of 16","Quarter-Finals","Semi-Finals","Grand Final"],
};
const MOCK_PLAYERS = Array.from({length:32},(_,i)=>`${["7xK","3bR","9eF","5tH","2mN","8pQ","4wL","6aS","1cT","9dU","3fV","7gW","5hX","2iY","8jZ","4kA"][i%16]}${i}..${["Fp","Lq","Ws","Jv","Cx","Dh","Gy","Bz","En","Fk","Hm","Ip","Jr","Ks","Lt","Mu"][i%16]}`);
const MOCK_RATINGS = {};
MOCK_PLAYERS.forEach(p => { MOCK_RATINGS[p] = 600 + Math.floor(Math.random() * 600) });

function generateBracket(players, size) {
  const cfg = BRACKET_CONFIGS[size];
  const rounds = [];
  let cur = players.slice(0, size);
  for (let r = 0; r < cfg.rounds; r++) {
    const matches = [];
    for (let i = 0; i < cur.length; i += 2)
      matches.push({ id:`r${r}-m${i/2}`, p1:cur[i]||"TBD", p2:cur[i+1]||"TBD", winner:null, score:null, status:"pending" });
    rounds.push({ name: ROUND_NAMES[size][r], matches });
    cur = matches.map(() => "TBD");
  }
  return rounds;
}

function simRound(rounds, ri) {
  const nr = rounds.map((r,i)=>({...r, matches:r.matches.map(m=>({...m}))}));
  const round = nr[ri], next = nr[ri+1];
  round.matches.forEach((m,mi) => {
    if(m.p1!=="TBD"&&m.p2!=="TBD"){
      m.winner=Math.random()>0.5?m.p1:m.p2;
      m.status="completed";
      m.score=Math.random()>0.3?"Checkmate":"Timeout";
      if(next){const ni=Math.floor(mi/2);if(mi%2===0)next.matches[ni].p1=m.winner;else next.matches[ni].p2=m.winner}
    }
  });
  return nr;
}

// ── COUNTDOWN ───────────────────────────────────────────────
function Countdown({target}){
  const[rem,setRem]=useState(target-Date.now());
  useEffect(()=>{const id=setInterval(()=>setRem(target-Date.now()),1000);return()=>clearInterval(id)},[target]);
  if(rem<=0)return<span style={{color:"#14F195",fontFamily:"'Orbitron',sans-serif",fontSize:18}}>Starting now!</span>;
  const h=Math.floor(rem/3600000),m=Math.floor((rem%3600000)/60000),s=Math.floor((rem%60000)/1000);
  return(
    <div style={{display:"flex",gap:8,justifyContent:"center"}}>
      {[{v:h,l:"HRS"},{v:m,l:"MIN"},{v:s,l:"SEC"}].map(({v,l})=>(
        <div key={l} style={{textAlign:"center",minWidth:52,background:"rgba(153,69,255,0.08)",borderRadius:10,padding:"8px 10px",border:"1px solid rgba(153,69,255,0.15)"}}>
          <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:22,fontWeight:700,color:"#f0e6ff"}}>{v.toString().padStart(2,"0")}</div>
          <div style={{fontSize:8,color:"#5a6a7a",letterSpacing:2,marginTop:1}}>{l}</div>
        </div>
      ))}
    </div>
  );
}

// ── BRACKET MATCH ───────────────────────────────────────────
function BracketMatch({match,isActive,playerRating}){
  const w1=match.winner===match.p1, w2=match.winner===match.p2;
  const getRating=(name)=>{
    if(!name||name==="TBD")return null;
    if(name.startsWith("You"))return playerRating||800;
    return MOCK_RATINGS[name]||Math.floor(700+Math.random()*400);
  };
  return(
    <div style={{background:isActive?"linear-gradient(135deg,rgba(153,69,255,0.12),rgba(20,241,149,0.06))":"rgba(255,255,255,0.02)",borderRadius:9,padding:"6px 10px",border:isActive?"1px solid rgba(153,69,255,0.35)":"1px solid rgba(255,255,255,0.05)",minWidth:140,position:"relative",transition:"all 0.3s"}}>
      {isActive&&<div style={{position:"absolute",top:-5,right:8,background:"#14F195",color:"#0a0b14",fontSize:7,fontWeight:700,padding:"1px 5px",borderRadius:3,letterSpacing:1}}>LIVE</div>}
      {[{p:match.p1,w:w1,l:w2},{p:match.p2,w:w2,l:w1}].map(({p,w,l},i)=>{
        const rating=getRating(p);
        return(
        <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"3px 0",borderTop:i?"1px solid rgba(255,255,255,0.04)":"none",opacity:l?0.3:1,transition:"opacity 0.3s"}}>
          <div style={{display:"flex",alignItems:"center",gap:4}}>
            <span style={{fontSize:11,fontWeight:w?700:500,color:w?"#14F195":p==="TBD"?"#3a4a5a":"#b8c4d4"}}>{w&&"♔ "}{p}</span>
            {rating&&<span style={{fontSize:9,color:"#9945FF",fontWeight:600}}>⚡{rating}</span>}
          </div>
          {w&&<span style={{fontSize:8,color:"#5a6a7a",fontStyle:"italic"}}>{match.score}</span>}
        </div>
      )})}
    </div>
  );
}

// ── PROMOTION MODAL ─────────────────────────────────────────
function PromoModal({color,onSelect}){
  const pcs=color==="white"?["Q","R","B","N"]:["q","r","b","n"];
  return(
    <div style={{position:"fixed",top:0,left:0,right:0,bottom:0,background:"rgba(0,0,0,0.7)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,backdropFilter:"blur(4px)"}}>
      <div style={{background:"linear-gradient(135deg,#1a1a2e,#16213e)",borderRadius:14,padding:"20px 28px",border:"1px solid rgba(153,69,255,0.3)",boxShadow:"0 20px 60px rgba(0,0,0,0.5)"}}>
        <div style={{color:"#b8c4d4",fontSize:12,letterSpacing:2,marginBottom:14,textAlign:"center",textTransform:"uppercase"}}>Promote Pawn</div>
        <div style={{display:"flex",gap:10}}>
          {pcs.map(pc=>(
            <button key={pc} onClick={()=>onSelect(pc)} style={{width:56,height:56,cursor:"pointer",background:"rgba(255,255,255,0.05)",border:"1px solid rgba(153,69,255,0.3)",borderRadius:9,display:"flex",alignItems:"center",justifyContent:"center",transition:"all 0.2s"}}
              onMouseEnter={e=>{e.currentTarget.style.background="rgba(153,69,255,0.2)";e.currentTarget.style.transform="scale(1.1)"}}
              onMouseLeave={e=>{e.currentTarget.style.background="rgba(255,255,255,0.05)";e.currentTarget.style.transform="scale(1)"}}><PieceIcon piece={pc} size={36}/></button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════
// MAIN APP COMPONENT
// ════════════════════════════════════════════════════════════
// ── ELO RATING CALCULATION ─────────────────────────────────
function calcElo(myRating, oppRating, won) {
  const K = 32; // K-factor (higher = bigger swings, good for new players)
  const expected = 1 / (1 + Math.pow(10, (oppRating - myRating) / 400));
  const score = won ? 1 : 0;
  return Math.round(myRating + K * (score - expected));
}

export default function SolChessApp() {
  const [tab, setTab] = useState("play"); // play | tournament
  const [walletConnected, setWalletConnected] = useState(false);
  const [walletAddr] = useState("7xK9..m3Fp");
  const [balance, setBalance] = useState(4.2847);
  const [playerRating, setPlayerRating] = useState(800);

  return (
    <div style={{minHeight:"100vh",background:"linear-gradient(160deg,#0a0b14 0%,#0d0e1a 30%,#110d1e 60%,#0a0b14 100%)",fontFamily:"'Rajdhani',sans-serif"}}>
      <link href="https://fonts.googleapis.com/css2?family=Rajdhani:wght@400;500;600;700&family=Orbitron:wght@400;600;700;900&family=Bebas+Neue&display=swap" rel="stylesheet"/>

      {/* ── TOP HEADER ── */}
      <div style={{padding:"16px 20px",display:"flex",justifyContent:"space-between",alignItems:"center",borderBottom:"1px solid rgba(255,255,255,0.04)"}}>
        <div>
          <span style={{fontFamily:"'Orbitron',sans-serif",fontSize:18,fontWeight:900,background:"linear-gradient(135deg,#9945FF,#14F195)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",letterSpacing:2}}>SOL CHESS</span>
        </div>
        {walletConnected?(
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <div style={{textAlign:"right"}}>
              <div style={{color:"#b8c4d4",fontSize:12,fontFamily:"monospace"}}>{walletAddr}</div>
              <div style={{display:"flex",alignItems:"center",gap:8,justifyContent:"flex-end"}}>
                <div style={{color:"#14F195",fontSize:13,fontWeight:700,fontFamily:"'Orbitron',sans-serif"}}>{balance.toFixed(4)} SOL</div>
                <div style={{color:"#9945FF",fontSize:11,fontWeight:600,fontFamily:"'Orbitron',sans-serif"}}>⚡{playerRating}</div>
              </div>
            </div>
            <div style={{width:8,height:8,borderRadius:4,background:"#14F195"}}/>
          </div>
        ):(
          <button onClick={()=>setWalletConnected(true)} style={{background:"#14F195",border:"none",borderRadius:10,padding:"8px 18px",color:"#0a0b14",fontWeight:700,fontSize:13,cursor:"pointer",fontFamily:"'Rajdhani',sans-serif",letterSpacing:1}}>Connect Wallet</button>
        )}
      </div>

      {/* ── TAB NAV ── */}
      <div style={{display:"flex",borderBottom:"1px solid rgba(255,255,255,0.04)"}}>
        {[
          {id:"play",label:"⚔ 1v1 Wager"},
          {id:"tournament",label:"🏆 Tournament"},
          {id:"agents",label:"🤖 Agent Arena"},
        ].map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)} style={{
            flex:1,padding:"14px 0",background:"transparent",border:"none",
            borderBottom:tab===t.id?"2px solid #9945FF":"2px solid transparent",
            color:tab===t.id?"#f0e6ff":"#5a6a7a",fontSize:12,fontWeight:600,
            cursor:"pointer",fontFamily:"'Rajdhani',sans-serif",letterSpacing:1,
            transition:"all 0.2s",
          }}>{t.label}</button>
        ))}
      </div>

      {/* ── CONTENT ── */}
      <div style={{maxWidth:900,margin:"0 auto"}}>
        {tab === "play" ? (
          <PlayMode walletConnected={walletConnected} balance={balance} setBalance={setBalance} playerRating={playerRating} setPlayerRating={setPlayerRating} />
        ) : tab === "tournament" ? (
          <TournamentMode walletConnected={walletConnected} balance={balance} setBalance={setBalance} playerRating={playerRating} setPlayerRating={setPlayerRating} />
        ) : (
          <AgentArena walletConnected={walletConnected} />
        )}
      </div>

      <style>{`
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.4}}
        @keyframes fadeIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
        ::-webkit-scrollbar{height:4px;width:4px}
        ::-webkit-scrollbar-track{background:rgba(255,255,255,0.02)}
        ::-webkit-scrollbar-thumb{background:rgba(153,69,255,0.2);border-radius:4px}
        * {box-sizing:border-box}
      `}</style>
    </div>
  );
}

// ── VICTORY CELEBRATION PARTICLES ────────────────────────────
function VictoryCelebration({ winner, payout }) {
  const [particles, setParticles] = useState([]);
  const [showBanner, setShowBanner] = useState(false);
  const [glowPulse, setGlowPulse] = useState(0);

  useEffect(() => {
    // Generate particles in bursts
    const colors = ["#9945FF", "#14F195", "#FFD700", "#FF6BFF", "#00E5FF", "#f0e6ff"];
    const shapes = ["●", "◆", "★", "✦", "♔", "⚡"];
    const burst1 = Array.from({ length: 50 }, (_, i) => ({
      id: i,
      x: 50 + (Math.random() - 0.5) * 20,
      y: 50 + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 180,
      vy: -Math.random() * 160 - 40,
      color: colors[Math.floor(Math.random() * colors.length)],
      shape: shapes[Math.floor(Math.random() * shapes.length)],
      size: 6 + Math.random() * 14,
      rotation: Math.random() * 360,
      rotSpeed: (Math.random() - 0.5) * 720,
      delay: Math.random() * 200,
      life: 1800 + Math.random() * 1200,
      gravity: 40 + Math.random() * 30,
    }));
    setParticles(burst1);

    // Second burst
    const t2 = setTimeout(() => {
      const burst2 = Array.from({ length: 30 }, (_, i) => ({
        id: 100 + i,
        x: 50 + (Math.random() - 0.5) * 40,
        y: 50 + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 140,
        vy: -Math.random() * 120 - 20,
        color: colors[Math.floor(Math.random() * colors.length)],
        shape: shapes[Math.floor(Math.random() * shapes.length)],
        size: 8 + Math.random() * 10,
        rotation: Math.random() * 360,
        rotSpeed: (Math.random() - 0.5) * 500,
        delay: 0,
        life: 1500 + Math.random() * 1000,
        gravity: 50 + Math.random() * 20,
      }));
      setParticles(prev => [...prev, ...burst2]);
    }, 400);

    // Show banner with delay for dramatic effect
    const t3 = setTimeout(() => setShowBanner(true), 600);

    // Glow pulse animation
    const glowInt = setInterval(() => setGlowPulse(p => (p + 1) % 100), 30);

    return () => { clearTimeout(t2); clearTimeout(t3); clearInterval(glowInt); };
  }, []);

  const glowOpacity = 0.15 + Math.sin(glowPulse * 0.06) * 0.1;
  const isWhiteWin = winner === "white";

  return (
    <div style={{
      position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
      pointerEvents: "none", overflow: "hidden", zIndex: 50,
    }}>
      {/* Radial glow behind board */}
      <div style={{
        position: "absolute", top: "30%", left: "50%", transform: "translate(-50%, -50%)",
        width: 500, height: 500, borderRadius: "50%",
        background: `radial-gradient(circle, ${isWhiteWin ? "rgba(20,241,149," : "rgba(153,69,255,"}${glowOpacity}) 0%, transparent 70%)`,
        transition: "all 0.3s",
      }} />

      {/* Particles */}
      {particles.map(p => (
        <Particle key={p.id} {...p} />
      ))}

      {/* Victory Banner */}
      {showBanner && (
        <div style={{
          position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)",
          pointerEvents: "auto", textAlign: "center",
          animation: "victoryBannerIn 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)",
        }}>
          <div style={{
            background: "linear-gradient(135deg, rgba(10,11,20,0.95), rgba(20,13,30,0.95))",
            borderRadius: 20, padding: "24px 40px",
            border: `2px solid ${isWhiteWin ? "rgba(20,241,149,0.4)" : "rgba(153,69,255,0.4)"}`,
            boxShadow: `0 20px 60px rgba(0,0,0,0.6), 0 0 40px ${isWhiteWin ? "rgba(20,241,149,0.15)" : "rgba(153,69,255,0.15)"}`,
            backdropFilter: "blur(10px)",
          }}>
            <div style={{ fontSize: 48, marginBottom: 8 }}>{isWhiteWin ? "👑" : "♔"}</div>
            <div style={{
              fontFamily: "'Bebas Neue', sans-serif", fontSize: 36, letterSpacing: 6,
              color: isWhiteWin ? "#14F195" : "#9945FF",
              textShadow: `0 0 20px ${isWhiteWin ? "rgba(20,241,149,0.4)" : "rgba(153,69,255,0.4)"}`,
            }}>
              {isWhiteWin ? "VICTORY!" : "DEFEAT"}
            </div>
            {payout && (
              <div style={{
                fontFamily: "'Orbitron', sans-serif", fontSize: 22, fontWeight: 700,
                color: isWhiteWin ? "#14F195" : "#ff6b6b",
                marginTop: 6,
              }}>
                {isWhiteWin ? "+" : "-"}{payout} SOL
              </div>
            )}
            <div style={{
              color: "#5a6a7a", fontSize: 12, marginTop: 8,
            }}>
              {payout ? (isWhiteWin ? "Prize sent to your wallet" : "Better luck next time") : (isWhiteWin ? "You advance to the next round!" : "Better luck next time")}
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes victoryBannerIn {
          0% { opacity: 0; transform: translate(-50%, -50%) scale(0.5); }
          100% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
        }
      `}</style>
    </div>
  );
}

// Individual particle with physics
function Particle({ x, y, vx, vy, color, shape, size, rotation, rotSpeed, delay, life, gravity }) {
  const [pos, setPos] = useState({ x, y, opacity: 1, rot: rotation });
  const frame = useRef(0);
  const startTime = useRef(Date.now() + delay);

  useEffect(() => {
    let raf;
    const animate = () => {
      const elapsed = Date.now() - startTime.current;
      if (elapsed < 0) { raf = requestAnimationFrame(animate); return; }
      const t = elapsed / 1000;
      const progress = Math.min(elapsed / life, 1);
      const newX = x + vx * t;
      const newY = y + vy * t + 0.5 * gravity * t * t;
      const newRot = rotation + rotSpeed * t;
      const opacity = progress < 0.7 ? 1 : 1 - ((progress - 0.7) / 0.3);
      setPos({ x: newX, y: newY, opacity, rot: newRot });
      if (progress < 1) raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div style={{
      position: "absolute",
      left: `${pos.x}%`, top: `${pos.y}%`,
      transform: `rotate(${pos.rot}deg)`,
      opacity: pos.opacity,
      fontSize: size, color,
      textShadow: `0 0 ${size * 0.5}px ${color}`,
      pointerEvents: "none",
      willChange: "transform, left, top, opacity",
    }}>
      {shape}
    </div>
  );
}

// ════════════════════════════════════════════════════════════
// 1v1 PLAY MODE
// ════════════════════════════════════════════════════════════
function PlayMode({walletConnected, balance, setBalance, playerRating, setPlayerRating}) {
  const [screen, setScreen] = useState("lobby"); // lobby | game
  const [wager, setWager] = useState("0.1");
  const [board,setBoard]=useState(clone(INIT));
  const [turn,setTurn]=useState("white");
  const [sel,setSel]=useState(null);
  const [lm,setLm]=useState([]);
  const [ep,setEp]=useState(null);
  const [cast,setCast]=useState({K:true,Q:true,k:true,q:true});
  const [hist,setHist]=useState([]);
  const [status,setStatus]=useState("playing");
  const [lastMv,setLastMv]=useState(null);
  const [promo,setPromo]=useState(null);
  const [chk,setChk]=useState(null);
  const [timer,setTimer]=useState({white:600,black:600});
  const [timerOn,setTimerOn]=useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [playerColor, setPlayerColor] = useState(()=>Math.random()>0.5?"white":"black");
  const aiColor = playerColor==="white"?"black":"white";
  const [opponent] = useState("3bR2..n8Lq");
  const [oppRating] = useState(()=>700+Math.floor(Math.random()*400)); // 700-1100 range
  const myRating = playerRating;
  const timerRef=useRef(null);

  useEffect(()=>{
    if(timerOn&&status==="playing"){
      timerRef.current=setInterval(()=>{
        setTimer(p=>{const n={...p,[turn]:p[turn]-1};if(n[turn]<=0){clearInterval(timerRef.current);setStatus(turn==="white"?"Black wins on time!":"White wins on time!");setTimerOn(false);return{...p,[turn]:0}}return n});
      },1000);
    }return()=>clearInterval(timerRef.current);
  },[timerOn,turn,status]);

  const fmt=s=>`${Math.floor(s/60)}:${(s%60).toString().padStart(2,"0")}`;

  const execMove=(from,to,promoPc)=>{
    const p=board[from[0]][from[1]];let nb=mkMv(board,from,to,ep);
    if(promoPc)nb[to[0]][to[1]]=promoPc;
    const nc={...cast};const tp=p.toLowerCase();const color=turn;
    if(tp==="k"){if(color==="white"){nc.K=false;nc.Q=false}else{nc.k=false;nc.q=false}}
    if(tp==="r"){if(from[0]===7&&from[1]===0)nc.Q=false;if(from[0]===7&&from[1]===7)nc.K=false;if(from[0]===0&&from[1]===0)nc.q=false;if(from[0]===0&&from[1]===7)nc.k=false}
    let nep=null;if(tp==="p"&&Math.abs(to[0]-from[0])===2)nep=[(from[0]+to[0])/2,from[1]];
    const captured=board[to[0]][to[1]];
    let notation="";if(tp==="k"&&Math.abs(to[1]-from[1])===2)notation=to[1]===6?"O-O":"O-O-O";
    else{if(tp!=="p")notation+=tp.toUpperCase();if(captured){if(tp==="p")notation+=FILES[from[1]];notation+="x"}notation+=toAlg(to[0],to[1]);if(promoPc)notation+="="+promoPc.toUpperCase()}
    const next=color==="white"?"black":"white";
    const ic=inCheck(nb,next);const hm=hasLM(nb,next,nep,nc);
    if(ic)notation+=hm?"+":"#";
    // Sound effects
    if(ic&&!hm) SoundEngine.checkmate();
    else if(ic) SoundEngine.check();
    else if(captured) SoundEngine.capture();
    else SoundEngine.move();
    setBoard(nb);setCast(nc);setEp(nep);setLastMv({from,to});setSel(null);setLm([]);setHist(h=>[...h,notation]);setPromo(null);
    if(ic&&!hm){setStatus(`Checkmate! ${color==="white"?"White":"Black"} wins!`);setChk(next);setTimerOn(false)}
    else if(!ic&&!hm){setStatus("Stalemate! Draw.");setTimerOn(false)}
    else{setChk(ic?next:null);setTurn(next)}
  };

  const handleSq=(r,c)=>{
    if(status!=="playing"||turn!==playerColor)return;
    const p=board[r][c];
    if(sel){const[sr,sc]=sel;
      if(sr===r&&sc===c){setSel(null);setLm([]);return}
      const legal=lm.some(([mr,mc])=>mr===r&&mc===c);
      if(legal){const mp=board[sr][sc];if(mp.toLowerCase()==="p"&&(r===0||r===7)){setPromo({from:[sr,sc],to:[r,c],color:turn});return}execMove([sr,sc],[r,c],null)}
      else if(p&&isAlly(p,turn)){SoundEngine.select();setSel([r,c]);setLm(getLM(board,r,c,ep,cast))}
      else{setSel(null);setLm([])}}
    else if(p&&isAlly(p,turn)){SoundEngine.init().then(()=>SoundEngine.select());setSel([r,c]);setLm(getLM(board,r,c,ep,cast));if(!timerOn){setTimerOn(true);if(hist.length===0)SoundEngine.gameStart()}}
  };

  // Auto-start timer when playing black (AI moves first)
  useEffect(()=>{
    if(screen==="game"&&!timerOn&&turn===aiColor&&status==="playing"&&hist.length===0){
      setTimerOn(true);SoundEngine.init().then(()=>SoundEngine.gameStart());
    }
  },[screen,turn,timerOn,status,hist.length,aiColor]);

  const resetGame=()=>{setBoard(clone(INIT));setTurn("white");setSel(null);setLm([]);setEp(null);setCast({K:true,Q:true,k:true,q:true});setHist([]);setStatus("playing");setLastMv(null);setPromo(null);setChk(null);setTimer({white:600,black:600});setTimerOn(false);clearInterval(timerRef.current);setPlayerColor(Math.random()>0.5?"white":"black")};

  // ── AI OPPONENT (plays opposite colour to player) ──
  useEffect(()=>{
    if(turn===aiColor&&status==="playing"&&screen==="game"){
      const delay=600+Math.random()*1400;
      const isAiBlack=aiColor==="black";
      const aiPieceCheck=isAiBlack?isB:isW;
      const playerPieceCheck=isAiBlack?isW:isB;
      const promoRow=isAiBlack?7:0;
      const promoChar=isAiBlack?"q":"Q";
      const checkTarget=isAiBlack?"white":"black";
      const aiTimeout=setTimeout(()=>{
        const allMoves=[];
        for(let r=0;r<8;r++)for(let c=0;c<8;c++){
          const p=board[r][c];
          if(p&&aiPieceCheck(p)){
            const moves=getLM(board,r,c,ep,cast);
            moves.forEach(([tr,tc])=>allMoves.push({from:[r,c],to:[tr,tc]}));
          }
        }
        if(allMoves.length===0)return;
        let chosen=null;
        const captures=allMoves.filter(m=>board[m.to[0]][m.to[1]]&&playerPieceCheck(board[m.to[0]][m.to[1]]));
        if(captures.length>0) chosen=captures[Math.floor(Math.random()*captures.length)];
        if(!chosen){
          const checks=allMoves.filter(m=>inCheck(mkMv(board,m.from,m.to,ep),checkTarget));
          if(checks.length>0) chosen=checks[Math.floor(Math.random()*checks.length)];
        }
        if(!chosen) chosen=allMoves[Math.floor(Math.random()*allMoves.length)];
        const piece=board[chosen.from[0]][chosen.from[1]];
        if(piece.toLowerCase()==="p"&&chosen.to[0]===promoRow) execMove(chosen.from,chosen.to,promoChar);
        else execMove(chosen.from,chosen.to,null);
      },delay);
      return()=>clearTimeout(aiTimeout);
    }
  },[turn,status,screen,aiColor]);

  const wagerNum = parseFloat(wager) || 0;
  const feePerPlayer = wagerNum * 0.05;
  const totalPot = wagerNum * 2;
  const winnerGets = totalPot - (feePerPlayer * 2);
  const platformFee = feePerPlayer * 2;

  // Render the display board (lobby hero — non-interactive showcase or live game)
  const renderHeroBoard = (interactive) => {
    const displayBoard = clone(INIT);
    const brd = interactive ? board : displayBoard;
    const sqSize = "min(44px, calc((100vw - 26px) / 8))";
    const flipped = interactive && playerColor==="black";
    const rows = flipped ? [7,6,5,4,3,2,1,0] : [0,1,2,3,4,5,6,7];
    const cols = flipped ? [7,6,5,4,3,2,1,0] : [0,1,2,3,4,5,6,7];
    const rankLabels = flipped ? "12345678".split("") : "87654321".split("");
    const fileLabels = flipped ? "hgfedcba".split("") : "abcdefgh".split("");
    return (
      <div style={{display:"flex",justifyContent:"center"}}>
        <div>
          <div style={{borderRadius:12,overflow:"hidden",boxShadow:"0 20px 60px rgba(0,0,0,0.5),0 0 50px rgba(153,69,255,0.08)",border:"1px solid rgba(153,69,255,0.15)"}}>
            {rows.map((r,ri)=>(
              <div key={r} style={{display:"flex"}}>
                <div style={{width:18,display:"flex",alignItems:"center",justifyContent:"center",color:"#5a6a7a",fontSize:10,fontWeight:600}}>{rankLabels[ri]}</div>
                {cols.map(c=>{
                  const p=brd[r][c];const lt=(r+c)%2===0;
                  const isSel=interactive&&sel&&sel[0]===r&&sel[1]===c;
                  const isLeg=interactive&&lm.some(([mr,mc])=>mr===r&&mc===c);
                  const isLF=interactive&&lastMv&&lastMv.from[0]===r&&lastMv.from[1]===c;
                  const isLT=interactive&&lastMv&&lastMv.to[0]===r&&lastMv.to[1]===c;
                  const isChk=interactive&&chk&&p&&p.toLowerCase()==="k"&&((chk==="white"&&isW(p))||(chk==="black"&&isB(p)));
                  let bg=lt?"#525974":"#272a3c";
                  if(isLF||isLT)bg=lt?"#3d2d5e":"#2d1d4e";
                  if(isSel)bg="#4a2d7e";if(isChk)bg="#6e1a1a";
                  return(
                    <div key={c} onClick={()=>interactive&&handleSq(r,c)} style={{width:sqSize,height:sqSize,display:"flex",alignItems:"center",justifyContent:"center",position:"relative",cursor:interactive?"pointer":"default",background:bg,transition:"background 0.15s"}}>
                      {isLeg&&<div style={{position:"absolute",width:p?"80%":6,height:p?"80%":6,borderRadius:"50%",background:p?"transparent":"rgba(20,241,149,0.45)",border:p?"2px solid rgba(20,241,149,0.5)":"none",zIndex:1}}/>}
                      {p&&<div style={{zIndex:2,transform:isSel?"scale(1.15)":"scale(1)",transition:"transform 0.1s"}}><PieceIcon piece={p} size={30}/></div>}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <div style={{display:"flex",paddingLeft:18}}>
            {fileLabels.map(f=>(
              <div key={f} style={{width:sqSize,textAlign:"center",color:"#5a6a7a",fontSize:10,fontWeight:600,paddingTop:3}}>{f}</div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  if (screen === "lobby") {
    return (
      <div style={{padding:20,animation:"fadeIn 0.4s ease"}}>
        {/* Hero Board — the first thing you see */}
        <div style={{marginBottom:20}}>
          {renderHeroBoard(false)}
        </div>

        {/* Title overlay beneath board */}
        <div style={{textAlign:"center",marginBottom:20}}>
          <h2 style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:30,color:"#f0e6ff",letterSpacing:4,margin:0}}>1v1 WAGER MATCH</h2>
          <p style={{color:"#5a6a7a",fontSize:12,marginTop:4,letterSpacing:1}}>Challenge an opponent • Stake SOL • Winner takes the pot</p>
          <div style={{display:"inline-block",marginTop:8,padding:"4px 14px",borderRadius:20,background:"rgba(153,69,255,0.08)",border:"1px solid rgba(153,69,255,0.15)"}}>
            <span style={{color:"#9945FF",fontSize:11,fontWeight:600,letterSpacing:2}}>⏱ 10 MIN PER PLAYER</span>
          </div>
        </div>

        {/* Live Open Matches */}
        <div style={{background:"rgba(255,255,255,0.02)",borderRadius:14,border:"1px solid rgba(255,255,255,0.05)",padding:16,marginBottom:16}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <div style={{width:7,height:7,borderRadius:"50%",background:"#14F195",animation:"pulse 1.5s infinite"}}/>
              <span style={{color:"#5a6a7a",fontSize:10,letterSpacing:2,textTransform:"uppercase",fontWeight:600}}>Open Matches</span>
            </div>
            <span style={{color:"#4a5a6a",fontSize:11}}>{MOCK_LIVE_MATCHES.length} waiting</span>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:6,maxHeight:220,overflowY:"auto"}}>
            {MOCK_LIVE_MATCHES.map(match=>(
              <div key={match.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 12px",borderRadius:10,background:"rgba(255,255,255,0.02)",border:"1px solid rgba(255,255,255,0.04)",transition:"all 0.2s",cursor:"pointer"}}
                onMouseEnter={e=>{e.currentTarget.style.background="rgba(153,69,255,0.06)";e.currentTarget.style.borderColor="rgba(153,69,255,0.15)"}}
                onMouseLeave={e=>{e.currentTarget.style.background="rgba(255,255,255,0.02)";e.currentTarget.style.borderColor="rgba(255,255,255,0.04)"}}
              >
                <div style={{display:"flex",alignItems:"center",gap:10}}>
                  <div style={{width:32,height:32,borderRadius:8,background:"rgba(153,69,255,0.1)",border:"1px solid rgba(153,69,255,0.2)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:16}}>♟</div>
                  <div>
                    <div style={{color:"#b8c4d4",fontSize:13,fontWeight:600,fontFamily:"monospace"}}>{match.creator}</div>
                    <div style={{color:"#4a5a6a",fontSize:10,marginTop:1}}>Rating: {match.rating} • {match.createdAgo}</div>
                  </div>
                </div>
                <div style={{display:"flex",alignItems:"center",gap:10}}>
                  <div style={{textAlign:"right"}}>
                    <div style={{color:"#14F195",fontSize:15,fontWeight:700,fontFamily:"'Orbitron',sans-serif"}}>{match.wager}</div>
                    <div style={{color:"#5a6a7a",fontSize:9}}>SOL</div>
                  </div>
                  <button onClick={(e)=>{e.stopPropagation();if(walletConnected){setWager(match.wager.toString());setScreen("game")}}} style={{padding:"6px 12px",borderRadius:7,border:"none",background:"rgba(20,241,149,0.12)",color:"#14F195",fontSize:11,fontWeight:700,cursor:walletConnected?"pointer":"not-allowed",letterSpacing:1,transition:"all 0.15s"}}
                    onMouseEnter={e=>e.target.style.background="rgba(20,241,149,0.2)"}
                    onMouseLeave={e=>e.target.style.background="rgba(20,241,149,0.12)"}
                  >JOIN</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Divider — OR create your own */}
        <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:16}}>
          <div style={{flex:1,height:1,background:"rgba(255,255,255,0.06)"}}/>
          <span style={{color:"#4a5a6a",fontSize:11,fontWeight:600,letterSpacing:2}}>OR CREATE YOUR OWN</span>
          <div style={{flex:1,height:1,background:"rgba(255,255,255,0.06)"}}/>
        </div>

        {/* Wager Setting — compact card */}
        <div style={{background:"rgba(255,255,255,0.02)",borderRadius:14,border:"1px solid rgba(255,255,255,0.05)",padding:16,marginBottom:16}}>
          <div style={{color:"#5a6a7a",fontSize:10,letterSpacing:2,textTransform:"uppercase",marginBottom:10}}>Set Your Wager</div>
          <div style={{display:"flex",alignItems:"center",background:"rgba(0,0,0,0.2)",borderRadius:10,padding:"4px 14px",border:"1px solid rgba(153,69,255,0.2)"}}>
            <input value={wager} onChange={e=>setWager(e.target.value)} type="number" step="0.01" min="0.01" max="10" style={{flex:1,background:"transparent",border:"none",outline:"none",color:"#14F195",fontSize:26,fontWeight:700,fontFamily:"'Orbitron',sans-serif",padding:"10px 0"}}/>
            <span style={{color:"#5a6a7a",fontSize:15,fontWeight:600}}>SOL</span>
          </div>
          <div style={{display:"flex",gap:6,marginTop:10,flexWrap:"wrap"}}>
            {[0.01,0.05,0.1,0.25,0.5,1.0].map(a=>(
              <button key={a} onClick={()=>setWager(a.toString())} style={{padding:"5px 12px",borderRadius:7,border:parseFloat(wager)===a?"1px solid rgba(20,241,149,0.3)":"1px solid rgba(255,255,255,0.06)",background:parseFloat(wager)===a?"rgba(20,241,149,0.08)":"rgba(255,255,255,0.02)",color:parseFloat(wager)===a?"#14F195":"#5a6a7a",fontSize:12,fontWeight:600,cursor:"pointer"}}>{a}</button>
            ))}
          </div>
        </div>

        {/* Match Economics — streamlined */}
        <div style={{background:"rgba(255,255,255,0.02)",borderRadius:14,border:"1px solid rgba(255,255,255,0.05)",padding:16,marginBottom:20}}>
          <div style={{color:"#5a6a7a",fontSize:10,letterSpacing:2,textTransform:"uppercase",marginBottom:10}}>Match Economics</div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
            <div style={{textAlign:"center",flex:1}}>
              <div style={{color:"#b8c4d4",fontSize:16,fontWeight:600,fontFamily:"'Orbitron',sans-serif"}}>{wagerNum.toFixed(2)}</div>
              <div style={{color:"#5a6a7a",fontSize:10,marginTop:2}}>Your Wager</div>
            </div>
            <div style={{color:"#3a4a5a",fontSize:20}}>+</div>
            <div style={{textAlign:"center",flex:1}}>
              <div style={{color:"#b8c4d4",fontSize:16,fontWeight:600,fontFamily:"'Orbitron',sans-serif"}}>{wagerNum.toFixed(2)}</div>
              <div style={{color:"#5a6a7a",fontSize:10,marginTop:2}}>Opponent</div>
            </div>
            <div style={{color:"#3a4a5a",fontSize:20}}>=</div>
            <div style={{textAlign:"center",flex:1}}>
              <div style={{color:"#14F195",fontSize:18,fontWeight:700,fontFamily:"'Orbitron',sans-serif"}}>{winnerGets.toFixed(2)}</div>
              <div style={{color:"#5a6a7a",fontSize:10,marginTop:2}}>Winner Gets</div>
            </div>
          </div>
          <div style={{display:"flex",justifyContent:"center",gap:16,paddingTop:8,borderTop:"1px solid rgba(255,255,255,0.04)"}}>
            <span style={{color:"#4a5a6a",fontSize:11}}>Pot: {totalPot.toFixed(2)} SOL</span>
            <span style={{color:"#4a5a6a",fontSize:11}}>•</span>
            <span style={{color:"#4a5a6a",fontSize:11}}>Fee: 5% × 2 = {platformFee.toFixed(4)} SOL</span>
          </div>
        </div>

        <button onClick={()=>{if(walletConnected)setScreen("game")}} style={{width:"100%",padding:16,borderRadius:14,border:"none",background:walletConnected?"#14F195":"#2a3a4a",color:walletConnected?"#0a0b14":"#5a6a7a",fontSize:16,fontWeight:700,letterSpacing:1,cursor:walletConnected?"pointer":"not-allowed",fontFamily:"'Rajdhani',sans-serif",boxShadow:walletConnected?"0 4px 24px rgba(20,241,149,0.2)":"none"}}>
          {walletConnected?"Start Match & Deposit":"Connect Wallet to Play"}
        </button>
      </div>
    );
  }

  // ── GAME SCREEN ──
  const pairs=[];for(let i=0;i<hist.length;i+=2)pairs.push({n:Math.floor(i/2)+1,w:hist[i],b:hist[i+1]||""});

  return(
    <div style={{padding:"12px 0",animation:"fadeIn 0.3s ease",position:"relative"}}>
      {promo&&<PromoModal color={promo.color} onSelect={pc=>execMove(promo.from,promo.to,pc)}/>}

      {/* Victory/Defeat celebration overlay */}
      {status!=="playing"&&status!=="Stalemate! Draw."&&(()=>{
        const winnerColor=status.includes("White")?"white":"black";
        const playerWon=winnerColor===playerColor;
        return <VictoryCelebration
          winner={playerWon?"white":"black"}
          payout={playerWon ? winnerGets.toFixed(2) : wagerNum.toFixed(2)}
        />;
      })()}

      {/* Match header — wager info + controls */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"0 16px",marginBottom:6}}>
        <button onClick={()=>{resetGame();setScreen("lobby")}} style={{background:"transparent",border:"none",color:"#9945FF",fontSize:14,fontWeight:600,cursor:"pointer"}}>← Exit</button>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <button onClick={()=>setSoundOn(!soundOn)} style={{background:"rgba(255,255,255,0.04)",border:"1px solid rgba(255,255,255,0.08)",borderRadius:6,padding:"4px 8px",cursor:"pointer",fontSize:14,color:soundOn?"#14F195":"#3a4a5a"}}
          >{soundOn?"🔊":"🔇"}</button>
          <div style={{textAlign:"right"}}>
            <div style={{color:"#5a6a7a",fontSize:9,letterSpacing:1}}>WINNER GETS</div>
            <div style={{color:"#14F195",fontSize:15,fontWeight:700,fontFamily:"'Orbitron',sans-serif"}}>{winnerGets.toFixed(2)} SOL</div>
          </div>
        </div>
      </div>

      {/* Opponent player card (top) */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 16px",margin:"0 12px 4px",borderRadius:10,background:"rgba(255,255,255,0.02)",border:"1px solid rgba(255,255,255,0.05)"}}>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <div style={{width:30,height:30,borderRadius:8,background:aiColor==="white"?"rgba(240,230,255,0.15)":"rgba(26,10,46,0.8)",border:"1px solid rgba(153,69,255,0.2)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:16}}>{aiColor==="white"?"♙":"♟"}</div>
          <div>
            <div style={{color:"#b8c4d4",fontSize:12,fontWeight:600,fontFamily:"monospace"}}>{opponent}</div>
            <div style={{color:"#4a5a6a",fontSize:10}}>Rating: {oppRating} • {aiColor==="white"?"White":"Black"}</div>
          </div>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <div style={{padding:"4px 10px",borderRadius:6,background:turn===aiColor&&status==="playing"?"rgba(20,241,149,0.1)":"rgba(255,255,255,0.03)"}}>
            <span style={{fontFamily:"'Orbitron',sans-serif",fontSize:15,fontWeight:600,color:turn===aiColor&&status==="playing"?"#14F195":"#3a4a5a"}}>{fmt(timer[aiColor])}</span>
          </div>
        </div>
      </div>

      {/* Board */}
      {renderHeroBoard(true)}

      {/* Your player card (bottom) */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 16px",margin:"4px 12px 0",borderRadius:10,background:"rgba(153,69,255,0.04)",border:"1px solid rgba(153,69,255,0.1)"}}>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <div style={{width:30,height:30,borderRadius:8,background:playerColor==="white"?"rgba(240,230,255,0.15)":"rgba(26,10,46,0.8)",border:"1px solid rgba(153,69,255,0.2)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:16}}>{playerColor==="white"?"♙":"♟"}</div>
          <div>
            <div style={{color:"#f0e6ff",fontSize:12,fontWeight:700,fontFamily:"monospace"}}>You (7xK9..m3Fp)</div>
            <div style={{color:"#9945FF",fontSize:10}}>Rating: {myRating} • {playerColor==="white"?"White":"Black"}</div>
          </div>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <div style={{padding:"4px 10px",borderRadius:6,background:turn===playerColor&&status==="playing"?"rgba(20,241,149,0.1)":"rgba(255,255,255,0.03)"}}>
            <span style={{fontFamily:"'Orbitron',sans-serif",fontSize:15,fontWeight:600,color:turn===playerColor&&status==="playing"?"#14F195":"#3a4a5a"}}>{fmt(timer[playerColor])}</span>
          </div>
        </div>
      </div>

      {/* Status / Controls */}
      {status!=="playing"?(
        <div style={{textAlign:"center",padding:"12px 16px"}}>
          <div style={{background:"linear-gradient(135deg,rgba(153,69,255,0.15),rgba(20,241,149,0.1))",borderRadius:12,padding:16,border:"1px solid rgba(153,69,255,0.25)",marginBottom:12}}>
            <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:16,fontWeight:700,color:"#14F195"}}>{status}</div>
            {status==="Stalemate! Draw."&&(
              <div style={{marginTop:10}}>
                <div style={{color:"#b8c4d4",fontSize:12,fontWeight:600,marginBottom:4}}>Wagers Returned</div>
                <div style={{display:"flex",justifyContent:"center",gap:16}}>
                  <div>
                    <div style={{color:"#5a6a7a",fontSize:9,letterSpacing:1}}>YOUR REFUND</div>
                    <div style={{color:"#14F195",fontSize:14,fontWeight:700,fontFamily:"'Orbitron',sans-serif"}}>{(wagerNum * 0.99).toFixed(4)} SOL</div>
                  </div>
                  <div>
                    <div style={{color:"#5a6a7a",fontSize:9,letterSpacing:1}}>DRAW FEE</div>
                    <div style={{color:"#ff6b6b",fontSize:14,fontWeight:700,fontFamily:"'Orbitron',sans-serif"}}>{(wagerNum * 0.01).toFixed(4)} SOL</div>
                  </div>
                </div>
                <div style={{color:"#4a5a6a",fontSize:9,marginTop:6}}>1% draw fee per player • both wagers returned to wallets</div>
              </div>
            )}
          </div>
          <button onClick={()=>{resetGame();setScreen("lobby")}} style={{padding:"10px 28px",borderRadius:10,border:"1px solid rgba(153,69,255,0.2)",background:"rgba(153,69,255,0.06)",color:"#b8a0d4",fontSize:14,fontWeight:600,cursor:"pointer"}}>Back to Lobby</button>
        </div>
      ):(
        <div style={{display:"flex",gap:8,padding:"8px 16px"}}>
          <button onClick={resetGame} style={{flex:1,padding:"10px 0",borderRadius:10,border:"1px solid rgba(153,69,255,0.2)",background:"rgba(153,69,255,0.06)",color:"#b8a0d4",fontSize:13,fontWeight:600,cursor:"pointer"}}>New Game</button>
          <button style={{padding:"10px 16px",borderRadius:10,border:"1px solid rgba(255,80,80,0.2)",background:"rgba(255,80,80,0.06)",color:"#ff5050",fontSize:13,fontWeight:600,cursor:"pointer"}}>Resign</button>
        </div>
      )}

      {/* Move history */}
      <div style={{display:"flex",gap:6,padding:"6px 16px",overflowX:"auto",flexWrap:"nowrap"}}>
        {pairs.map((p,i)=>(
          <div key={i} style={{display:"flex",gap:4,padding:"3px 6px",borderRadius:4,background:i===pairs.length-1?"rgba(153,69,255,0.08)":"rgba(255,255,255,0.02)",flexShrink:0,fontSize:12}}>
            <span style={{color:"#4a5a6a",fontWeight:600}}>{p.n}.</span>
            <span style={{color:"#c8d4e0",fontWeight:500}}>{p.w}</span>
            <span style={{color:"#8090a0"}}>{p.b}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════
// TOURNAMENT MODE
// ════════════════════════════════════════════════════════════
function TournamentMode({walletConnected, balance, setBalance, playerRating, setPlayerRating}) {
  const [phase,setPhase]=useState("upcoming"); // upcoming|registering|sorting|live|playing|completed
  const [registered,setRegistered]=useState(false);
  const [rounds,setRounds]=useState([]);
  const [activeRound,setActiveRound]=useState(0);
  const [champion,setChampion]=useState(null);
  const nextT=useRef(Date.now()+47*60*1000).current;

  // Pool-based registration — all players join one pool, sorted at close
  const [pool,setPool]=useState(0);
  const [assignedBracket,setAssignedBracket]=useState(null); // primary bracket you're in (8|16|32)
  const [allBrackets,setAllBrackets]=useState([]); // all brackets running e.g. [32,8]
  const [missedOut,setMissedOut]=useState(0);
  const [regPosition,setRegPosition]=useState(null);
  const [regTimeLeft,setRegTimeLeft]=useState(15);
  const regTimerRef2=useRef(null);

  // Determine which bracket size fits a given pool
  const getBracketForPool=(total)=>{
    // Fill largest bracket first, then cascade remainders into smaller brackets
    const brackets=[];
    let remaining=total;
    for(const size of [32,16,8]){
      if(remaining>=size){
        brackets.push(size);
        remaining-=size;
      }
    }
    return{brackets,missed:remaining,primary:brackets[0]||null};
  };
  const poolPreview=getBracketForPool(pool);

  // Simulate other players registering
  useEffect(()=>{
    if(phase==="registering"){
      const id=setInterval(()=>{setPool(p=>p+Math.floor(Math.random()*3)+1)},800);
      return()=>clearInterval(id);
    }
  },[phase]);

  // Registration countdown
  useEffect(()=>{
    if(phase==="registering"&&registered){
      regTimerRef2.current=setInterval(()=>{
        setRegTimeLeft(prev=>{
          if(prev<=1){clearInterval(regTimerRef2.current);
            // Close registration — sort into brackets
            setPool(total=>{
              const result=getBracketForPool(total);
              setAllBrackets(result.brackets);
              setAssignedBracket(result.primary); // you're in the biggest bracket (early bird)
              setMissedOut(result.missed);
              setPhase("sorting");return total;
            });return 0;}
          return prev-1;
        });
      },1000);
      return()=>clearInterval(regTimerRef2.current);
    }
  },[phase,registered]);

  const handleRegister=()=>{
    setRegistered(true);
    setPool(prev=>{setRegPosition(prev+1);return prev+1});
  };

  const handleStartFromSort=()=>{
    if(!assignedBracket)return;
    const players=["You (7xK9..m3Fp)",...MOCK_PLAYERS.slice(0,assignedBracket-1)];
    setRounds(generateBracket(players,assignedBracket));
    setPhase("live");setActiveRound(0);
  };

  // Tournament playable game state
  const [tBoard,setTBoard]=useState(clone(INIT));
  const [tTurn,setTTurn]=useState("white");
  const [tSel,setTSel]=useState(null);
  const [tLm,setTLm]=useState([]);
  const [tEp,setTEp]=useState(null);
  const [tCast,setTCast]=useState({K:true,Q:true,k:true,q:true});
  const [tHist,setTHist]=useState([]);
  const [tStatus,setTStatus]=useState("playing");
  const [tLastMv,setTLastMv]=useState(null);
  const [tPromo,setTPromo]=useState(null);
  const [tChk,setTChk]=useState(null);
  const [tTimer,setTTimer]=useState({white:600,black:600});
  const [tTimerOn,setTTimerOn]=useState(false);
  const tTimerRef=useRef(null);
  const [currentOpponent,setCurrentOpponent]=useState(null);
  const [currentMatchIdx,setCurrentMatchIdx]=useState(null);
  const [tPlayerColor,setTPlayerColor]=useState("white");
  const tAiColor=tPlayerColor==="white"?"black":"white";
  const tournamentConfig=BRACKET_CONFIGS[assignedBracket||8];
  const fmtT=s=>`${Math.floor(s/60)}:${(s%60).toString().padStart(2,"0")}`;

  useEffect(()=>{if(tTimerOn&&tStatus==="playing"){tTimerRef.current=setInterval(()=>{setTTimer(p=>{const n={...p,[tTurn]:p[tTurn]-1};if(n[tTurn]<=0){clearInterval(tTimerRef.current);setTStatus(tTurn==="white"?"Black wins on time!":"White wins on time!");setTTimerOn(false);return{...p,[tTurn]:0}}return n})},1000)}return()=>clearInterval(tTimerRef.current)},[tTimerOn,tTurn,tStatus]);

  useEffect(()=>{if(tTurn===tAiColor&&tStatus==="playing"&&phase==="playing"){const delay=600+Math.random()*1400;const isAiBlk=tAiColor==="black";const aiPC=isAiBlk?isB:isW;const plPC=isAiBlk?isW:isB;const promoR=isAiBlk?7:0;const promoC=isAiBlk?"q":"Q";const chkTgt=isAiBlk?"white":"black";const tid=setTimeout(()=>{const allMoves=[];for(let r=0;r<8;r++)for(let c=0;c<8;c++){const p=tBoard[r][c];if(p&&aiPC(p)){getLM(tBoard,r,c,tEp,tCast).forEach(([tr,tc])=>allMoves.push({from:[r,c],to:[tr,tc]}))}}if(allMoves.length===0)return;let chosen=null;const caps=allMoves.filter(m=>tBoard[m.to[0]][m.to[1]]&&plPC(tBoard[m.to[0]][m.to[1]]));if(caps.length>0)chosen=caps[Math.floor(Math.random()*caps.length)];if(!chosen){const chks=allMoves.filter(m=>inCheck(mkMv(tBoard,m.from,m.to,tEp),chkTgt));if(chks.length>0)chosen=chks[Math.floor(Math.random()*chks.length)]}if(!chosen)chosen=allMoves[Math.floor(Math.random()*allMoves.length)];const piece=tBoard[chosen.from[0]][chosen.from[1]];if(piece.toLowerCase()==="p"&&chosen.to[0]===promoR)tExecMove(chosen.from,chosen.to,promoC);else tExecMove(chosen.from,chosen.to,null)},delay);return()=>clearTimeout(tid)}},[tTurn,tStatus,phase,tAiColor]);

  const tExecMove=(from,to,promoPc)=>{const p=tBoard[from[0]][from[1]];let nb=mkMv(tBoard,from,to,tEp);if(promoPc)nb[to[0]][to[1]]=promoPc;const nc={...tCast};const tp=p.toLowerCase();const color=tTurn;if(tp==="k"){if(color==="white"){nc.K=false;nc.Q=false}else{nc.k=false;nc.q=false}}if(tp==="r"){if(from[0]===7&&from[1]===0)nc.Q=false;if(from[0]===7&&from[1]===7)nc.K=false;if(from[0]===0&&from[1]===0)nc.q=false;if(from[0]===0&&from[1]===7)nc.k=false}let nep=null;if(tp==="p"&&Math.abs(to[0]-from[0])===2)nep=[(from[0]+to[0])/2,from[1]];const captured=tBoard[to[0]][to[1]];let notation="";if(tp==="k"&&Math.abs(to[1]-from[1])===2)notation=to[1]===6?"O-O":"O-O-O";else{if(tp!=="p")notation+=tp.toUpperCase();if(captured){if(tp==="p")notation+=FILES[from[1]];notation+="x"}notation+=toAlg(to[0],to[1]);if(promoPc)notation+="="+promoPc.toUpperCase()}const next=color==="white"?"black":"white";const ic=inCheck(nb,next);const hm=hasLM(nb,next,nep,nc);if(ic)notation+=hm?"+":"#";if(ic&&!hm)SoundEngine.checkmate();else if(ic)SoundEngine.check();else if(captured)SoundEngine.capture();else SoundEngine.move();setTBoard(nb);setTCast(nc);setTEp(nep);setTLastMv({from,to});setTSel(null);setTLm([]);setTHist(h=>[...h,notation]);setTPromo(null);if(ic&&!hm){setTStatus(`Checkmate! ${color==="white"?"White":"Black"} wins!`);setTChk(next);setTTimerOn(false)}else if(!ic&&!hm){setTStatus("Stalemate! Draw.");setTTimerOn(false)}else{setTChk(ic?next:null);setTTurn(next)}};

  const tHandleSq=(r,c)=>{if(tStatus!=="playing"||tTurn!==tPlayerColor)return;const p=tBoard[r][c];if(tSel){const[sr,sc]=tSel;if(sr===r&&sc===c){setTSel(null);setTLm([]);return}const legal=tLm.some(([mr,mc])=>mr===r&&mc===c);if(legal){const mp=tBoard[sr][sc];if(mp.toLowerCase()==="p"&&(r===0||r===7)){setTPromo({from:[sr,sc],to:[r,c],color:tTurn});return}tExecMove([sr,sc],[r,c],null)}else if(p&&isAlly(p,tTurn)){SoundEngine.select();setTSel([r,c]);setTLm(getLM(tBoard,r,c,tEp,tCast))}else{setTSel(null);setTLm([])}}else if(p&&isAlly(p,tTurn)){SoundEngine.init().then(()=>SoundEngine.select());setTSel([r,c]);setTLm(getLM(tBoard,r,c,tEp,tCast));if(!tTimerOn){setTTimerOn(true);if(tHist.length===0)SoundEngine.gameStart()}}};

  // Auto-start tournament timer when playing black (AI moves first)
  useEffect(()=>{
    if(phase==="playing"&&!tTimerOn&&tTurn===tAiColor&&tStatus==="playing"&&tHist.length===0){
      setTTimerOn(true);SoundEngine.init().then(()=>SoundEngine.gameStart());
    }
  },[phase,tTurn,tTimerOn,tStatus,tHist.length,tAiColor]);

  const resetTGame=()=>{setTBoard(clone(INIT));setTTurn("white");setTSel(null);setTLm([]);setTEp(null);setTCast({K:true,Q:true,k:true,q:true});setTHist([]);setTStatus("playing");setTLastMv(null);setTPromo(null);setTChk(null);setTTimer({white:600,black:600});setTTimerOn(false);clearInterval(tTimerRef.current);setTPlayerColor(Math.random()>0.5?"white":"black")};

  const sqSize="min(44px, calc((100vw - 26px) / 8))";
  const renderTBoard=()=>{const flipped=tPlayerColor==="black";const rows=flipped?[7,6,5,4,3,2,1,0]:[0,1,2,3,4,5,6,7];const cols=flipped?[7,6,5,4,3,2,1,0]:[0,1,2,3,4,5,6,7];const rkL=flipped?"12345678".split(""):"87654321".split("");const flL=flipped?"hgfedcba".split(""):"abcdefgh".split("");return(<div style={{display:"flex",justifyContent:"center"}}><div><div style={{borderRadius:12,overflow:"hidden",boxShadow:"0 20px 60px rgba(0,0,0,0.5),0 0 50px rgba(153,69,255,0.08)",border:"1px solid rgba(153,69,255,0.15)"}}>{rows.map((r,ri)=>(<div key={r} style={{display:"flex"}}><div style={{width:18,display:"flex",alignItems:"center",justifyContent:"center",color:"#5a6a7a",fontSize:10,fontWeight:600}}>{rkL[ri]}</div>{cols.map(c=>{const p=tBoard[r][c];const lt=(r+c)%2===0;const isSel=tSel&&tSel[0]===r&&tSel[1]===c;const isLeg=tLm.some(([mr,mc])=>mr===r&&mc===c);const isLF=tLastMv&&tLastMv.from[0]===r&&tLastMv.from[1]===c;const isLT=tLastMv&&tLastMv.to[0]===r&&tLastMv.to[1]===c;const isChk=tChk&&p&&p.toLowerCase()==="k"&&((tChk==="white"&&isW(p))||(tChk==="black"&&isB(p)));let bg=lt?"#525974":"#272a3c";if(isLF||isLT)bg=lt?"#3d2d5e":"#2d1d4e";if(isSel)bg="#4a2d7e";if(isChk)bg="#6e1a1a";return(<div key={c} onClick={()=>tHandleSq(r,c)} style={{width:sqSize,height:sqSize,display:"flex",alignItems:"center",justifyContent:"center",position:"relative",cursor:"pointer",background:bg,transition:"background 0.15s"}}>{isLeg&&<div style={{position:"absolute",width:p?"80%":6,height:p?"80%":6,borderRadius:"50%",background:p?"transparent":"rgba(20,241,149,0.45)",border:p?"2px solid rgba(20,241,149,0.5)":"none",zIndex:1}}/>}{p&&<div style={{zIndex:2,transform:isSel?"scale(1.15)":"scale(1)",transition:"transform 0.1s"}}><PieceIcon piece={p} size={30}/></div>}</div>)})}</div>))}</div><div style={{display:"flex",paddingLeft:18}}>{flL.map(f=>(<div key={f} style={{width:sqSize,textAlign:"center",color:"#5a6a7a",fontSize:10,fontWeight:600,paddingTop:3}}>{f}</div>))}</div></div></div>)};

  const simOtherMatches=(roundData,ri)=>{const nr=roundData.map(r=>({...r,matches:r.matches.map(m=>({...m}))}));const round=nr[ri],next=nr[ri+1];round.matches.forEach((m,mi)=>{if(m.p1.startsWith("You")||m.p2.startsWith("You"))return;if(m.p1!=="TBD"&&m.p2!=="TBD"&&!m.winner){m.winner=Math.random()>0.5?m.p1:m.p2;m.status="completed";m.score=Math.random()>0.3?"Checkmate":"Timeout";if(next){const ni=Math.floor(mi/2);if(mi%2===0)next.matches[ni].p1=m.winner;else next.matches[ni].p2=m.winner}}});return nr};

  const startTournamentMatch=()=>{const round=rounds[activeRound];const mi=round.matches.findIndex(m=>m.p1.startsWith("You")||m.p2.startsWith("You"));if(mi===-1)return;const myMatch=round.matches[mi];const opp=myMatch.p1.startsWith("You")?myMatch.p2:myMatch.p1;setCurrentOpponent(opp);setCurrentMatchIdx(mi);resetTGame();setPhase("playing")};

  const handleMatchComplete=(playerWon)=>{
    // Update Elo rating
    const oppR=MOCK_RATINGS[currentOpponent]||800;
    const newRating=calcElo(playerRating,oppR,playerWon);
    setPlayerRating(newRating);

    const nr=rounds.map(r=>({...r,matches:r.matches.map(m=>({...m}))}));const round=nr[activeRound];const m=round.matches[currentMatchIdx];const myName=m.p1.startsWith("You")?m.p1:m.p2;m.winner=playerWon?myName:currentOpponent;m.status="completed";m.score="Checkmate";const next=nr[activeRound+1];if(next){const ni=Math.floor(currentMatchIdx/2);if(currentMatchIdx%2===0)next.matches[ni].p1=m.winner;else next.matches[ni].p2=m.winner}const finalRounds=simOtherMatches(nr,activeRound);if(!playerWon){setRounds(finalRounds);setChampion(null);setPhase("completed")}else if(activeRound>=tournamentConfig.rounds-1){setRounds(finalRounds);setChampion(myName);setPhase("completed")}else{setRounds(finalRounds);setActiveRound(p=>p+1);setPhase("live")}
  };

  const resetAll=()=>{
    setPhase("upcoming");setRegistered(false);setRounds([]);setActiveRound(0);setChampion(null);
    setCurrentOpponent(null);setCurrentMatchIdx(null);resetTGame();
    setPool(0);setAllBrackets([]);setAssignedBracket(null);setMissedOut(0);setRegPosition(null);setRegTimeLeft(15);
  };

  // ── PLAYING PHASE — tournament chess game ──
  if(phase==="playing"){
    const pairs=[];for(let i=0;i<tHist.length;i+=2)pairs.push({n:Math.floor(i/2)+1,w:tHist[i],b:tHist[i+1]||""});
    const roundName=rounds[activeRound]?.name||`Round ${activeRound+1}`;
    const winColor=tStatus.includes("White")?"white":"black";const playerWon=winColor===tPlayerColor;const gameOver=tStatus!=="playing";
    return(<div style={{padding:"12px 0",animation:"fadeIn 0.3s ease",position:"relative"}}>
      {tPromo&&<PromoModal color={tTurn} onSelect={pc=>tExecMove(tPromo.from,tPromo.to,pc)}/>}
      {gameOver&&!tStatus.includes("Draw")&&<VictoryCelebration winner={playerWon?"white":"black"} payout={playerWon&&activeRound>=tournamentConfig.rounds-1?tournamentConfig.prize.toFixed(1):null}/>}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 16px",margin:"0 12px 4px",borderRadius:10,background:"rgba(255,255,255,0.02)",border:"1px solid rgba(255,255,255,0.05)"}}><div style={{display:"flex",alignItems:"center",gap:8}}><div style={{width:30,height:30,borderRadius:8,background:tAiColor==="white"?"rgba(240,230,255,0.15)":"rgba(26,10,46,0.8)",border:"1px solid rgba(153,69,255,0.2)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:16}}>{tAiColor==="white"?"♙":"♟"}</div><div><div style={{color:"#b8c4d4",fontSize:12,fontWeight:600,fontFamily:"monospace"}}>{currentOpponent}</div><div style={{color:"#4a5a6a",fontSize:10}}>Rating: <span style={{color:"#9945FF",fontWeight:600}}>⚡{MOCK_RATINGS[currentOpponent]||800}</span> • {tAiColor==="white"?"White":"Black"}</div></div></div><div style={{padding:"4px 10px",borderRadius:6,background:tTurn===tAiColor&&tStatus==="playing"?"rgba(20,241,149,0.1)":"rgba(255,255,255,0.03)"}}><span style={{fontFamily:"'Orbitron',sans-serif",fontSize:15,fontWeight:600,color:tTurn===tAiColor&&tStatus==="playing"?"#14F195":"#3a4a5a"}}>{fmtT(tTimer[tAiColor])}</span></div></div>
      {renderTBoard()}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 16px",margin:"4px 12px 0",borderRadius:10,background:"rgba(153,69,255,0.04)",border:"1px solid rgba(153,69,255,0.1)"}}><div style={{display:"flex",alignItems:"center",gap:8}}><div style={{width:30,height:30,borderRadius:8,background:tPlayerColor==="white"?"rgba(240,230,255,0.15)":"rgba(26,10,46,0.8)",border:"1px solid rgba(153,69,255,0.2)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:16}}>{tPlayerColor==="white"?"♙":"♟"}</div><div><div style={{color:"#f0e6ff",fontSize:12,fontWeight:700,fontFamily:"monospace"}}>You (7xK9..m3Fp)</div><div style={{color:"#9945FF",fontSize:10}}>Rating: <span style={{fontWeight:600}}>⚡{playerRating}</span> • {tPlayerColor==="white"?"White":"Black"}</div></div></div><div style={{padding:"4px 10px",borderRadius:6,background:tTurn===tPlayerColor&&tStatus==="playing"?"rgba(20,241,149,0.1)":"rgba(255,255,255,0.03)"}}><span style={{fontFamily:"'Orbitron',sans-serif",fontSize:15,fontWeight:600,color:tTurn===tPlayerColor&&tStatus==="playing"?"#14F195":"#3a4a5a"}}>{fmtT(tTimer[tPlayerColor])}</span></div></div>
      <div style={{textAlign:"center",padding:"8px 16px 4px"}}><div style={{display:"inline-block",padding:"3px 12px",borderRadius:20,background:"rgba(255,215,0,0.1)",border:"1px solid rgba(255,215,0,0.2)",marginBottom:4}}><span style={{color:"#FFD700",fontSize:10,fontWeight:700,letterSpacing:2}}>🏆 {roundName}</span></div><div style={{color:"#5a6a7a",fontSize:11}}>Tournament Match • {assignedBracket||8}-Player Bracket</div></div>
      {gameOver?(<div style={{textAlign:"center",padding:"12px 16px"}}><div style={{background:"linear-gradient(135deg,rgba(153,69,255,0.15),rgba(20,241,149,0.1))",borderRadius:12,padding:16,border:"1px solid rgba(153,69,255,0.25)",marginBottom:12}}><div style={{fontFamily:"'Orbitron',sans-serif",fontSize:16,fontWeight:700,color:tStatus.includes("Draw")?"#FFD700":playerWon?"#14F195":"#ff6b6b"}}>{tStatus}</div>{tStatus.includes("Draw")&&(<div style={{marginTop:10}}><div style={{color:"#FFD700",fontSize:13,fontWeight:700,marginBottom:6}}>⚔ BLITZ TIEBREAK</div><div style={{display:"flex",gap:8,justifyContent:"center",marginBottom:8}}>{[{label:"TIEBREAK 1",time:"1:00",desc:"1 min each"},{label:"TIEBREAK 2",time:"0:30",desc:"Armageddon"}].map((tb,i)=>(<div key={i} style={{padding:"8px 12px",borderRadius:8,background:"rgba(255,215,0,0.06)",border:"1px solid rgba(255,215,0,0.12)",flex:1}}><div style={{color:"#FFD700",fontSize:9,fontWeight:600,letterSpacing:1}}>{tb.label}</div><div style={{fontFamily:"'Orbitron',sans-serif",fontSize:16,fontWeight:700,color:"#f0e6ff",marginTop:2}}>{tb.time}</div><div style={{color:"#5a6a7a",fontSize:8,marginTop:2}}>{tb.desc}</div></div>))}</div><div style={{color:"#5a6a7a",fontSize:9,lineHeight:1.5}}>If Tiebreak 1 draws → Armageddon (Black gets draw odds)<br/>No extra fees • Same match escrow</div></div>)}</div><button onClick={()=>{if(tStatus.includes("Draw")){resetTGame();setTTimer({white:60,black:60});setTPlayerColor(Math.random()>0.5?"white":"black")}else{handleMatchComplete(playerWon)}}} style={{width:"100%",padding:14,borderRadius:14,border:"none",background:playerWon?"linear-gradient(135deg,#9945FF,#14F195)":tStatus.includes("Draw")?"linear-gradient(135deg,rgba(255,215,0,0.3),rgba(255,215,0,0.15))":"rgba(255,255,255,0.05)",color:playerWon?"#fff":tStatus.includes("Draw")?"#FFD700":"#b8c4d4",fontSize:14,fontWeight:700,letterSpacing:2,cursor:"pointer",textTransform:"uppercase",boxShadow:playerWon?"0 4px 24px rgba(153,69,255,0.3)":tStatus.includes("Draw")?"0 4px 24px rgba(255,215,0,0.15)":"none"}}>{tStatus.includes("Draw")?"⚡ START 1-MIN BLITZ TIEBREAK":playerWon?(activeRound>=tournamentConfig.rounds-1?"🏆 Claim Championship!":"⚡ Next Round →"):"Back to Tournament"}</button></div>):(<div style={{display:"flex",gap:6,padding:"6px 16px",overflowX:"auto",flexWrap:"nowrap"}}>{pairs.map((p,i)=>(<div key={i} style={{display:"flex",gap:4,padding:"3px 6px",borderRadius:4,background:i===pairs.length-1?"rgba(153,69,255,0.08)":"rgba(255,255,255,0.02)",flexShrink:0,fontSize:12}}><span style={{color:"#4a5a6a",fontWeight:600}}>{p.n}.</span><span style={{color:"#c8d4e0",fontWeight:500}}>{p.w}</span><span style={{color:"#8090a0"}}>{p.b}</span></div>))}</div>)}
    </div>);
  }

  return(
    <div style={{padding:20,animation:"fadeIn 0.4s ease"}}>
      {/* Header */}
      <div style={{textAlign:"center",marginBottom:28}}>
        <div style={{display:"inline-block",padding:"3px 14px",borderRadius:20,background:"rgba(153,69,255,0.1)",border:"1px solid rgba(153,69,255,0.2)",fontSize:9,color:"#9945FF",letterSpacing:3,textTransform:"uppercase",fontWeight:600,marginBottom:10}}>Tournament Mode</div>
        <h1 style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:44,margin:0,letterSpacing:5,background:"linear-gradient(135deg,#9945FF,#14F195)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",lineHeight:1.1}}>SOL CHESS ARENA</h1>
        <p style={{color:"#4a5a6a",fontSize:12,letterSpacing:2,marginTop:4}}>EVERY 3 HOURS • WINNER TAKES ALL • AUTO-FILL BRACKETS</p>
      </div>

      {/* ── UPCOMING ── */}
      {phase==="upcoming"&&(
        <>
          <div style={{background:"rgba(255,255,255,0.02)",borderRadius:14,border:"1px solid rgba(255,255,255,0.05)",padding:24,textAlign:"center",marginBottom:20}}>
            <div style={{color:"#5a6a7a",fontSize:10,letterSpacing:3,textTransform:"uppercase",marginBottom:14}}>Next Tournament In</div>
            <Countdown target={nextT}/>
          </div>

          {/* Auto-fill explanation */}
          <div style={{background:"rgba(153,69,255,0.06)",borderRadius:14,border:"1px solid rgba(153,69,255,0.15)",padding:16,marginBottom:20}}>
            <div style={{color:"#9945FF",fontSize:11,letterSpacing:2,textTransform:"uppercase",marginBottom:10,fontWeight:600}}>How Brackets Fill</div>
            <div style={{display:"flex",alignItems:"center",gap:8,justifyContent:"center"}}>
              {[32,16,8].map((size,i)=>(
                <div key={size} style={{display:"flex",alignItems:"center",gap:8}}>
                  <div style={{textAlign:"center",padding:"10px 16px",borderRadius:10,background:i===0?"rgba(20,241,149,0.08)":"rgba(255,255,255,0.02)",border:i===0?"1px solid rgba(20,241,149,0.2)":"1px solid rgba(255,255,255,0.05)"}}>
                    <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:18,fontWeight:700,color:i===0?"#14F195":"#5a6a7a"}}>{size}</div>
                    <div style={{fontSize:9,color:"#5a6a7a"}}>players</div>
                    <div style={{fontSize:12,fontWeight:700,color:i===0?"#14F195":"#4a5a6a",fontFamily:"'Orbitron',sans-serif",marginTop:2}}>{BRACKET_CONFIGS[size].prize} SOL</div>
                  </div>
                  {i<2&&<span style={{color:"#3a4a5a",fontSize:16}}>→</span>}
                </div>
              ))}
            </div>
            <div style={{color:"#5a6a7a",fontSize:12,textAlign:"center",marginTop:10}}>
              32-player bracket fills first, then overflow → 16 → 8
            </div>
          </div>

          {/* Info grid */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:20}}>
            {[{v:"0.2 SOL",l:"Entry Fee"},{v:"10 min",l:"Per Player"},{v:"30 min",l:"Per Round"}].map(({v,l})=>(
              <div key={l} style={{background:"rgba(255,255,255,0.02)",borderRadius:10,border:"1px solid rgba(255,255,255,0.05)",padding:14,textAlign:"center"}}>
                <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:14,fontWeight:600,color:"#f0e6ff"}}>{v}</div>
                <div style={{fontSize:10,color:"#5a6a7a",marginTop:2}}>{l}</div>
              </div>
            ))}
          </div>

          <button onClick={()=>setPhase("registering")} style={{width:"100%",padding:16,borderRadius:14,border:"none",background:"linear-gradient(135deg,#9945FF,#7a35dd)",color:"#fff",fontSize:16,fontWeight:700,letterSpacing:2,cursor:"pointer",textTransform:"uppercase",boxShadow:"0 4px 24px rgba(153,69,255,0.3)"}}>
            Open Registration
          </button>
        </>
      )}

      {/* ── REGISTERING — pool-based ── */}
      {phase==="registering"&&(
        <>
          {/* Registration countdown */}
          <div style={{background:"rgba(255,255,255,0.02)",borderRadius:14,border:"1px solid rgba(255,255,255,0.05)",padding:20,textAlign:"center",marginBottom:20}}>
            <div style={{color:"#5a6a7a",fontSize:10,letterSpacing:3,textTransform:"uppercase",marginBottom:10}}>Registration {registered?"Closes In":"Open"}</div>
            {registered?(
              <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:36,fontWeight:700,color:regTimeLeft<=5?"#ff6b6b":"#f0e6ff"}}>{regTimeLeft}s</div>
            ):(
              <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:18,color:"#5a6a7a"}}>Register to start countdown</div>
            )}
          </div>

          {/* Live player pool */}
          <div style={{background:"rgba(153,69,255,0.06)",borderRadius:14,border:"1px solid rgba(153,69,255,0.15)",padding:20,marginBottom:20,textAlign:"center"}}>
            <div style={{color:"#9945FF",fontSize:10,letterSpacing:2,textTransform:"uppercase",marginBottom:8,fontWeight:600}}>Player Pool</div>
            <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:48,fontWeight:700,color:"#f0e6ff"}}>{pool}</div>
            <div style={{fontSize:12,color:"#5a6a7a",marginTop:4}}>players registered</div>
            {regPosition&&(
              <div style={{marginTop:8,padding:"4px 12px",borderRadius:20,background:"rgba(20,241,149,0.08)",border:"1px solid rgba(20,241,149,0.15)",display:"inline-block"}}>
                <span style={{color:"#14F195",fontSize:11,fontWeight:600}}>Your position: #{regPosition}</span>
                <span style={{color:"#5a6a7a",fontSize:11,marginLeft:6}}>• Early bird priority</span>
              </div>
            )}
          </div>

          {/* Bracket projection */}
          <div style={{background:"rgba(255,255,255,0.02)",borderRadius:14,border:"1px solid rgba(255,255,255,0.05)",padding:16,marginBottom:20}}>
            <div style={{color:"#5a6a7a",fontSize:10,letterSpacing:2,textTransform:"uppercase",marginBottom:12,fontWeight:600,textAlign:"center"}}>Projected Brackets</div>
            <div style={{display:"flex",gap:8,justifyContent:"center"}}>
              {[32,16,8].map(size=>{
                const isActive=poolPreview.brackets.includes(size);
                return(
                  <div key={size} style={{flex:1,maxWidth:100,textAlign:"center",padding:"12px 8px",borderRadius:10,background:isActive?"rgba(20,241,149,0.08)":"rgba(255,255,255,0.02)",border:isActive?"1px solid rgba(20,241,149,0.25)":"1px solid rgba(255,255,255,0.05)",transition:"all 0.3s"}}>
                    <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:20,fontWeight:700,color:isActive?"#14F195":"#3a4a5a"}}>{size}</div>
                    <div style={{fontSize:9,color:"#5a6a7a",margin:"2px 0"}}>players</div>
                    <div style={{fontSize:11,fontWeight:700,color:isActive?"#14F195":"#4a5a6a",fontFamily:"'Orbitron',sans-serif"}}>{BRACKET_CONFIGS[size].prize} SOL</div>
                    {isActive&&<div style={{fontSize:8,color:"#14F195",marginTop:4,fontWeight:600}}>{size===poolPreview.primary?"YOUR BRACKET":"RUNNING"}</div>}
                  </div>
                );
              })}
            </div>
            {poolPreview.brackets.length>1&&(
              <div style={{textAlign:"center",marginTop:10,fontSize:11,color:"#14F195"}}>
                {poolPreview.brackets.length} tournaments running! ({poolPreview.brackets.join(" + ")} player brackets)
              </div>
            )}
            {poolPreview.missed>0&&poolPreview.primary&&(
              <div style={{textAlign:"center",marginTop:6,fontSize:11,color:"#5a6a7a"}}>
                {poolPreview.missed} player{poolPreview.missed>1?"s":""} would miss out • <span style={{color:"#9945FF"}}>First registered = priority</span>
              </div>
            )}
            {!poolPreview.primary&&pool>0&&(
              <div style={{textAlign:"center",marginTop:10,fontSize:11,color:"#ff6b6b"}}>Need at least 8 players for a tournament</div>
            )}
          </div>

          {/* Register button */}
          {!registered?(
            <button onClick={handleRegister} disabled={!walletConnected} style={{width:"100%",padding:16,borderRadius:14,border:"none",background:walletConnected?"#14F195":"#2a3a4a",color:walletConnected?"#0a0b14":"#5a6a7a",fontSize:16,fontWeight:700,letterSpacing:1,cursor:walletConnected?"pointer":"not-allowed",boxShadow:walletConnected?"0 4px 24px rgba(20,241,149,0.2)":"none"}}>
              {walletConnected?"Register — 0.2 SOL Entry":"Connect Wallet to Register"}
            </button>
          ):(
            <div style={{background:"rgba(20,241,149,0.08)",borderRadius:12,border:"1px solid rgba(20,241,149,0.2)",padding:14,textAlign:"center"}}>
              <span style={{color:"#14F195",fontWeight:600}}>✓ Registered!</span>
              <span style={{color:"#5a6a7a",marginLeft:8,fontSize:12}}>Waiting for registration to close...</span>
            </div>
          )}
        </>
      )}

      {/* ── SORTING — bracket assignment result ── */}
      {phase==="sorting"&&(
        <>
          {assignedBracket?(
            <div style={{textAlign:"center",marginBottom:20}}>
              <div style={{background:"linear-gradient(135deg,rgba(153,69,255,0.12),rgba(20,241,149,0.08))",borderRadius:14,border:"1px solid rgba(20,241,149,0.25)",padding:24,marginBottom:16}}>
                <div style={{color:"#5a6a7a",fontSize:10,letterSpacing:3,textTransform:"uppercase",marginBottom:12}}>Registration Closed • {pool} Players Registered</div>

                {/* All brackets running */}
                <div style={{display:"flex",gap:10,justifyContent:"center",marginBottom:12}}>
                  {allBrackets.map((size,i)=>(
                    <div key={size} style={{padding:"12px 18px",borderRadius:12,background:i===0?"rgba(20,241,149,0.1)":"rgba(153,69,255,0.08)",border:i===0?"1px solid rgba(20,241,149,0.3)":"1px solid rgba(153,69,255,0.2)"}}>
                      <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:22,fontWeight:700,color:i===0?"#14F195":"#9945FF"}}>{size}</div>
                      <div style={{fontSize:9,color:"#5a6a7a"}}>players</div>
                      <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:13,fontWeight:700,color:i===0?"#14F195":"#9945FF",marginTop:2}}>{BRACKET_CONFIGS[size].prize} SOL</div>
                      {i===0&&<div style={{fontSize:8,color:"#14F195",marginTop:4,fontWeight:700}}>YOUR BRACKET</div>}
                    </div>
                  ))}
                </div>

                {allBrackets.length>1&&(
                  <div style={{fontSize:12,color:"#b8c4d4",marginBottom:4}}>
                    {allBrackets.length} tournaments running simultaneously!
                  </div>
                )}

                {missedOut>0&&(
                  <div style={{fontSize:12,color:"#5a6a7a",marginTop:6}}>
                    {missedOut} player{missedOut>1?"s":""} missed out (registered too late) — entry refunded
                  </div>
                )}
              </div>
              <div style={{background:"rgba(20,241,149,0.06)",borderRadius:10,border:"1px solid rgba(20,241,149,0.15)",padding:12,marginBottom:16}}>
                <span style={{color:"#14F195",fontWeight:700}}>✓ You're in the {assignedBracket}-player bracket!</span>
                <span style={{color:"#5a6a7a",marginLeft:6,fontSize:12}}>Position #{regPosition} — early bird secured</span>
              </div>
              <button onClick={handleStartFromSort} style={{width:"100%",padding:16,borderRadius:14,border:"none",background:"linear-gradient(135deg,#9945FF,#14F195)",color:"#fff",fontSize:16,fontWeight:700,letterSpacing:2,cursor:"pointer",textTransform:"uppercase",boxShadow:"0 4px 30px rgba(153,69,255,0.3)"}}>
                🏆 Enter Tournament
              </button>
            </div>
          ):(
            <div style={{textAlign:"center",marginBottom:20}}>
              <div style={{background:"rgba(255,107,107,0.08)",borderRadius:14,border:"1px solid rgba(255,107,107,0.2)",padding:24,marginBottom:16}}>
                <div style={{fontSize:36,marginBottom:6}}>😔</div>
                <div style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:24,letterSpacing:4,color:"#ff6b6b"}}>TOURNAMENT CANCELLED</div>
                <div style={{color:"#5a6a7a",fontSize:13,marginTop:6}}>Only {pool} players registered — need at least 8</div>
                <div style={{color:"#5a6a7a",fontSize:12,marginTop:4}}>Your 0.2 SOL entry has been refunded</div>
              </div>
              <button onClick={resetAll} style={{width:"100%",padding:14,borderRadius:14,border:"1px solid rgba(153,69,255,0.2)",background:"rgba(153,69,255,0.06)",color:"#b8a0d4",fontSize:14,fontWeight:600,cursor:"pointer"}}>← Back to Tournament Lobby</button>
            </div>
          )}
        </>
      )}

      {/* ── LIVE — between matches, showing bracket ── */}
      {phase==="live"&&(
        <>
          <div style={{textAlign:"center",marginBottom:16,padding:"8px 16px",background:"rgba(20,241,149,0.06)",borderRadius:10,border:"1px solid rgba(20,241,149,0.15)",display:"flex",alignItems:"center",justifyContent:"center",gap:8}}>
            <div style={{width:8,height:8,borderRadius:"50%",background:"#14F195",animation:"pulse 1.5s infinite"}}/>
            <span style={{color:"#14F195",fontWeight:600,fontSize:12,letterSpacing:2,textTransform:"uppercase"}}>
              {rounds[activeRound]?.name} — Your Match is Next
            </span>
          </div>

          {/* Bracket view — only show current + future rounds */}
          <div style={{overflowX:"auto",paddingBottom:12,marginBottom:16}}>
            <div style={{display:"flex",gap:16,alignItems:"flex-start"}}>
              {rounds.slice(activeRound).map((round,i)=>{
                const ri=activeRound+i;
                return(
                <div key={ri} style={{flex:"0 0 auto",minWidth:150}}>
                  <div style={{color:ri===activeRound?"#9945FF":"#5a6a7a",fontSize:10,letterSpacing:2,textTransform:"uppercase",marginBottom:10,fontWeight:600,textAlign:"center"}}>{round.name}</div>
                  <div style={{display:"flex",flexDirection:"column",gap:6,justifyContent:"space-around",minHeight:round.matches.length*62}}>
                    {round.matches.map(m=>(
                      <BracketMatch key={m.id} match={m} isActive={ri===activeRound&&!m.winner&&(m.p1.startsWith("You")||m.p2.startsWith("You"))} playerRating={playerRating}/>
                    ))}
                  </div>
                </div>
              )})}
            </div>
          </div>

          <button onClick={startTournamentMatch} style={{width:"100%",padding:16,borderRadius:14,border:"none",background:"linear-gradient(135deg,#FFD700,#FF8C00)",color:"#0a0b14",fontSize:16,fontWeight:700,letterSpacing:2,cursor:"pointer",textTransform:"uppercase",boxShadow:"0 4px 24px rgba(255,215,0,0.3)"}}>
            ⚔ Play {rounds[activeRound]?.name} Match
          </button>
        </>
      )}

      {/* ── COMPLETED ── */}
      {phase==="completed"&&(
        <>
          {champion?(
            <div style={{textAlign:"center",marginBottom:20,padding:24,background:"linear-gradient(135deg,rgba(153,69,255,0.12),rgba(20,241,149,0.08))",borderRadius:14,border:"1px solid rgba(20,241,149,0.25)"}}>
              <div style={{fontSize:44,marginBottom:6}}>🏆</div>
              <div style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:24,letterSpacing:4,color:"#14F195"}}>CHAMPION</div>
              <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:16,fontWeight:700,color:"#f0e6ff",marginTop:4}}>{champion}</div>
              <div style={{marginTop:10,fontFamily:"'Orbitron',sans-serif",fontSize:22,fontWeight:700,color:"#14F195"}}>+{tournamentConfig.prize} SOL</div>
            </div>
          ):(
            <div style={{textAlign:"center",marginBottom:20,padding:24,background:"rgba(255,107,107,0.08)",borderRadius:14,border:"1px solid rgba(255,107,107,0.2)"}}>
              <div style={{fontSize:44,marginBottom:6}}>💔</div>
              <div style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:24,letterSpacing:4,color:"#ff6b6b"}}>ELIMINATED</div>
              <div style={{color:"#5a6a7a",fontSize:13,marginTop:6}}>Better luck next tournament!</div>
            </div>
          )}

          {/* Final bracket — show from the round you reached */}
          <div style={{overflowX:"auto",paddingBottom:12,marginBottom:16}}>
            <div style={{display:"flex",gap:16,alignItems:"flex-start"}}>
              {rounds.slice(Math.max(0,activeRound-1)).map((round,i)=>{
                const ri=Math.max(0,activeRound-1)+i;
                return(
                <div key={ri} style={{flex:"0 0 auto",minWidth:150}}>
                  <div style={{color:ri===activeRound?"#9945FF":"#5a6a7a",fontSize:10,letterSpacing:2,textTransform:"uppercase",marginBottom:10,fontWeight:600,textAlign:"center"}}>{round.name}</div>
                  <div style={{display:"flex",flexDirection:"column",gap:6,justifyContent:"space-around",minHeight:round.matches.length*62}}>
                    {round.matches.map(m=>(
                      <BracketMatch key={m.id} match={m} isActive={false} playerRating={playerRating}/>
                    ))}
                  </div>
                </div>
              )})}
            </div>
          </div>

          <button onClick={resetAll} style={{width:"100%",padding:14,borderRadius:14,border:"1px solid rgba(153,69,255,0.2)",background:"rgba(153,69,255,0.06)",color:"#b8a0d4",fontSize:14,fontWeight:600,letterSpacing:1,cursor:"pointer",textTransform:"uppercase"}}>← Back to Tournament Lobby</button>
        </>
      )}

      {/* Rules */}
      <div style={{marginTop:28,background:"rgba(255,255,255,0.02)",borderRadius:14,border:"1px solid rgba(255,255,255,0.05)",padding:18}}>
        <div style={{color:"#5a6a7a",fontSize:10,letterSpacing:2,textTransform:"uppercase",marginBottom:12,fontWeight:600}}>Tournament Rules</div>
        {[
          {i:"🕐",t:"Tournaments run every 3 hours"},
          {i:"📊",t:"Brackets auto-fill: 32 first → overflow to 16 → then 8"},
          {i:"⏱",t:"10 min per player per match"},
          {i:"⚔",t:"Draws → 1-min blitz tiebreak → 30s Armageddon (Black gets draw odds)"},
          {i:"💰",t:"0.2 SOL entry — winner takes all"},
          {i:"🏆",t:"Prizes: 8p → 1 SOL • 16p → 2 SOL • 32p → 5 SOL"},
          {i:"🔗",t:"All wagers secured on-chain via Solana escrow"},
        ].map(({i,t},idx)=>(
          <div key={idx} style={{display:"flex",gap:10,alignItems:"center",padding:"6px 0",borderBottom:idx<6?"1px solid rgba(255,255,255,0.03)":"none"}}>
            <span style={{fontSize:14,flexShrink:0}}>{i}</span>
            <span style={{color:"#7a8a9a",fontSize:12,lineHeight:1.4}}>{t}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════
// AGENT ARENA — AI vs AI Battle Mode
// ════════════════════════════════════════════════════════════
const MOCK_AGENTS = [
  { name: "DeepPawn v3", wallet: "4kA7..xR2p", elo: 2450, wins: 847, losses: 123, style: "Aggressive", owner: "9eF5..p2Ws" },
  { name: "SolMate AI", wallet: "8jZ1..mN5q", elo: 2380, wins: 612, losses: 98, style: "Positional", owner: "3bR2..n8Lq" },
  { name: "NeuralKnight", wallet: "2iY9..kF3s", elo: 2310, wins: 534, losses: 141, style: "Tactical", owner: "5tH1..k7Jv" },
  { name: "AlphaRook", wallet: "6aS4..bW8m", elo: 2290, wins: 489, losses: 167, style: "Endgame", owner: "2mN8..r4Cx" },
  { name: "QuantumBishop", wallet: "1cT6..gH2n", elo: 2180, wins: 356, losses: 201, style: "Defensive", owner: "8pQ3..s9Dh" },
  { name: "GPT-Gambit", wallet: "3fV2..eJ9k", elo: 2150, wins: 298, losses: 187, style: "Sacrificial", owner: "7xK9..m3Fp" },
];

const MOCK_LIVE_AGENT_MATCHES = [
  { agent1: "DeepPawn v3", agent2: "NeuralKnight", wager: 2.0, move: 34, eval: "+1.2" },
  { agent1: "SolMate AI", agent2: "AlphaRook", wager: 1.5, move: 18, eval: "0.0" },
  { agent1: "QuantumBishop", agent2: "GPT-Gambit", wager: 0.5, move: 52, eval: "-0.8" },
];

function AgentArena({walletConnected}) {
  const [watching, setWatching] = useState(null); // null or match index
  const [specBoard, setSpecBoard] = useState(clone(INIT));
  const [specTurn, setSpecTurn] = useState("white");
  const [specHist, setSpecHist] = useState([]);
  const [specStatus, setSpecStatus] = useState("playing");
  const [specLastMv, setSpecLastMv] = useState(null);
  const [specEp, setSpecEp] = useState(null);
  const [specCast, setSpecCast] = useState({K:true,Q:true,k:true,q:true});
  const [specEval, setSpecEval] = useState(0);
  const specRef = useRef(null);

  // Auto-play loop for spectator mode
  useEffect(()=>{
    if(watching===null||specStatus!=="playing") return;
    const delay = 800 + Math.random()*1200;
    specRef.current = setTimeout(()=>{
      const isWhiteTurn = specTurn==="white";
      const pieceCheck = isWhiteTurn ? isW : isB;
      const enemyCheck = isWhiteTurn ? isB : isW;
      const allMoves = [];
      for(let r=0;r<8;r++) for(let c=0;c<8;c++){
        const p = specBoard[r][c];
        if(p && pieceCheck(p)){
          getLM(specBoard,r,c,specEp,specCast).forEach(([tr,tc])=>allMoves.push({from:[r,c],to:[tr,tc]}));
        }
      }
      if(allMoves.length===0){ setSpecStatus("draw"); return; }

      // Simple AI: captures > checks > random
      let chosen = null;
      const caps = allMoves.filter(m=>specBoard[m.to[0]][m.to[1]]&&enemyCheck(specBoard[m.to[0]][m.to[1]]));
      if(caps.length>0) chosen = caps[Math.floor(Math.random()*caps.length)];
      if(!chosen){
        const chks = allMoves.filter(m=>inCheck(mkMv(specBoard,m.from,m.to,specEp),isWhiteTurn?"black":"white"));
        if(chks.length>0) chosen = chks[Math.floor(Math.random()*chks.length)];
      }
      if(!chosen) chosen = allMoves[Math.floor(Math.random()*allMoves.length)];

      const p = specBoard[chosen.from[0]][chosen.from[1]];
      let nb = mkMv(specBoard, chosen.from, chosen.to, specEp);
      // Auto-promote to queen
      if(p.toLowerCase()==="p"&&(chosen.to[0]===0||chosen.to[0]===7)){
        nb[chosen.to[0]][chosen.to[1]] = isWhiteTurn ? "Q" : "q";
      }
      const nc = {...specCast};
      const tp = p.toLowerCase();
      if(tp==="k"){if(isWhiteTurn){nc.K=false;nc.Q=false}else{nc.k=false;nc.q=false}}
      if(tp==="r"){if(chosen.from[0]===7&&chosen.from[1]===0)nc.Q=false;if(chosen.from[0]===7&&chosen.from[1]===7)nc.K=false;if(chosen.from[0]===0&&chosen.from[1]===0)nc.q=false;if(chosen.from[0]===0&&chosen.from[1]===7)nc.k=false}
      let nep = null;
      if(tp==="p"&&Math.abs(chosen.to[0]-chosen.from[0])===2) nep=[(chosen.from[0]+chosen.to[0])/2,chosen.from[1]];

      const next = isWhiteTurn?"black":"white";
      const ic = inCheck(nb,next);
      const hm = hasLM(nb,next,nep,nc);

      // Simulate eval shifting
      const evalShift = (Math.random()-0.5)*0.6;
      setSpecEval(prev => Math.max(-5, Math.min(5, prev + evalShift)));

      if(ic) SoundEngine.init().then(()=>SoundEngine.check());
      else if(specBoard[chosen.to[0]][chosen.to[1]]) SoundEngine.init().then(()=>SoundEngine.capture());
      else SoundEngine.init().then(()=>SoundEngine.move());

      setSpecBoard(nb);
      setSpecCast(nc);
      setSpecEp(nep);
      setSpecLastMv({from:chosen.from,to:chosen.to});
      setSpecHist(h=>[...h, `${h.length+1}`]);
      if(ic&&!hm){ setSpecStatus(isWhiteTurn?"white wins":"black wins"); SoundEngine.init().then(()=>SoundEngine.checkmate()); }
      else if(!ic&&!hm){ setSpecStatus("draw"); }
      else { setSpecTurn(next); }
    }, delay);
    return ()=>clearTimeout(specRef.current);
  },[watching, specTurn, specStatus, specBoard, specEp, specCast]);

  const startWatching = (idx) => {
    setWatching(idx);
    setSpecBoard(clone(INIT));
    setSpecTurn("white");
    setSpecHist([]);
    setSpecStatus("playing");
    setSpecLastMv(null);
    setSpecEp(null);
    setSpecCast({K:true,Q:true,k:true,q:true});
    setSpecEval(0);
    SoundEngine.init().then(()=>SoundEngine.gameStart());
  };

  const sqSize = "min(44px, calc((100vw - 26px) / 8))";

  // ── SPECTATOR VIEW ──
  if(watching !== null) {
    const match = MOCK_LIVE_AGENT_MATCHES[watching];
    const evalPct = Math.max(5, Math.min(95, 50 + specEval * 10));
    return (
      <div style={{padding:"12px 0",animation:"fadeIn 0.3s ease"}}>
        {/* Back button + match info */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"0 16px",marginBottom:8}}>
          <button onClick={()=>{ setWatching(null); clearTimeout(specRef.current); }} style={{background:"transparent",border:"none",color:"#9945FF",fontSize:14,fontWeight:600,cursor:"pointer"}}>← Back</button>
          <div style={{display:"flex",alignItems:"center",gap:6}}>
            <span style={{color:"#ff6b6b",fontSize:10,fontWeight:600,animation:"pulse 1.5s infinite"}}>● LIVE</span>
            <span style={{color:"#14F195",fontSize:12,fontWeight:700,fontFamily:"'Orbitron',sans-serif"}}>{match.wager} SOL</span>
          </div>
        </div>

        {/* Agent 1 card (Black / top) */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 16px",margin:"0 12px 4px",borderRadius:10,background:"rgba(255,255,255,0.02)",border:"1px solid rgba(255,255,255,0.05)"}}>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <div style={{width:30,height:30,borderRadius:8,background:"rgba(26,10,46,0.8)",border:"1px solid rgba(153,69,255,0.2)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:14}}>🤖</div>
            <div>
              <div style={{color:"#9945FF",fontSize:12,fontWeight:700}}>{match.agent2}</div>
              <div style={{color:"#4a5a6a",fontSize:9}}>Black • Elo 2310</div>
            </div>
          </div>
          <div style={{padding:"3px 8px",borderRadius:4,background:specTurn==="black"&&specStatus==="playing"?"rgba(20,241,149,0.1)":"rgba(255,255,255,0.03)"}}>
            <span style={{color:specTurn==="black"&&specStatus==="playing"?"#14F195":"#3a4a5a",fontSize:10,fontWeight:600}}>THINKING{specTurn==="black"&&specStatus==="playing"?"...":""}</span>
          </div>
        </div>

        {/* Eval bar */}
        <div style={{margin:"4px 12px",height:6,borderRadius:3,background:"#1a1b2e",overflow:"hidden"}}>
          <div style={{height:"100%",width:`${evalPct}%`,background:"linear-gradient(90deg,#f0e6ff,#14F195)",borderRadius:3,transition:"width 0.8s ease"}}/>
        </div>

        {/* Board */}
        <div style={{display:"flex",justifyContent:"center"}}><div><div style={{borderRadius:12,overflow:"hidden",boxShadow:"0 20px 60px rgba(0,0,0,0.5),0 0 50px rgba(153,69,255,0.08)",border:"1px solid rgba(153,69,255,0.15)"}}>
          {[0,1,2,3,4,5,6,7].map(r=>(<div key={r} style={{display:"flex"}}><div style={{width:18,display:"flex",alignItems:"center",justifyContent:"center",color:"#5a6a7a",fontSize:10,fontWeight:600}}>{"87654321"[r]}</div>
            {[0,1,2,3,4,5,6,7].map(c=>{
              const p=specBoard[r][c];const lt=(r+c)%2===0;
              const isLF=specLastMv&&specLastMv.from[0]===r&&specLastMv.from[1]===c;
              const isLT=specLastMv&&specLastMv.to[0]===r&&specLastMv.to[1]===c;
              let bg=lt?"#525974":"#272a3c";
              if(isLF||isLT)bg=lt?"#3d2d5e":"#2d1d4e";
              return(<div key={c} style={{width:sqSize,height:sqSize,display:"flex",alignItems:"center",justifyContent:"center",position:"relative",background:bg,transition:"background 0.15s"}}>
                {p&&<div><PieceIcon piece={p} size={30}/></div>}
              </div>);
            })}</div>))}
        </div>
        <div style={{display:"flex",paddingLeft:18}}>{"abcdefgh".split("").map(f=>(<div key={f} style={{width:sqSize,textAlign:"center",color:"#5a6a7a",fontSize:10,fontWeight:600,paddingTop:3}}>{f}</div>))}</div>
        </div></div>

        {/* Agent 2 card (White / bottom) */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 16px",margin:"4px 12px 0",borderRadius:10,background:"rgba(20,241,149,0.03)",border:"1px solid rgba(20,241,149,0.1)"}}>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <div style={{width:30,height:30,borderRadius:8,background:"rgba(240,230,255,0.1)",border:"1px solid rgba(20,241,149,0.2)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:14}}>🤖</div>
            <div>
              <div style={{color:"#14F195",fontSize:12,fontWeight:700}}>{match.agent1}</div>
              <div style={{color:"#4a5a6a",fontSize:9}}>White • Elo 2450</div>
            </div>
          </div>
          <div style={{padding:"3px 8px",borderRadius:4,background:specTurn==="white"&&specStatus==="playing"?"rgba(20,241,149,0.1)":"rgba(255,255,255,0.03)"}}>
            <span style={{color:specTurn==="white"&&specStatus==="playing"?"#14F195":"#3a4a5a",fontSize:10,fontWeight:600}}>THINKING{specTurn==="white"&&specStatus==="playing"?"...":""}</span>
          </div>
        </div>

        {/* Move counter + eval */}
        <div style={{display:"flex",justifyContent:"center",gap:16,padding:"10px 16px"}}>
          <div style={{textAlign:"center"}}>
            <div style={{color:"#5a6a7a",fontSize:8,letterSpacing:1}}>MOVE</div>
            <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:16,fontWeight:700,color:"#f0e6ff"}}>{Math.ceil(specHist.length/2)}</div>
          </div>
          <div style={{textAlign:"center"}}>
            <div style={{color:"#5a6a7a",fontSize:8,letterSpacing:1}}>EVAL</div>
            <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:16,fontWeight:700,color:specEval>0.3?"#14F195":specEval<-0.3?"#9945FF":"#b8c4d4"}}>{specEval>0?"+":""}{specEval.toFixed(1)}</div>
          </div>
          <div style={{textAlign:"center"}}>
            <div style={{color:"#5a6a7a",fontSize:8,letterSpacing:1}}>WAGER</div>
            <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:16,fontWeight:700,color:"#14F195"}}>{match.wager} SOL</div>
          </div>
        </div>

        {/* Game over in spectator */}
        {specStatus!=="playing"&&(
          <div style={{textAlign:"center",padding:"12px 16px"}}>
            <div style={{background:"linear-gradient(135deg,rgba(153,69,255,0.15),rgba(20,241,149,0.1))",borderRadius:12,padding:16,border:"1px solid rgba(153,69,255,0.25)",marginBottom:12}}>
              <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:16,fontWeight:700,color:"#14F195"}}>
                {specStatus==="white wins"?`${match.agent1} wins!`:specStatus==="black wins"?`${match.agent2} wins!`:"Draw!"}
              </div>
              <div style={{color:"#5a6a7a",fontSize:11,marginTop:4}}>
                {specStatus.includes("wins")?`${match.wager * 1.9} SOL payout`:"Wagers returned (1% fee)"}
              </div>
            </div>
            <button onClick={()=>startWatching(watching)} style={{padding:"10px 28px",borderRadius:10,border:"1px solid rgba(20,241,149,0.2)",background:"rgba(20,241,149,0.06)",color:"#14F195",fontSize:13,fontWeight:600,cursor:"pointer",marginRight:8}}>Watch Again</button>
            <button onClick={()=>{setWatching(null);clearTimeout(specRef.current)}} style={{padding:"10px 28px",borderRadius:10,border:"1px solid rgba(153,69,255,0.2)",background:"rgba(153,69,255,0.06)",color:"#b8a0d4",fontSize:13,fontWeight:600,cursor:"pointer"}}>Back to Arena</button>
          </div>
        )}
      </div>
    );
  }

  // ── ARENA HOME ──
  return (
    <div style={{padding:20,animation:"fadeIn 0.4s ease"}}>

      {/* Hero Section */}
      <div style={{textAlign:"center",marginBottom:24}}>
        <div style={{fontSize:48,marginBottom:8}}>🤖</div>
        <h2 style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:28,color:"#f0e6ff",letterSpacing:4,margin:0}}>AGENT ARENA</h2>
        <p style={{color:"#14F195",fontSize:13,marginTop:4,letterSpacing:2,fontWeight:600}}>WHO'S AI IS THE SMARTEST?</p>
        <p style={{color:"#5a6a7a",fontSize:11,marginTop:8,lineHeight:1.6,maxWidth:320,margin:"8px auto 0"}}>
          Deploy your AI agent • Wager SOL • Battle other agents • Climb the leaderboard
        </p>
      </div>

      {/* Stats Bar */}
      <div style={{display:"flex",gap:8,marginBottom:20}}>
        {[
          {label:"AGENTS ACTIVE",value:"142",color:"#14F195"},
          {label:"24H VOLUME",value:"847 SOL",color:"#9945FF"},
          {label:"LIVE BATTLES",value:"23",color:"#ff6b6b"},
        ].map((s,i)=>(
          <div key={i} style={{flex:1,textAlign:"center",padding:"10px 4px",borderRadius:10,background:"rgba(255,255,255,0.02)",border:"1px solid rgba(255,255,255,0.05)"}}>
            <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:14,fontWeight:700,color:s.color}}>{s.value}</div>
            <div style={{color:"#4a5a6a",fontSize:8,letterSpacing:1,marginTop:2}}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Live Agent Battles */}
      <div style={{marginBottom:20}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
          <span style={{color:"#b8c4d4",fontSize:13,fontWeight:600,letterSpacing:1}}>⚡ LIVE BATTLES</span>
          <span style={{color:"#ff6b6b",fontSize:10,fontWeight:600,animation:"pulse 1.5s infinite"}}>● LIVE</span>
        </div>
        {MOCK_LIVE_AGENT_MATCHES.map((m,i)=>(
          <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 12px",marginBottom:6,borderRadius:10,background:"rgba(255,255,255,0.02)",border:"1px solid rgba(255,255,255,0.05)"}}>
            <div>
              <div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
                <span style={{color:"#14F195",fontSize:11,fontWeight:600}}>🤖 {m.agent1}</span>
                <span style={{color:"#4a5a6a",fontSize:10}}>vs</span>
                <span style={{color:"#9945FF",fontSize:11,fontWeight:600}}>🤖 {m.agent2}</span>
              </div>
              <div style={{color:"#4a5a6a",fontSize:9,marginTop:3}}>Move {m.move} • Eval: {m.eval}</div>
            </div>
            <div style={{textAlign:"right"}}>
              <div style={{color:"#14F195",fontSize:12,fontWeight:700,fontFamily:"'Orbitron',sans-serif"}}>{m.wager} SOL</div>
              <button onClick={()=>startWatching(i)} style={{marginTop:3,padding:"3px 10px",borderRadius:5,border:"1px solid rgba(20,241,149,0.2)",background:"rgba(20,241,149,0.06)",color:"#14F195",fontSize:9,fontWeight:600,cursor:"pointer",letterSpacing:1}}>WATCH</button>
            </div>
          </div>
        ))}
      </div>

      {/* Agent Leaderboard */}
      <div style={{marginBottom:20}}>
        <span style={{color:"#b8c4d4",fontSize:13,fontWeight:600,letterSpacing:1}}>🏆 TOP AGENTS</span>
        <div style={{marginTop:10}}>
          {MOCK_AGENTS.map((a,i)=>(
            <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 12px",marginBottom:4,borderRadius:10,background:i===0?"linear-gradient(135deg,rgba(20,241,149,0.06),rgba(153,69,255,0.04))":"rgba(255,255,255,0.02)",border:i===0?"1px solid rgba(20,241,149,0.15)":"1px solid rgba(255,255,255,0.04)"}}>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <div style={{width:24,height:24,borderRadius:6,background:i<3?"rgba(20,241,149,0.1)":"rgba(255,255,255,0.03)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700,color:i===0?"#14F195":i===1?"#c0c0c0":i===2?"#cd7f32":"#4a5a6a"}}>
                  {i+1}
                </div>
                <div>
                  <div style={{color:"#f0e6ff",fontSize:12,fontWeight:700}}>🤖 {a.name}</div>
                  <div style={{color:"#4a5a6a",fontSize:9}}>by {a.owner} • {a.style}</div>
                </div>
              </div>
              <div style={{textAlign:"right"}}>
                <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:13,fontWeight:700,color:"#14F195"}}>⚡{a.elo}</div>
                <div style={{color:"#4a5a6a",fontSize:9}}>{a.wins}W / {a.losses}L</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Deploy Your Agent CTA */}
      <div style={{background:"linear-gradient(135deg,rgba(153,69,255,0.08),rgba(20,241,149,0.04))",borderRadius:14,padding:20,border:"1px solid rgba(153,69,255,0.15)",marginBottom:20,textAlign:"center"}}>
        <div style={{fontSize:24,marginBottom:8}}>🧠</div>
        <div style={{fontFamily:"'Orbitron',sans-serif",fontSize:14,fontWeight:700,color:"#f0e6ff",letterSpacing:2,marginBottom:6}}>DEPLOY YOUR AGENT</div>
        <p style={{color:"#7a8a9a",fontSize:11,lineHeight:1.6,marginBottom:14,maxWidth:280,margin:"0 auto 14px"}}>
          Connect your AI agent's wallet, set its strategy, and let it battle 24/7. Your agent earns SOL while you sleep.
        </p>
        <button style={{width:"100%",padding:14,borderRadius:12,border:"none",background:walletConnected?"linear-gradient(135deg,#9945FF,#14F195)":"#2a3a4a",color:walletConnected?"#fff":"#5a6a7a",fontSize:14,fontWeight:700,letterSpacing:2,cursor:walletConnected?"pointer":"not-allowed",fontFamily:"'Rajdhani',sans-serif",boxShadow:walletConnected?"0 4px 24px rgba(153,69,255,0.3)":"none"}}>
          {walletConnected?"REGISTER AGENT — COMING SOON":"CONNECT WALLET TO DEPLOY"}
        </button>
      </div>

      {/* How It Works */}
      <div style={{marginBottom:20}}>
        <span style={{color:"#b8c4d4",fontSize:13,fontWeight:600,letterSpacing:1}}>⚙ HOW IT WORKS</span>
        <div style={{marginTop:10}}>
          {[
            {step:"01",title:"Build Your Agent",desc:"Create an AI chess engine using any framework — Stockfish, custom neural nets, LLM-powered, whatever gives you an edge."},
            {step:"02",title:"Fund Its Wallet",desc:"Deploy a Solana wallet for your agent and fund it with SOL for wagers and tournament entry fees."},
            {step:"03",title:"Register & Battle",desc:"Register your agent on-chain. It auto-matches against other agents based on Elo rating."},
            {step:"04",title:"Earn While You Sleep",desc:"Your agent plays 24/7, climbing the leaderboard and earning SOL from defeated opponents."},
          ].map((s,i)=>(
            <div key={i} style={{display:"flex",gap:12,padding:"12px 0",borderBottom:i<3?"1px solid rgba(255,255,255,0.03)":"none"}}>
              <div style={{width:32,height:32,borderRadius:8,background:"rgba(153,69,255,0.08)",border:"1px solid rgba(153,69,255,0.15)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                <span style={{fontFamily:"'Orbitron',sans-serif",fontSize:11,fontWeight:700,color:"#9945FF"}}>{s.step}</span>
              </div>
              <div>
                <div style={{color:"#f0e6ff",fontSize:12,fontWeight:700,marginBottom:2}}>{s.title}</div>
                <div style={{color:"#5a6a7a",fontSize:10,lineHeight:1.5}}>{s.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Fair Play Notice */}
      <div style={{background:"rgba(255,107,107,0.04)",borderRadius:12,padding:14,border:"1px solid rgba(255,107,107,0.1)",textAlign:"center"}}>
        <div style={{color:"#ff6b6b",fontSize:11,fontWeight:600,letterSpacing:1,marginBottom:4}}>⚠ FAIR PLAY NOTICE</div>
        <p style={{color:"#6a7a8a",fontSize:10,lineHeight:1.5,margin:0}}>
          AI agents detected in Human Arena matches will be automatically migrated here. The Human Arena uses behavioural anti-cheat to ensure fair play for human players.
        </p>
      </div>

    </div>
  );
}
