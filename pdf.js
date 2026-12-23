// Self-contained, offline PDF generation. Report pages are rendered as high-resolution
// JPEGs so Unicode names are preserved without external font or PDF dependencies.
(function(root){
"use strict";
const enc=new TextEncoder();
function from64(s){let b=atob(s),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a}
function makePDFBytes(images){
 const chunks=[],offsets=[0];let len=0;
 const add=b=>{if(typeof b==="string")b=enc.encode(b);chunks.push(b);len+=b.length};
 const obj=(n,parts)=>{offsets[n]=len;add(n+" 0 obj\n");for(const part of parts)add(part);add("\nendobj\n")};
 add("%PDF-1.4\n");add(new Uint8Array([37,226,227,207,211,10]));
 obj(1,["<< /Type /Catalog /Pages 2 0 R >>"]);
 obj(2,["<< /Type /Pages /Count "+images.length+" /Kids ["+images.map((_,i)=>(3+i*3)+" 0 R").join(" ")+"] >>"]);
 images.forEach((img,i)=>{
  let page=3+i*3,im=page+1,stream=page+2;
  obj(page,["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 "+im+" 0 R >> >> /Contents "+stream+" 0 R >>"]);
  obj(im,["<< /Type /XObject /Subtype /Image /Width 1224 /Height 1584 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+img.length+" >>\nstream\n",img,"\nendstream"]);
  let content="q\n612 0 0 792 0 0 cm\n/Im0 Do\nQ\n";
  obj(stream,["<< /Length "+enc.encode(content).length+" >>\nstream\n",content,"endstream"]);
 });
 const start=len;let total=3+images.length*3;
 add("xref\n0 "+total+"\n0000000000 65535 f \n");
 for(let i=1;i<total;i++)add(String(offsets[i]).padStart(10,"0")+" 00000 n \n");
 add("trailer\n<< /Size "+total+" /Root 1 0 R >>\nstartxref\n"+start+"\n%%EOF\n");
 return new Blob(chunks,{type:"application/pdf"});
}
function reportPDF(lines,scope,team){
 const rowsPerPage=26,groups=[];
 for(let i=0;i<lines.length;i+=rowsPerPage)groups.push(lines.slice(i,i+rowsPerPage));
 if(!groups.length)groups.push([]);
 const totals=lines.reduce((a,l)=>[a[0]+l.goals,a[1]+l.assists],[0,0]);
 const images=groups.map((rows,page)=>{
  let c=document.createElement("canvas");c.width=1224;c.height=1584;let x=c.getContext("2d");x.scale(2,2);
  x.fillStyle="#fff";x.fillRect(0,0,612,792);x.fillStyle="#163c26";x.fillRect(0,0,612,10);
  x.font="bold 24px system-ui, sans-serif";x.fillText("SoccerStats",36,49);
  x.fillStyle="#304137";x.font="bold 13px system-ui, sans-serif";x.fillText(team,36,71);
  x.font="12px system-ui, sans-serif";x.fillText(scope,36,90,540);
  x.fillStyle="#eaf2ed";x.fillRect(36,106,540,24);
  x.font="bold 11px system-ui, sans-serif";x.fillStyle="#263d2c";
  x.fillText("Player",43,122);x.fillText("Position",294,122);x.textAlign="center";x.fillText("Goals",478,122);x.fillText("Assists",544,122);x.textAlign="left";
  let y=130;
  function cell(s,left,max){x.save();x.beginPath();x.rect(left,y,max,21);x.clip();x.fillText(s,left,y+15,max);x.restore()}
  for(let i=0;i<rows.length;i++){
   let l=rows[i];if(i%2===0){x.fillStyle="#f5f8f6";x.fillRect(36,y,540,21)}
   x.font="11px system-ui, sans-serif";x.fillStyle="#263d2c";cell(SoccerModel.label(l.player),43,240);cell(l.player.position,294,175);
   x.textAlign="center";x.fillText(String(l.goals),478,y+15);x.fillText(String(l.assists),544,y+15);x.textAlign="left";y+=21;
  }
  if(page===groups.length-1){x.fillStyle="#dceee2";x.fillRect(36,y+2,540,24);x.fillStyle="#163c26";x.font="bold 11px system-ui, sans-serif";x.fillText("Team",43,y+18);x.textAlign="center";x.fillText(String(totals[0]),478,y+18);x.fillText(String(totals[1]),544,y+18);x.textAlign="left"}
  x.fillStyle="#53655a";x.font="10px system-ui, sans-serif";x.fillText("Player statistics only; own goals are included in game scores separately.",36,750,540);x.textAlign="right";x.fillText("Page "+(page+1)+" of "+groups.length,576,768);
  return from64(c.toDataURL("image/jpeg",.93).split(",")[1]);
 });
 return makePDFBytes(images);
}
root.SoccerPDF={reportPDF,makePDFBytes};
})(globalThis);
