"use strict";
const M=SoccerModel, $=s=>document.querySelector(s);
const screen=$("#screen"),editor=$("#editor"),cropper=$("#cropper"),confirmDialog=$("#confirm-dialog");
const VERSION="1.0.0", scopePath=new URL("./",location.href).pathname;
let state=M.empty(),tab="game",gameID=null,reportMode="total",reportGameID=null,includeDate=true,draft=null,profile=null,crop=null;
let db=null,storageStatus="Opening…",cacheStatus="Preparing…",updateReady=false,working=false,toastTimer,editorReturn=null;
let initialReady=false;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safePhoto=p=>typeof p==="string"&&/^data:image\/(jpeg|png|webp|gif);base64,[a-z0-9+/=]+$/i.test(p)?p:null;
const a=(action,id="")=>'data-action="'+esc(action)+'"'+(id?' data-id="'+esc(id)+'"':'');
function toast(message){const t=$("#toast");t.textContent=message;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.hidden=true},3800)}
function openDb(){return new Promise((resolve,reject)=>{const req=indexedDB.open("soccerstats-pwa:"+scopePath,1);req.onupgradeneeded=()=>req.result.createObjectStore("snapshot");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error("Close other SoccerStats windows and reload."))})}
function readDb(){return new Promise((resolve,reject)=>{let tx=db.transaction("snapshot","readonly"),r=tx.objectStore("snapshot").get("main");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function writeDb(next){return new Promise((resolve,reject)=>{let tx=db.transaction("snapshot","readwrite");tx.objectStore("snapshot").put(next,"main");tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error("Save cancelled."))})}
async function commit(next,{renderAfter=true}={}){
 if(working){toast("Please wait for the current save.");return false}
 if(!db){toast("Local storage is unavailable. No changes were saved.");return false}
 working=true;
 try{await writeDb(next);state=next;storageStatus="Saved on this device";if(renderAfter)render();else updateStatus();return true}
 catch(e){storageStatus="Save failed";updateStatus();toast("Could not save. Try freeing storage or reopening the app.");console.error(e);return false}
 finally{working=false}
}
function ask(title,message,label="Confirm",danger=false){
 if(confirmDialog.open)return Promise.resolve(false);
 $("#confirm-title").textContent=title;$("#confirm-message").textContent=message;
 let ok=$("#confirm-ok"),cancel=$("#confirm-cancel");ok.textContent=label;ok.className=danger?"danger":"primary";
 return new Promise(resolve=>{
  let done=false;
  const finish=value=>{if(done)return;done=true;ok.onclick=null;cancel.onclick=null;confirmDialog.oncancel=null;if(confirmDialog.open)confirmDialog.close();resolve(value)};
  ok.onclick=()=>finish(true);cancel.onclick=()=>finish(false);confirmDialog.oncancel=e=>{e.preventDefault();finish(false)};
  confirmDialog.showModal();cancel.focus();
 });
}
function updateNetwork(){let n=$("#network");n.classList.toggle("offline",!navigator.onLine);n.innerHTML='<span class="dot"></span> '+(navigator.onLine?"Online":"Offline");updateStatus()}
function standalone(){return matchMedia("(display-mode: standalone)").matches||navigator.standalone===true}
function updateStatus(){let fields={storage:storageStatus,cache:cacheStatus,display:standalone()?"Standalone app":"Browser tab",network:navigator.onLine?"Online":"Offline"};for(const [k,v] of Object.entries(fields)){let e=$('[data-status="'+k+'"]');if(e){e.textContent=v;e.className=(v==="Ready"||v==="Online"||v==="Standalone app"||v.startsWith("Saved"))?"ok":"warn"}}let update=$("#update-button");if(update)update.hidden=!updateReady}
function avatar(p,large=false,action=""){let photo=safePhoto(p.photo), initials=(p.name||"?").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();let content=photo?'<img alt="" src="'+esc(photo)+'">':esc(initials||"?");return action?'<button type="button" class="avatar'+(large?" large":"")+'" '+a(action,p.id)+' aria-label="View '+esc(p.name)+' profile">'+content+'</button>':'<span class="avatar'+(large?" large":"")+'" aria-hidden="true">'+content+"</span>"}
function header(title,sub="",button=""){return '<div class="screen-head"><div><h1>'+title+'</h1>'+(sub?'<p class="muted">'+esc(sub)+"</p>":"")+'</div>'+button+"</div>"}
const btn=(act,label,id="",cls="secondary")=>'<button type="button" class="'+cls+'" '+a(act,id)+'>'+esc(label)+'</button>';
const empty=(title,msg,act,label)=>'<div class="empty"><h2>'+esc(title)+'</h2><p>'+esc(msg)+'</p>'+(act?btn(act,label,"","primary"):"")+'</div>';
const counter=(title,value,key,g)=>'<div class="counter-row"><span>'+esc(title)+'</span><div class="stepper"><button type="button" '+a("score",g.id)+' data-key="'+key+'" data-delta="-1" aria-label="Subtract '+esc(title)+'" '+(!value?"disabled":"")+'>−</button><strong>'+value+'</strong><button type="button" '+a("score",g.id)+' data-key="'+key+'" data-delta="1" aria-label="Add '+esc(title)+'">+</button></div></div>';
function selectedGame(){if(!state.games.some(g=>g.id===gameID))gameID=state.games[0]?.id||null;return state.games.find(g=>g.id===gameID)}
function gameOptions(selected){return state.games.map(g=>'<option value="'+esc(g.id)+'" '+(g.id===selected?"selected":"")+'>'+esc(M.gameLabel(g))+'</option>').join("")}
function renderGame(){
 let g=selectedGame();
 let out=header("Game Day",state.players.length&&g?"Choose a game and record player stats.":"");
 if(!state.players.length||!g)return out+empty("Ready for kick-off?","Load a roster and schedule in Setup to get started.","goto-setup","Open Setup");
 let lines=new Map(M.tally(state,g.id).map(l=>[l.player.id,l]));
 let events=state.events.filter(e=>e.gameID===g.id);
 out+='<div class="panel form-row"><label for="game-select">Selected game</label><select id="game-select">'+gameOptions(g.id)+'</select></div><div class="split game-layout"><div class="panel scoreboard"><div class="score"><div class="score-team home"><span class="score-name">'+esc(M.team(state))+'</span><span class="score-number" id="team-score">'+M.score(state,g)+'</span></div><span class="score-dash">–</span><div class="score-team"><span class="score-name">'+esc(M.opponent(g))+'</span><span class="score-number" id="opponent-score">'+M.oppScore(g)+'</span></div></div>'+counter("Opponent goals",g.oppGoals??0,"oppGoals",g)+counter("Opponent own goals (count for us)",g.ownGoals??0,"ownGoals",g)+(events.length?'<div class="counter-row"><span class="muted">Recorded goals &amp; assists</span>'+btn("undo-stat","Undo last",g.id,"plain small")+'</div>':"")+'</div><div><div class="section-title"><h2>Players</h2><span class="muted">'+state.players.length+'</span></div><div class="list">';
 out+=state.players.map(p=>{let l=lines.get(p.id);return '<div class="list-row">'+avatar(p,false,"profile")+'<div class="person"><b>'+esc(M.label(p))+'</b><small>'+esc([p.position,(l?.goals||0)+" G",(l?.assists||0)+" A"].filter(Boolean).join(" · "))+'</small></div><div class="stat-buttons"><button type="button" class="primary" '+a("stat",p.id)+' data-type="Goal" aria-label="Goal for '+esc(p.name)+'">Goal</button><button type="button" class="blue" '+a("stat",p.id)+' data-type="Assist" aria-label="Assist for '+esc(p.name)+'">Assist</button></div></div>'}).join("");
 return out+'</div></div></div>';
}
function renderRoster(){
 return header("Roster",state.players.length+" player"+(state.players.length===1?"":"s"),btn("add-player","+ Add player","","primary"))+(state.players.length?'<div class="list">'+state.players.map(p=>'<div class="list-row">'+avatar(p)+'<div class="person"><b>'+esc(M.label(p))+'</b><small>'+esc(p.position||"Position not set")+'</small></div>'+btn("edit-player","Edit",p.id,"plain small")+'</div>').join("")+'</div>':empty("No players yet","Add a player or import a roster CSV in Setup.","add-player","Add player"));
}
function renderSchedule(){
 return header("Schedule",state.games.length+" game"+(state.games.length===1?"":"s"),btn("add-game","+ Add game","","primary"))+(state.games.length?'<div class="list">'+state.games.map(g=>{let n=state.events.filter(e=>e.gameID===g.id).length;return '<div class="list-row"><div class="person"><b>'+esc(g.opponent)+'</b><div class="date">'+esc(M.dateLabel(g.date))+'</div>'+(n?'<small>'+n+" stat"+(n===1?"":"s")+" recorded</small>":"")+'</div>'+btn("edit-game","Edit",g.id,"plain small")+'</div>'}).join("")+'</div>':empty("No games yet","Add a game or import a schedule in Setup.","add-game","Add game"));
}
function effectiveReportGame(){
 if(reportMode==="total")return null;let g=state.games.find(g=>g.id===reportGameID);
 if(g)return g;
 return (reportMode==="summary"?[...state.games].reverse().find(g=>state.events.some(e=>e.gameID===g.id)):null)||state.games[0]||null;
}
function reportData(){let g=effectiveReportGame();return {g,lines:M.tally(state,g?.id??null),scope:g?M.gameLabel(g):"Season Totals"}}
function renderReport(){
 let {g,lines,scope}=reportData();
 let out=header("Reports","Season totals, game stats and shareable summaries.");
 out+='<div class="panel report-controls"><div class="segments" role="group" aria-label="Report mode">'+[["total","Total"],["game","By Game"],["summary","Summary"]].map(([v,l])=>'<button type="button" '+a("report-mode",v)+' class="'+(v===reportMode?"active":"")+'" aria-pressed="'+(v===reportMode)+'">'+l+'</button>').join("")+'</div>'+(reportMode!=="total"&&state.games.length?'<div class="form-row"><label for="report-game">Game</label><select id="report-game">'+gameOptions(g?.id)+'</select></div>':"")+'</div>';
 if(reportMode==="summary"){
  if(!g)return out+empty("No games yet","Add a game in Schedule to create its summary.","goto-schedule","Open Schedule");
  return out+'<section class="panel"><h2>Post preview</h2><pre class="report-preview" id="summary-text">'+esc(M.summary(state,g,includeDate))+'</pre><label class="switch-row"><input id="include-date" type="checkbox" '+(includeDate?"checked":"")+'> Include date</label><div class="button-row">'+btn("copy-summary","Copy to clipboard","","primary")+btn("share-summary","Share…")+'</div>'+(!state.teamName.trim()?'<p class="muted">Tip: set your team name in Setup.</p>':"")+'</section>';
 }
 if(reportMode!=="total"&&!g)return out+empty("No games yet","Create a game in Schedule first.","goto-schedule","Open Schedule");
 let totals=lines.reduce((x,l)=>[x[0]+l.goals,x[1]+l.assists],[0,0]);
 return out+'<section class="panel"><h2>'+esc(scope)+'</h2><table class="stats-table"><thead><tr><th>Player</th><th>Goals</th><th>Assists</th></tr></thead><tbody>'+lines.map(l=>'<tr><td>'+esc(M.label(l.player))+'</td><td>'+l.goals+'</td><td>'+l.assists+'</td></tr>').join("")+'</tbody><tfoot><tr><td>Team</td><td>'+totals[0]+'</td><td>'+totals[1]+'</td></tr></tfoot></table><p class="muted">Team totals here are player statistics. Opponent own goals count toward the game score separately.</p><div class="button-row">'+btn("export-csv","Export CSV","","primary")+btn("export-pdf","Export PDF")+'</div></section>';
}
function fileLabel(id,label,accept){return '<label class="file-input">'+esc(label)+'<input type="file" id="'+id+'" accept="'+accept+'" aria-label="'+esc(label)+'"></label>'}
function renderSetup(){
 return header("Setup","Manage your team and keep a backup of your data.")+
 '<div class="split"><div><section class="panel"><h2>Team</h2><form id="team-form" class="stack"><div class="form-row"><label for="team-name">Team name</label><input id="team-name" placeholder="e.g. Red Raptors" value="'+esc(state.teamName)+'" maxlength="120"></div><button type="submit" class="primary">Save team name</button></form></section>'+
 '<section class="panel stack"><h2>Roster · '+state.players.length+' loaded</h2><label for="roster-text">Name, Position, Number</label><textarea id="roster-text" placeholder="Name,Position,Number&#10;Alex Rivera,Forward,9"></textarea>'+btn("load-roster","Load roster","","primary full")+fileLabel("roster-file","Import roster CSV file…",".csv,.tsv,.txt,text/csv,text/plain")+'</section>'+
 '<section class="panel stack"><h2>Schedule · '+state.games.length+' loaded</h2><label for="schedule-text">Date (YYYY-MM-DD), Opponent</label><textarea id="schedule-text" placeholder="Date,Opponent&#10;2026-09-12,Lions FC"></textarea>'+btn("load-schedule","Load schedule","","primary full")+fileLabel("schedule-file","Import schedule CSV file…",".csv,.tsv,.txt,text/csv,text/plain")+'</section></div>'+
 '<div><section class="panel stack"><h2>Backup &amp; restore</h2><p class="muted">Save a backup before switching devices, clearing browser storage or replacing a roster. Photos and stats are included. You can also restore a compatible native soccer.json.</p>'+btn("export-backup","Download backup JSON","","primary full")+fileLabel("backup-file","Restore backup JSON…",".json,application/json")+'</section>'+
 '<section class="panel stack"><h2>Manage data</h2>'+btn("sample","Load sample data","","secondary full")+btn("clear-stats","Clear all stats","","danger full")+'<p class="muted">Clearing stats removes goals, assists and score adjustments, not the roster or schedule.</p></section>'+
 '<section class="panel stack"><h2>App status</h2><div class="status-list"><div class="status-row">Network <strong data-status="network"></strong></div><div class="status-row">Display mode <strong data-status="display"></strong></div><div class="status-row">Offline cache <strong data-status="cache"></strong></div><div class="status-row">Local storage <strong data-status="storage"></strong></div><div class="status-row">Version <strong>'+VERSION+'</strong></div></div><button id="update-button" '+a("reload")+' class="primary full" hidden>Reload updated app</button><p class="muted">All records and photos are stored on this device. Nothing is uploaded by the app. Browser storage can be cleared, so download backups regularly.</p></section></div></div>';
}
function render(){
 if(!initialReady)return;
 $("#team-label").textContent=M.team(state);
 document.querySelectorAll("[data-tab]").forEach(b=>{const on=b.dataset.tab===tab;b.classList.toggle("active",on);if(on)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")});
 screen.innerHTML=({game:renderGame,roster:renderRoster,schedule:renderSchedule,report:renderReport,setup:renderSetup}[tab])()+'<div class="footer">SoccerStats v'+VERSION+'</div>';
 updateStatus();
}
function switchTab(next){if(!["game","roster","schedule","report","setup"].includes(next))return;tab=next;render();window.scrollTo(0,0)}
function dialogContent(title,body){editor.innerHTML='<div class="dialog-head"><h2 id="editor-title">'+esc(title)+'</h2><button type="button" '+a("close-editor")+' class="plain">Cancel</button></div><div class="dialog-body">'+body+'</div>';if(!editor.open)editor.showModal()}
function closeEditor(){draft=null;profile=null;editorReturn=null;if(editor.open)editor.close()}
function playerEditor(p=null,returnToProfile=false){
 editorReturn=returnToProfile?p.id:null;
 draft={kind:"player",isNew:!p,value:p?M.clone(p):{id:M.id(),name:"",position:"",number:"",photo:null}};
 let d=draft.value;
 dialogContent(p?"Edit Player":"New Player",'<form id="player-form" class="stack"><div class="avatar-center"><div id="draft-avatar">'+avatar(d,true)+'</div>'+fileLabel("photo-file",d.photo?"Change photo":"Add photo","image/*")+'<button type="button" class="plain" '+a("remove-photo")+' id="remove-photo" '+(!d.photo?"hidden":"")+'>Remove photo</button></div><div class="form-row"><label for="player-name">Name</label><input id="player-name" required value="'+esc(d.name)+'" autocomplete="off" maxlength="160"></div><div class="form-row"><label for="player-position">Position</label><input id="player-position" value="'+esc(d.position)+'" autocomplete="off" maxlength="80"></div><div class="form-row"><label for="player-number">Number</label><input id="player-number" value="'+esc(d.number)+'" inputmode="numeric" autocomplete="off" maxlength="20"></div><button class="primary full" type="submit">'+(p?"Save":"Add player")+'</button>'+(p?btn("delete-player","Delete player",p.id,"danger full"):"")+'</form>');
}
function today(){let d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
function gameEditor(g=null){
 editorReturn=null;draft={kind:"game",isNew:!g,value:g?M.clone(g):{id:M.id(),date:today(),opponent:"",oppGoals:null,ownGoals:null}};
 let d=draft.value;dialogContent(g?"Edit Game":"New Game",'<form id="game-form" class="stack"><div class="form-row"><label for="opponent-name">Opponent</label><input id="opponent-name" required value="'+esc(d.opponent)+'" autocomplete="off" maxlength="160"></div><div class="form-row"><label for="game-date">Date</label><input id="game-date" required type="date" value="'+esc(d.date)+'"></div>'+(g?'<p class="muted">Changing the date or opponent keeps all recorded goals, assists and scores attached to this game.</p>':"")+'<button class="primary full" type="submit">'+(g?"Save":"Add game")+'</button>'+(g?btn("delete-game","Delete game and its stats",g.id,"danger full"):"")+'</form>');
}
function detail(label,value){return '<div class="detail-row"><span class="muted">'+esc(label)+'</span><span>'+esc(value)+'</span></div>'}
function playerProfile(id){
 let p=state.players.find(p=>p.id===id);if(!p)return;
 profile=id;draft=null;editorReturn=null;let g=selectedGame(),cur=g?M.tally(state,g.id).find(l=>l.player.id===id):null,all=M.tally(state).find(l=>l.player.id===id);
 dialogContent("Player Profile",'<div class="avatar-center">'+avatar(p,true)+'<h2>'+esc(M.label(p))+'</h2></div><div class="section-title"><h3>Details</h3></div>'+detail("Name",p.name)+detail("Position",p.position||"Not set")+detail("Number",p.number||"Not set")+(g?'<div class="section-title"><h3>Game stats · '+esc(M.gameLabel(g))+'</h3></div>'+detail("Goals",cur?.goals||0)+detail("Assists",cur?.assists||0):"")+'<div class="section-title"><h3>Season totals</h3></div>'+detail("Goals",all?.goals||0)+detail("Assists",all?.assists||0)+'<div class="button-row">'+btn("edit-profile","Edit player",id,"primary")+'</div>');
}
function refreshDraftPhoto(){if(draft?.kind!=="player")return;$("#draft-avatar").innerHTML=avatar(draft.value,true);$("#remove-photo").hidden=!draft.value.photo}
async function openCrop(file){
 if(!draft||draft.kind!=="player")return;
 if(!file||!file.type.startsWith("image/")&& !/\.(heic|heif|jpg|jpeg|png|webp|gif)$/i.test(file.name))return toast("Choose an image file.");
 const draftId=draft.value.id,url=URL.createObjectURL(file);
 try{
  let img=new Image();
  await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error("This photo format is not supported here. Try JPEG or PNG."));img.src=url});
  if(!draft||draft.value.id!==draftId||!editor.open)return;
  crop={img,zoom:1,x:0,y:0,pointers:new Map(),pinch:null};
  $("#crop-zoom").value="1";cropper.showModal();drawCrop();
 }catch(e){toast(e.message||"Could not open photo.")}finally{URL.revokeObjectURL(url)}
}
function cropClamp(){let c=crop,s=300,base=Math.max(s/c.img.naturalWidth,s/c.img.naturalHeight)*c.zoom;let mx=Math.max(0,(base*c.img.naturalWidth-s)/2),my=Math.max(0,(base*c.img.naturalHeight-s)/2);c.x=Math.min(mx,Math.max(-mx,c.x));c.y=Math.min(my,Math.max(-my,c.y))}
function drawCrop(){if(!crop)return;cropClamp();let c=crop,canvas=$("#crop-canvas"),ctx=canvas.getContext("2d"),s=300,base=Math.max(s/c.img.naturalWidth,s/c.img.naturalHeight)*c.zoom,w=c.img.naturalWidth*base,h=c.img.naturalHeight*base;ctx.fillStyle="#000";ctx.fillRect(0,0,s,s);ctx.drawImage(c.img,(s-w)/2+c.x,(s-h)/2+c.y,w,h)}
function cancelCrop(){crop=null;if(cropper.open)cropper.close()}
$("#crop-zoom").addEventListener("input",e=>{if(crop){crop.zoom=Number(e.target.value);drawCrop()}});
const cv=$("#crop-canvas");
cv.addEventListener("pointerdown",e=>{if(!crop)return;e.preventDefault();cv.setPointerCapture(e.pointerId);crop.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(crop.pointers.size===2){let [p,q]=[...crop.pointers.values()];crop.pinch={distance:Math.hypot(p.x-q.x,p.y-q.y),zoom:crop.zoom}}});
cv.addEventListener("pointermove",e=>{if(!crop||!crop.pointers.has(e.pointerId))return;let old=crop.pointers.get(e.pointerId);crop.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(crop.pointers.size===2&&crop.pinch){let [p,q]=[...crop.pointers.values()];if(crop.pinch.distance>0)crop.zoom=Math.min(4,Math.max(1,crop.pinch.zoom*Math.hypot(p.x-q.x,p.y-q.y)/crop.pinch.distance));$("#crop-zoom").value=String(crop.zoom)}else if(crop.pointers.size===1){let scale=300/cv.getBoundingClientRect().width;crop.x+=(e.clientX-old.x)*scale;crop.y+=(e.clientY-old.y)*scale}drawCrop()});
function endPointer(e){if(crop){crop.pointers.delete(e.pointerId);crop.pinch=null}}
cv.addEventListener("pointerup",endPointer);cv.addEventListener("pointercancel",endPointer);cv.addEventListener("lostpointercapture",endPointer);
cropper.addEventListener("click",e=>{let b=e.target.closest("[data-crop]");if(!b)return;if(b.dataset.crop==="cancel")cancelCrop();else if(crop&&draft?.kind==="player"){try{draft.value.photo=cv.toDataURL("image/jpeg",.8);cancelCrop();refreshDraftPhoto()}catch(err){toast("Could not save photo.")}}});
cropper.addEventListener("cancel",e=>{e.preventDefault();cancelCrop()});
editor.addEventListener("cancel",e=>{e.preventDefault();if(editorReturn)playerProfile(editorReturn);else closeEditor()});
async function readText(file){
 let buf=new Uint8Array(await file.arrayBuffer());if(buf[0]===255&&buf[1]===254)return new TextDecoder("utf-16le").decode(buf);if(buf[0]===254&&buf[1]===255)return new TextDecoder("utf-16be").decode(buf);try{return new TextDecoder("utf-8",{fatal:true}).decode(buf)}catch{return new TextDecoder("windows-1252").decode(buf)}
}
async function importCSV(kind,raw){
 try{
  let rows=kind==="roster"?M.rosterRows(raw):M.scheduleRows(raw),next=kind==="roster"?M.rosterImport(state,rows):M.scheduleImport(state,rows);
  const old=kind==="roster"?state.players:state.games,newRows=kind==="roster"?next.players:next.games;
  const removed=old.filter(r=>!newRows.some(n=>n.id===r.id)).length,lost=state.events.length-next.events.length;
  if(removed&&!await ask("Replace "+kind+"?","This removes "+removed+" "+(kind==="roster"?"player(s)":"game(s)")+" not present in the new file and "+lost+" associated recorded stat(s). Matched records retain their IDs and data. Download a backup first if needed.","Replace",true))return;
  if(await commit(next))toast(newRows.length+" "+(kind==="roster"?"players":"games")+" loaded.");
 }catch(e){toast(e.message||"Could not import file.")}
}
const SAMPLE_ROSTER="Name,Position,Number\nAlex Rivera,Forward,9\nJordan Lee,Midfielder,10\nSam Okafor,Defender,4\nTaylor Brooks,Midfielder,8\nCasey Nguyen,Goalkeeper,1";
const SAMPLE_SCHEDULE="Date,Opponent\n2026-09-12,Lions FC\n2026-09-19,Rovers United\n2026-09-26,City Strikers";
function download(blob,name){
 const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function slug(s){return s.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"report"}
async function copyText(text){
 try{await navigator.clipboard.writeText(text);return true}catch{
  let el=document.createElement("textarea");el.value=text;el.setAttribute("readonly","");el.className="copy-fallback";document.body.append(el);el.select();let ok=false;try{ok=document.execCommand("copy")}catch{}el.remove();return ok;
 }
}
async function restore(file){
 try{
  let raw=JSON.parse(await readText(file)),result=M.validateBackup(raw),s=result.snapshot;
  let drops=result.dropped?"\n"+result.dropped+" orphaned stat(s) cannot be attached to an existing player/game and will be omitted.":"";
  if(!await ask("Restore backup?","Replace all current local data with "+s.players.length+" players, "+s.games.length+" games and "+s.events.length+" stats?"+drops+"\nDownload a backup first if needed.","Restore",true))return;
  gameID=null;reportGameID=null;if(await commit(s))toast("Backup restored.");
 }catch(e){toast(e.message||"Could not restore backup.")}
}
document.addEventListener("submit",async e=>{
 e.preventDefault();if(working)return;let f=e.target;
 if(f.id==="team-form"){let next={...state,teamName:$("#team-name").value.trim()};if(await commit(next))toast("Team name saved.");return}
 if(f.id==="player-form"&&draft?.kind==="player"){
  let d={...draft.value,name:$("#player-name").value.trim(),position:$("#player-position").value.trim(),number:$("#player-number").value.trim()};if(!d.name)return toast("Enter a player name.");
  let next=M.clone(state);if(next.players.some(p=>p.id!==d.id&&p.name.toLowerCase()===d.name.toLowerCase()))return toast("A player with this name already exists.");
  if(draft.isNew)next.players.push(d);else next.players=next.players.map(p=>p.id===d.id?d:p);
  let ret=editorReturn;if(await commit(next)){if(ret)playerProfile(ret);else closeEditor();toast("Player saved.");}return;
 }
 if(f.id==="game-form"&&draft?.kind==="game"){
  let d={...draft.value,opponent:$("#opponent-name").value.trim(),date:$("#game-date").value};if(!d.opponent||!M.validDate(d.date))return toast("Enter an opponent and valid date.");
  let next=M.clone(state);if(next.games.some(g=>g.id!==d.id&&g.date===d.date&&g.opponent===d.opponent))return toast("This game already exists.");
  if(draft.isNew)next.games.push(d);else next.games=next.games.map(g=>g.id===d.id?{...g,date:d.date,opponent:d.opponent}:g);
  M.sortGames(next);if(await commit(next)){closeEditor();toast("Game saved.");}
 }
});
document.addEventListener("change",async e=>{
 const t=e.target;
 if(t.id==="game-select"){gameID=t.value;render()}
 else if(t.id==="report-game"){reportGameID=t.value;render()}
 else if(t.id==="include-date"){includeDate=t.checked;render()}
 else if(t.id==="photo-file"){let f=t.files?.[0];t.value="";if(f)openCrop(f)}
 else if(["roster-file","schedule-file","backup-file"].includes(t.id)){let f=t.files?.[0];t.value="";if(!f)return;try{if(t.id==="backup-file")await restore(f);else await importCSV(t.id==="roster-file"?"roster":"schedule",await readText(f))}catch(err){toast(err.message||"Couldn't read file.")}}
});
document.addEventListener("click",async e=>{
 let b=e.target.closest("button");if(!b||b.disabled)return;
 if(b.dataset.tab){if(!working)switchTab(b.dataset.tab);return}
 const {action,id,type,key,delta}=b.dataset;if(!action||working)return;
 try{
  if(action==="goto-setup"){switchTab("setup");return}
  if(action==="goto-schedule"){switchTab("schedule");return}
  if(action==="add-player"){playerEditor();return}
  if(action==="edit-player"||action==="edit-profile"){let p=state.players.find(p=>p.id===id);if(p)playerEditor(p,action==="edit-profile");return}
  if(action==="profile"){playerProfile(id);return}
  if(action==="add-game"){gameEditor();return}
  if(action==="edit-game"){let g=state.games.find(g=>g.id===id);if(g)gameEditor(g);return}
  if(action==="close-editor"){if(editorReturn)playerProfile(editorReturn);else closeEditor();return}
  if(action==="remove-photo"){if(draft){draft.value.photo=null;refreshDraftPhoto()}return}
  if(action==="delete-player"){
   let p=state.players.find(p=>p.id===id);if(!p)return;
   if(await ask("Delete player?","Delete "+p.name+" and all of their recorded stats?","Delete player",true)){
    let s=M.clone(state);s.players=s.players.filter(p=>p.id!==id);s.events=s.events.filter(e=>e.playerID!==id);
    if(await commit(s)){closeEditor();toast("Player deleted.")}
   }return;
  }
  if(action==="delete-game"){
   let g=state.games.find(g=>g.id===id);if(!g)return;
   if(await ask("Delete this game?","Delete "+M.gameLabel(g)+" and its goals, assists and scores? For a rain-out, edit the date instead.","Delete game",true)){
    let s=M.clone(state);s.games=s.games.filter(g=>g.id!==id);s.events=s.events.filter(e=>e.gameID!==id);
    if(await commit(s)){closeEditor();toast("Game deleted.")}
   }return;
  }
  if(action==="stat"){
   let p=state.players.find(p=>p.id===id),g=selectedGame();if(!p||!g)return;
   if(await ask("Confirm "+type,type+" for "+M.label(p)+"\n"+M.gameLabel(g),"Confirm")){
    if(await commit(M.addEvent(M.clone(state),p.id,g.id,type)))toast(type+" recorded ✓");
   }return;
  }
  if(action==="score"){await commit(M.adjust(M.clone(state),id,key,Number(delta)));return}
  if(action==="undo-stat"){
   let ev=[...state.events].reverse().find(e=>e.gameID===id);if(!ev)return;let p=state.players.find(p=>p.id===ev.playerID);
   if(await ask("Undo last stat?","Remove "+ev.type.toLowerCase()+" for "+(p?p.name:"this player")+"?","Undo",true)){
    let s=M.clone(state);s.events=s.events.filter(e=>e.id!==ev.id);if(await commit(s))toast("Last stat removed.");
   }return;
  }
  if(action==="report-mode"){reportMode=id;render();return}
  if(action==="copy-summary"||action==="share-summary"){
   let g=effectiveReportGame();if(!g)return;let text=M.summary(state,g,includeDate);
   if(action==="share-summary"&&navigator.share){try{await navigator.share({text});return}catch(err){if(err.name==="AbortError")return}}
   if(await copyText(text))toast("Summary copied ✓");else toast("Select and copy the summary text.");return;
  }
  if(action==="export-csv"||action==="export-pdf"){
   const d=reportData(),base="soccer-stats-"+slug(d.scope);
   if(action==="export-csv")download(new Blob([M.reportCSV(d.lines,d.scope)],{type:"text/csv;charset=utf-8"}),base+".csv");
   else download(SoccerPDF.reportPDF(d.lines,d.scope,M.team(state)),base+".pdf");
   toast("Export prepared.");return;
  }
  if(action==="load-roster"||action==="load-schedule"){let kind=action==="load-roster"?"roster":"schedule";await importCSV(kind,$("#"+kind+"-text").value);return}
  if(action==="export-backup"){download(new Blob([JSON.stringify(state,null,2)],{type:"application/json"}),"soccerstats-backup-"+today()+".json");toast("Backup prepared.");return}
  if(action==="sample"){
   // Replace data only on explicit confirmation if the user has existing records.
   if((state.players.length||state.games.length||state.events.length)&&!await ask("Load sample data?","Replace the current roster and schedule with five fictional players and three games? Existing unmatched stats will be removed.","Load sample",true))return;
   let next=M.scheduleImport(M.rosterImport(M.clone(state),M.rosterRows(SAMPLE_ROSTER)),M.scheduleRows(SAMPLE_SCHEDULE));
   if(await commit(next))toast("Sample data loaded.");return;
  }
  if(action==="clear-stats"){if(await ask("Clear all stats?","Delete every recorded goal, assist and score adjustment? Players and games will remain.","Clear all stats",true)){if(await commit(M.clearStats(M.clone(state))))toast("Stats cleared.")}return}
  if(action==="reload"){location.reload();return}
 }catch(err){console.error(err);toast(err.message||"Something went wrong.")}
});
async function init(){
 try{db=await openDb();let stored=await readDb();if(stored){let checked=M.validateBackup(stored);if(checked.dropped)throw Error("Local data has orphaned stats. Restore a backup instead of overwriting it.");state=checked.snapshot}storageStatus="Saved on this device";}
 catch(e){console.error(e);storageStatus="Unavailable";db?.close();db=null;toast("Local storage could not be opened. Reload or restore after storage is available.")}
 initialReady=true;render();updateNetwork();
}
window.addEventListener("online",updateNetwork);window.addEventListener("offline",updateNetwork);
let modeQuery=matchMedia("(display-mode: standalone)");modeQuery.addEventListener?.("change",updateStatus);
if("serviceWorker" in navigator){
 const wasControlled=!!navigator.serviceWorker.controller;
 navigator.serviceWorker.addEventListener("controllerchange",()=>{cacheStatus="Ready";if(wasControlled){updateReady=true;toast("App update ready. Reload when convenient.")}updateStatus()});
 navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).then(()=>navigator.serviceWorker.ready).then(()=>{cacheStatus=navigator.serviceWorker.controller?"Ready":"Preparing…";updateStatus()}).catch(e=>{console.error(e);cacheStatus="Setup failed";updateStatus()});
}else{cacheStatus="HTTPS required"}
init();
