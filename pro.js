const raw8=(file,img)=>file&&['image/jpeg','image/png','image/webp'].includes(file.type)?file:processImageSource(img,{paper:true})
function elapsed8(p){
 if(!p.validated)return ''
 let t=Math.max(1,Math.round((p.validated-p.timestamp)/60000))
 return 'Cierre en '+Math.floor(t/60)+' h '+t%60+' min · '+p.validator
}
function code8(p){return 'PA-'+String(p.id).slice(-10).toUpperCase()}
function stampCanvas(c,p){
 const x=c.getContext('2d'),w=c.width,u=Math.min(w/40,c.height/22),h=c.height-7*u
 x.fillStyle='#071323e6';x.fillRect(0,h,w,7*u)
 x.fillStyle=p.urgent?'#ff6571':p.status==='Observación'?'#ffbb47':'#46dbc4';x.fillRect(0,h,.33*u,7*u)
 const line=(s,y,size,color='#fff')=>{x.font='bold '+size*u+'px sans-serif';x.fillStyle=color;x.fillText(s,u,h+y*u,w-2*u)}
 line('LUX   /   PORTAL ALCALÁ     •     '+code8(p),1.35,.94,'#ffc255')
 line(label(p),3,1.27)
 line((p.urgent?'Urgente':p.status==='Observación'?'Pendiente':p.status)+'   /   '+p.partida,4.55,1)
 line([p.inspector,p.dateStr].filter(Boolean).join('   ·   '),6.15,.88,'#c6e6fa')
}
function editor8(c,x){
 const get=id=>document.getElementById(id)
 let undo=[],redo=[],a
 function paint(m){
 const [[i,j],[k,l]]= [m.ps[0],m.ps.at(-1)],r=c.width/38,t=Math.atan2(l-j,k-i)
 x.save();x.strokeStyle=x.fillStyle=m.color;x.lineWidth=r/5;x.lineCap='round';x.lineJoin='round';x.beginPath()
 if(m.tool===0){x.moveTo(i,j);for(const p of m.ps)x.lineTo(...p);x.lineTo(k+.1,l)}
 if(m.tool===1){x.moveTo(i,j);x.lineTo(k,l);for(let d of [-.5,.5]){x.moveTo(k,l);x.lineTo(k-r*Math.cos(t+d),l-r*Math.sin(t+d))}}
 if(m.tool===2)x.arc(i,j,Math.hypot(k-i,l-j),0,7)
 if(m.tool===3)x.rect(i,j,k-i,l-j)
 x.stroke()
 if(m.tool>=4){
 x.font='bold '+r*1.4+'px sans-serif';x.textBaseline='middle'
 if(m.tool>4){x.textAlign='center';x.beginPath();x.arc(k,l,r,0,7);x.fillStyle=m.tool===6?'#ffc248':m.color;x.fill();x.fillStyle=m.tool===6?'black':'white'}
 x.strokeStyle='#101827';x.lineWidth=r/10;x.strokeText(m.txt,k,l);x.fillText(m.txt,k,l)
 }
 x.restore()
 }
 function redraw(){x.drawImage(drawBaseImg,0,0);undo.forEach(paint);if(a)paint(a)}
 function pos(e){let b=c.getBoundingClientRect();return [(e.clientX-b.left)*c.width/b.width,(e.clientY-b.top)*c.height/b.height]}
 c.onpointerdown=e=>{if(!e.isPrimary)return;c.setPointerCapture(e.pointerId);let tool=get('pen8').selectedIndex
 a={ps:[pos(e)],tool,color:drawColor,txt:tool===6?'!':String(1+undo.filter(m=>m.tool===5).length)}}
 c.onpointermove=e=>{if(a&&e.isPrimary){a.ps.push(pos(e));redraw()}}
 c.onpointercancel=()=>{a=null;redraw()}
 c.onpointerup=e=>{if(!a||!e.isPrimary)return;a.ps.push(pos(e));if(a.tool===4)a.txt=prompt('Texto de la marca')?.trim()
 if(a.txt){undo.push(a);redo=[]}a=null;redraw()}
 get('undo8').onclick=()=>{if(undo.length)redo.push(undo.pop());redraw()}
 get('redo8').onclick=()=>{if(redo.length)undo.push(redo.pop());redraw()}
 return ()=>{undo=[];redo=[];a=null}
}
function tools8(p,fix){
 const box=$('tools8');box.replaceChildren()
 if(!fix)button(box,'Editar PRO',()=>studio9(p),'gold')
 if(!fix)button(box,'Mensaje',()=>message9(p))
 if(p.history)button(box,'Cambios',()=>{const d=sheet8('Historial de cambios');el('p',d,p.history,'lines')})
 const raw=fix?p.rawFix:p.original
 if(raw)button(box,'Original',()=>download(raw,'Original_'+(fix?'Correccion_':'')+code8(p)+'.'+raw.type.split('/')[1]))
 button(box,'Ficha PDF',()=>report([p]))
}
function actions8(tower){
 const b=$('actions8');b.replaceChildren()
 if(localShots.length)button(b,'Historial',history8)
 if(localShots.length>1)button(b,'Comparar',compare8)
 if(tower&&apt.includes(currentSubzona))button(b,'Código QR',qr8)
 b.hidden=!b.childElementCount
}
function sheet8(title){
 const d=el('dialog',document.body,'','sheet8'),r=el('div',d,'','row')
 el('strong',r,title);button(r,'Cerrar',()=>d.close())
 d.onclose=()=>d.remove();d.showModal();return d
}
function caption8(s){return formatDateTime(s.when)+' · '+(s.correction?'Corrección':s.p.partida)+' · '+s.p.team}
function history8(){
 const d=sheet8(folder().label+' · '+currentSubzona)
 localShots.forEach((s,i)=>{
 const b=button(d,'',()=>{d.close();showShot(i)},'event8')
 const im=el('img',b);im.loading='lazy';im.src=url(s.blob)
 const text=el('span',b,caption8(s));el('small',text,[phase(s.p),s.p.inspector,s.correction?s.p.resolution:s.p.nota].filter(Boolean).join(' · '))
 })
}
function ghost8(){
 const b=$('ghost8'),o=$('overlay8');b.replaceChildren();o.replaceChildren()
 if(!localShots.length)return
 const n=field(b,'Cámara fantasma',['Sin referencia',...localShots.map((s,i)=>(i+1)+' · '+caption8(s))])
 const range=field(b,'Opacidad','range',40);range.parentElement.hidden=true
 const img=el('img',o);range.oninput=()=>img.style.opacity=range.value/100;range.oninput()
 n.onchange=()=>{let s=localShots[n.selectedIndex-1];range.parentElement.hidden=img.hidden=!s
 if(s)img.src=url((s.correction?s.p.rawFix:s.p.original)||s.blob)}
 img.hidden=true
}
function route8(){
 const m=location.hash.match(/^#apt=(\d+)-(\d)$/);if(!m)return
 const f=FOLDERS.filter(x=>x.category==='niveles')[+m[1]],z=apt[+m[2]]
 if(f&&z&&canLeave()){locate(f,z);go('capture')}
}
window.addEventListener('hashchange',route8)
function qr8(){
 const dest=location.origin+location.pathname+'#apt='+FOLDERS.filter(x=>x.category==='niveles').indexOf(folder())+'-'+apt.indexOf(currentSubzona)
 if(!/^https?:/.test(dest))return alert('Abrí la aplicación desde su dirección web para generar el QR.')
 const q=new QR8(0,0);q.addData(dest);q.make()
 const d=sheet8('Acceso al apartamento'),c=el('canvas',d),n=q.getModuleCount(),x=c.getContext('2d')
 c.width=(n+8)*10;c.height=c.width+80;x.fillStyle='white';x.fillRect(0,0,c.width,c.height);x.fillStyle='black'
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))x.fillRect((j+4)*10,(i+4)*10,10,10)
 x.textAlign='center';x.font='bold 26px sans-serif';x.fillText('Portal Alcalá',c.width/2,c.width+14);x.fillText(folder().label+' · '+currentSubzona,c.width/2,c.width+51)
 el('p',d,'Abre la ubicación. Cada navegador muestra sus propias fotos y requiere acceso al sitio.')
 button(d,'Descargar QR para imprimir',()=>c.toBlob(b=>download(b,folder().label+' '+currentSubzona+'.png')),'gold')
}
async function compare8(){
 const d=sheet8('Antes y después'),shots=[...localShots].reverse(),names=shots.map((s,i)=>(i+1)+' · '+caption8(s))
 const a=field(d,'Antes',names),b=field(d,'Después',names,names.at(-1))
 const c=el('canvas',d),x=c.getContext('2d'),r=field(d,'Deslizá para comparar','range',50)
 const save=button(d,'Guardar comparativa JPG',()=>c.toBlob(blob=>download(blob,'Comparativa_'+stamp()+'.jpg'),'image/jpeg',.94),'gold')
 let version=0
 async function update(){
 const v=++version;save.disabled=true;r.oninput=null;c.width=1;c.height=1
 if(a.selectedIndex>=b.selectedIndex){save.textContent='Elegí dos fotos en orden cronológico';return}
 const pair=[shots[a.selectedIndex],shots[b.selectedIndex]]
 const imgs=await Promise.all(pair.map(s=>loadImageFromFile(s.blob)))
 if(v!==version)return
 c.width=1600;const h=Math.min(2000,Math.max(700,1600*imgs[0].height/imgs[0].width));c.height=h+205
 r.oninput=()=>{
 const cut=16*r.value
 imgs.forEach((im,i)=>{
 x.save();x.beginPath();x.rect(i?cut:0,0,i?1600-cut:cut,h);x.clip()
 const scale=Math.min(1600/im.width,h/im.height)
 x.fillStyle='#08121e';x.fillRect(0,0,1600,h)
 x.drawImage(im,(1600-im.width*scale)/2,(h-im.height*scale)/2,im.width*scale,im.height*scale);x.restore()
 })
 x.fillStyle='#ffba36';x.fillRect(cut-4,0,8,h)
 x.fillStyle='#122339';x.fillRect(0,h,1600,205)
 x.fillStyle='#ffc053';x.font='bold 40px sans-serif';x.fillText('LUX   /   Portal Alcalá    •    '+label(pair[0].p).split(' · ').slice(0,2).join(' · '),40,h+54)
 x.fillStyle='white';x.font='35px sans-serif';pair.forEach((s,i)=>x.fillText((i?'DESPUÉS    ':'ANTES    ')+caption8(s),40,h+114+i*52,1520))
 }
 r.oninput();save.disabled=false;save.textContent='Guardar comparativa JPG'
 }
 a.onchange=b.onchange=update;await update()
}
