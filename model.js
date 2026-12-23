(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.SoccerModel=factory()})(globalThis,function(){
"use strict";
const empty=()=>({schemaVersion:1,players:[],games:[],events:[],teamName:""});
const id=()=>globalThis.crypto.randomUUID();
const clone=s=>JSON.parse(JSON.stringify(s));
const text=v=>typeof v==="string"?v:"";
const label=p=>(p.number?"#"+p.number+" ":"")+p.name;
const team=s=>s.teamName.trim()||"Our Team";
const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
function dateLabel(v){return validDate(v)?new Date(v+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}):v}
const gameLabel=g=>dateLabel(g.date)+" vs "+g.opponent;
const opponent=g=>g.opponent.replace(/^[0-9\s\-–]+/,"")||g.opponent;
const sortGames=s=>{s.games.sort((a,b)=>a.date.localeCompare(b.date)||a.opponent.localeCompare(b.opponent));return s};
function parseCSV(input){
 const raw=String(input).replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
 // Match the original CSV/TSV importer; commas and tabs outside quotes delimit fields.
 let rows=[],row=[],field="",quoted=false;
 function add(){row.push(field.trim());field=""}
 function finish(){add();if(row.some(Boolean))rows.push(row);row=[]}
 for(let i=0;i<raw.length;i++){const c=raw[i];
  if(quoted){if(c==='"'){if(raw[i+1]==='"'){field+='"';i++}else quoted=false}else field+=c}
  else if(c==='"'&&field.trim()===""){field="";quoted=true}
  else if(c===","||c==="\t")add();else if(c==="\n")finish();else field+=c;
 }
 if(quoted)throw Error("A quoted CSV field is not closed.");
 finish();return rows;
}
function csvEscape(v){let s=String(v??"");return /[",\r\n\t]/.test(s)?'"'+s.replaceAll('"','""')+'"':s}
function rosterRows(raw){
 let a=parseCSV(raw);if(a[0]?.[0].toLowerCase().includes("name"))a.shift();
 let seen=new Set();if(!a.length)throw Error("No players found. Expected Name, Position, Number.");
 return a.map((r,i)=>{if(!r[0])throw Error("Missing player name on data row "+(i+1));let k=r[0].toLowerCase();if(seen.has(k))throw Error("Duplicate player name: "+r[0]);seen.add(k);return {name:r[0],position:r[1]||"",number:r[2]||""}});
}
function scheduleRows(raw){
 let a=parseCSV(raw);if(a[0]?.[0].toLowerCase().includes("date"))a.shift();
 let seen=new Set();if(!a.length)throw Error("No games found. Expected Date, Opponent.");
 return a.map((r,i)=>{if(!validDate(r[0])||!r[1])throw Error("Invalid date or missing opponent on data row "+(i+1)+". Use YYYY-MM-DD.");let k=r[0]+"|"+r[1];if(seen.has(k))throw Error("Duplicate game: "+k);seen.add(k);return {date:r[0],opponent:r[1]}});
}
function rosterImport(s,rows){
 const old=new Map(s.players.map(p=>[p.name.toLowerCase(),p]));
 const players=rows.map(r=>{let p=old.get(r.name.toLowerCase());return p?{...p,position:r.position,number:r.number}:{id:id(),...r,photo:null}});
 const keep=new Set(players.map(p=>p.id));
 return {...s,players,events:s.events.filter(e=>keep.has(e.playerID))};
}
function scheduleImport(s,rows){
 const old=new Map(s.games.map(g=>[g.date+"|"+g.opponent,g]));
 const games=rows.map(r=>old.get(r.date+"|"+r.opponent)||{id:id(),...r,oppGoals:null,ownGoals:null});
 const keep=new Set(games.map(g=>g.id));return sortGames({...s,games,events:s.events.filter(e=>keep.has(e.gameID))});
}
function tally(s,gameID=null){
 const m=new Map(s.players.map(p=>[p.id,{player:p,goals:0,assists:0}]));
 for(const e of s.events){if(gameID!==null&&e.gameID!==gameID)continue;let l=m.get(e.playerID);if(l){if(e.type==="Goal")l.goals++;else if(e.type==="Assist")l.assists++}}
 return [...m.values()].sort((a,b)=>(b.goals+b.assists)-(a.goals+a.assists)||b.goals-a.goals||a.player.name.localeCompare(b.player.name));
}
const score=(s,g)=>s.events.filter(e=>e.gameID===g.id&&e.type==="Goal").length+(g.ownGoals??0);
const oppScore=g=>g.oppGoals??0;
function summary(s,g,includeDate=true){
 const lines=tally(s,g.id);
 function pairs(field){return lines.filter(l=>l[field]>0).sort((a,b)=>b[field]-a[field]||a.player.name.localeCompare(b.player.name)).map(l=>[l.player.name,l[field]])}
 const names=p=>p.map(([n,x])=>x>1?n+" ("+x+")":n).join("\n");
 let goals=pairs("goals");if(g.ownGoals>0)goals.push(["Own goal",g.ownGoals]);let assists=pairs("assists");
 return ["Game Summary",...(includeDate?[dateLabel(g.date)]:[]),team(s)+" "+score(s,g)+" - "+oppScore(g)+" "+opponent(g),...(goals.length?["","Goals:",names(goals)]:[]),...(assists.length?["","Assists:",names(assists)]:[])].join("\n");
}
function reportCSV(lines,scope){
 return ["Name,Position,Number,Goals,Assists,Scope",...lines.map(l=>[l.player.name,l.player.position,l.player.number,l.goals,l.assists,scope].map(csvEscape).join(","))].join("\r\n")+"\r\n";
}
function addEvent(s,playerID,gameID,type){
 if(!s.players.some(p=>p.id===playerID)||!s.games.some(g=>g.id===gameID)||!["Goal","Assist"].includes(type))throw Error("Invalid player, game or stat.");
 s.events.push({id:id(),playerID,gameID,type,timestamp:new Date().toISOString()});return s;
}
function adjust(s,gameID,key,delta){const g=s.games.find(g=>g.id===gameID);if(!g||!["ownGoals","oppGoals"].includes(key))throw Error("Invalid score.");g[key]=Math.max(0,(g[key]??0)+delta);return s}
function clearStats(s){s.events=[];s.games.forEach(g=>{g.ownGoals=null;g.oppGoals=null});return s}
function validateBackup(raw){
 if(!raw||typeof raw!=="object"||!Array.isArray(raw.players)||!Array.isArray(raw.games)||!Array.isArray(raw.events))throw Error("Invalid backup: players, games and events are required.");
 if(raw.schemaVersion!==undefined&&raw.schemaVersion!==1)throw Error("Unsupported backup version.");
 const ids=(rows,kind)=>{let set=new Set();for(let r of rows){if(!r||typeof r.id!=="string"||!r.id||set.has(r.id))throw Error("Invalid or duplicate "+kind+" ID.");set.add(r.id)}return set};
 const pids=ids(raw.players,"player"),gids=ids(raw.games,"game");ids(raw.events,"event");
 function photo(value){if(value==null)return null;if(typeof value!=="string")throw Error("Invalid photo data.");if(/^data:image\/(jpeg|png|webp|gif);base64,[a-z0-9+/=]+$/i.test(value))return value;if(/^[a-z0-9+/=]+$/i.test(value))return "data:image/jpeg;base64,"+value;throw Error("Invalid photo data.")}
 let players=raw.players.map(p=>{if(typeof p.name!=="string"||!p.name.trim())throw Error("Invalid player name.");return {id:p.id,name:p.name,position:text(p.position),number:text(p.number),photo:photo(p.photo)}});
 function count(v){if(v==null)return null;if(!Number.isSafeInteger(v)||v<0)throw Error("Invalid score.");return v}
 let games=raw.games.map(g=>{if(!validDate(g.date)||typeof g.opponent!=="string"||!g.opponent.trim())throw Error("Invalid game date or opponent.");return {id:g.id,date:g.date,opponent:g.opponent,oppGoals:count(g.oppGoals),ownGoals:count(g.ownGoals)}});
 let dropped=0,events=[];
 for(const e of raw.events){if(!pids.has(e.playerID)||!gids.has(e.gameID)){dropped++;continue}if(!["Goal","Assist"].includes(e.type))throw Error("Invalid stat type.");
  let d=typeof e.timestamp==="number"?new Date((e.timestamp+978307200)*1000):new Date(e.timestamp);
  events.push({id:e.id,playerID:e.playerID,gameID:e.gameID,type:e.type,timestamp:isNaN(d)?new Date().toISOString():d.toISOString()});
 }
 return {snapshot:sortGames({schemaVersion:1,teamName:text(raw.teamName),players,games,events}),dropped};
}
return {empty,id,clone,team,label,dateLabel,validDate,gameLabel,opponent,sortGames,parseCSV,csvEscape,rosterRows,scheduleRows,rosterImport,scheduleImport,tally,score,oppScore,summary,reportCSV,addEvent,adjust,clearStats,validateBackup};
});
