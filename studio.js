function surface(w,h){let c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c}
function jpg9(c,q=.88){return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('No se pudo generar la imagen')),'image/jpeg',q))}
function warp9(c,points){
 const [[a,b],[d,e],[g,h],[j,k]]=points
 const dx=a-d+g-j,dy=b-e+h-k,det=(d-g)*(k-h)-(j-g)*(e-h)
 if(!points.every(([u,v],i)=>{const [x,y]=points[(i+1)%4],[l,m]=points[(i+2)%4];return (x-u)*(m-y)-(y-v)*(l-x)>0})||Math.abs(det)<100)throw Error('Marcá cuatro esquinas distintas')
 const p=(dx*(k-h)-dy*(j-g))/det,q=((d-g)*dy-(e-h)*dx)/det
 const out=surface(Math.min(c.width,Math.max(Math.hypot(d-a,e-b),Math.hypot(g-j,h-k))),Math.min(c.height,Math.max(Math.hypot(j-a,k-b),Math.hypot(g-d,h-e))))
 const x=out.getContext('2d'),img=x.createImageData(out.width,out.height),src=new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer),to=new Uint32Array(img.data.buffer)
 for(let y=0;y<out.height;y++)for(let i=0;i<out.width;i++){
 const u=i/out.width,v=y/out.height,z=1+p*u+q*v
 const X=((d-a+p*d)*u+(j-a+q*j)*v+a)/z,Y=((e-b+p*e)*u+(k-b+q*k)*v+b)/z
 to[y*out.width+i]=src[Math.floor(Y)*c.width+Math.floor(X)]
 }
 x.putImageData(img,0,0);return out
}
const marks9=['Tomacorriente','Interruptor','Luminaria','Tablero','Caja de registro','Canalización','Puesta a tierra','Riesgo eléctrico','Recorrido']
function transform9(c,m){
 const w=c.width,h=c.height,r=Math.min(w,h)/24
 if(m.t==='Perspectiva')return warp9(c,m.pts)
 if(m.t==='Girar'){const o=surface(h,w),x=o.getContext('2d');x.translate(h,0);x.rotate(Math.PI/2);x.drawImage(c,0,0);return o}
 const [[a,b],[i,j]]=m.pts,x=c.getContext('2d'),l=Math.min(a,i),top=Math.min(b,j),W=Math.abs(i-a),H=Math.abs(j-b)
 if(m.t==='Recorte'){const o=surface(Math.min(w,W),Math.min(h,H));o.getContext('2d').drawImage(c,-l,-top);return o}
 x.save();x.lineCap='round';x.lineJoin='round';x.strokeStyle=x.fillStyle=m.color;x.lineWidth=Math.max(2,r*.14);x.font='bold '+r*.85+'px sans-serif';x.textBaseline='middle';x.textAlign='center'
 function line(u,v,s,t){x.beginPath();x.moveTo(u,v);x.lineTo(s,t);x.stroke()}
 function arrow(u,v,s,t){const angle=Math.atan2(t-v,s-u);for(let z of [-.55,.55])line(s,t,s-r*Math.cos(angle+z),t-r*Math.sin(angle+z))}
 function tag(txt,u,v){
 const width=Math.min(w,x.measureText(txt).width+r*.8);u=Math.max(width/2,Math.min(w-width/2,u));v=Math.max(r,Math.min(h-r,v))
 x.fillStyle='#09182bea';x.fillRect(u-width/2,v-r*.78,width,r*1.56);x.fillStyle=m.color;x.fillText(txt,u,v,width-r*.4)
 }
 if(m.t==='Luz y contraste'){
 const pixels=x.getImageData(0,0,w,h),data=pixels.data
 for(let n=0;n<data.length;n+=4)for(let k=0;k<3;k++)data[n+k]=(data[n+k]-128)*m.contrast/100+128+m.light
 x.putImageData(pixels,0,0)
 }else if(m.t==='Ocultar'){x.fillStyle='#101824';x.fillRect(l,top,W,H)}
 else if(m.t==='Desenfoque'){
 const o=surface(W/18,H/18);o.getContext('2d').drawImage(c,l,top,W,H,0,0,o.width,o.height);x.drawImage(o,l,top,W,H)
 }else if(m.t==='Lupa'){
 const R=4*r,u=Math.max(R,Math.min(w-R,i)),v=Math.max(R,Math.min(h-R,j)),o=surface(2*R,2*R)
 o.getContext('2d').drawImage(c,a-R/3,b-R/3,2*R/3,2*R/3,0,0,2*R,2*R)
 line(a,b,u,v);x.beginPath();x.arc(a,b,R/3,0,7);x.stroke();x.beginPath();x.arc(u,v,R,0,7);x.stroke();x.clip();x.drawImage(o,u-R,v-R)
 }else if(m.t==='Texto')tag(m.txt,i,j)
 else if(m.t==='Símbolo'){
 const idx=marks9.indexOf(m.txt)
 if(idx===5||idx===8){line(a,b,i,j);arrow(a,b,i,j);tag(m.txt,(i+a)/2,(b+j)/2)}
 else{ x.beginPath();x.arc(i,j,r*1.25,0,7);x.fillStyle='#09182b';x.fill();x.stroke();x.fillStyle=m.color;x.fillText(['Ⅱ','S','⊗','TD','CR','','⏚','!'][idx],i,j);tag(m.txt,i,j+2.2*r)}
 }else if(m.t==='Rectángulo')x.strokeRect(l,top,W,H)
 else if(m.t==='Círculo'){x.beginPath();x.arc(a,b,Math.hypot(i-a,j-b),0,7);x.stroke()}
 else if(m.t==='Trazo'){x.beginPath();for(const pt of m.pts)x.lineTo(...pt);x.stroke()}
 else{line(a,b,i,j);arrow(a,b,i,j);if(m.t==='Cota'){arrow(i,j,a,b);tag(m.txt,(i+a)/2,(b+j)/2)}}
 x.restore();return c
}
async function studio9(p){
 const d=sheet8('Editar PRO'),img=await loadImageFromFile(p.base9||p.blob)
 let ops=JSON.parse(p.ops9||'[]'),redo=[],pts=[],result
 const stage=el('div',d,'','stage9'),c=el('canvas',stage),hint=el('small',d)
 const tools=['Lupa','Cota','Símbolo','Texto','Flecha','Círculo','Rectángulo','Trazo','Desenfoque','Ocultar','Recorte','Perspectiva','Luz y contraste']
 const row=el('div',d,'','pair9'),tool=field(row,'Herramienta',tools),color=field(row,'Color',['Amarillo','Rojo','Blanco','Cian','Verde'])
 const sym=field(d,'Símbolo',marks9),txt=field(d,'Texto o medida manual')
 const adjust=el('div',d),light=field(adjust,'Brillo','range',50),contrast=field(adjust,'Contraste','range',50)
 const bar=el('div',d,'','bar9')
 button(bar,'Deshacer',()=>{if(pts.length)pts=[];else if(ops.length)redo.push(ops.pop());draw()})
 button(bar,'Rehacer',()=>{if(redo.length)ops.push(redo.pop());draw()})
 button(bar,'Girar 90°',()=>commit({t:'Girar'}))
 function draw(){
 const base=surface(img.width,img.height);base.getContext('2d').drawImage(img,0,0)
 result=ops.reduce(transform9,base);preview()
 }
 function preview(){
 c.width=result.width;c.height=result.height;const x=c.getContext('2d');x.drawImage(result,0,0)
 if(!pts.length)return
 x.strokeStyle='#ffc04c';x.lineWidth=c.width/175;x.beginPath()
 for(const [u,v] of pts){x.lineTo(u,v);x.fillStyle='#ffc04c';x.fillRect(u-6,v-6,12,12)}x.stroke()
 }
 function commit(m){
 pts=[];ops.push(m);try{draw();redo=[]}catch(e){ops.pop();draw();alert(e.message)}
 }
 tool.onchange=()=>{
 pts=[];preview();const t=tool.value
 sym.parentElement.hidden=t!=='Símbolo';txt.parentElement.hidden=!['Texto','Cota'].includes(t);adjust.hidden=t!=='Luz y contraste'
 hint.textContent=({Lupa:'Arrastrá del detalle hacia donde querés la ampliación.',Cota:'Escribí la medida real y trazá la cota. La foto no calcula distancias.',Perspectiva:'Tocá las cuatro esquinas desde arriba a la izquierda, en sentido horario.',Símbolo:'Tocá la ubicación o arrastrá para indicar un recorrido.',Texto:'Escribí el texto y tocá la foto.',Desenfoque:'Arrastrá sobre el área. Para datos sensibles usá Ocultar.', 'Luz y contraste':'Ajustá los controles y tocá Aplicar.'})[t]||'Arrastrá sobre la fotografía para marcar el área.'
 }
 button(adjust,'Aplicar',()=>{commit({t:tool.value,light:(light.value-50)*2,contrast:+contrast.value+50,pts:[[0,0],[0,0]]});light.value=contrast.value=50})
 function pos(e){const r=c.getBoundingClientRect();return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height].map((v,i)=>Math.max(0,Math.min(v,i?c.height:c.width)))}
 c.onpointerdown=e=>{if(!e.isPrimary||!adjust.hidden)return
 if(tool.value==='Perspectiva'){pts.push(pos(e));preview();if(pts.length===4)commit({t:'Perspectiva',pts});return}
 c.setPointerCapture(e.pointerId);pts=[pos(e)]}
 c.onpointermove=e=>{if(!c.hasPointerCapture(e.pointerId)||!pts.length)return
 if(tool.value==='Trazo')pts.push(pos(e));else pts[1]=pos(e);preview()}
 c.onpointercancel=()=>{pts=[];preview()}
 c.onpointerup=e=>{
 if(!pts.length||tool.value==='Perspectiva'||!e.isPrimary)return
 const t=tool.value;if(t==='Trazo')pts.push(pos(e));else pts[1]=pos(e)
 if(!txt.parentElement.hidden&&!txt.value.trim()){pts=[];txt.focus();preview();return}
 if(['Recorte','Desenfoque','Ocultar'].includes(t)&&[0,1].some(i=>Math.abs(pts[0][i]-pts[1][i])<8)){pts=[];preview();return}
 commit({t,pts,color:['#ffc33d','#ff4949','#ffffff','#58dafa','#41eb9c'][color.selectedIndex],txt:t==='Símbolo'?sym.value:txt.value.trim()})
 }
 draw();tool.onchange()
 const out=el('div',d,'','bar9')
 let note=p.nota||''
 const feedback=el('small',d)
 button(out,'Leer texto · IA',()=>read9(result,p,text=>{note=[note,text].filter(Boolean).join(' · ');feedback.textContent='Nota al guardar · '+note}))
 button(out,'Guardar edición',async()=>lock(async()=>{
 const blob=ops.length?await jpg9(result):p.base9||p.blob
 await persist({...p,nota:note,base9:p.base9||p.blob,ops9:JSON.stringify(ops),blob},'Edición PRO · '+ops.length+' operaciones')
 d.close();$('btnCloseModal').click();await refreshUI();showToast('Edición guardada')
 }),'gold')
 el('small',d,'Podés deshacer cambios al volver a editar. El ZIP y el respaldo incluyen originales sin ocultar. Compartí el JPG editado si ocultaste datos.')
}
async function read9(source,p,apply){
 const d=sheet8('Lectura de placa'),msg=el('p',d,'Procesando en este dispositivo…')
 let worker
 try{
 const base=new URL('./ocr/',document.baseURI).href
 worker=await Tesseract.createWorker('eng',1,{workerPath:base+'worker.min.js',workerBlobURL:false,corePath:base+'tesseract-core-lstm.js',langPath:base,gzip:false,cacheMethod:'none',errorHandler:()=>{msg.textContent='No se pudo cargar el lector local. Probá abrir el sitio en Chrome.'}})
 const {data}=await worker.recognize(source)
 msg.textContent='Verificá letras, unidades y números. El modelo está entrenado en inglés.'
 const n=field(d,'Texto detectado','area',data.text.trim());n.rows=5
 button(d,'Copiar texto',()=>copy9(n.value))
 if(apply)button(d,'Añadir a esta evidencia',()=>{if(n.value.trim()){apply(n.value.trim());d.close()}},'gold')
 else button(d,'Añadir a nota de captura',()=>{if(!n.value.trim())return;$('notaInput').value=[$('notaInput').value,n.value.trim()].filter(Boolean).join(' · ');d.close();alert('Añadido al formulario de la próxima captura. La evidencia anterior no cambia.')})
 }catch{msg.textContent='Lector no disponible. Abrí la app desde su dirección web y probá nuevamente.'}
 finally{worker?.terminate()}
}
async function copy9(s){try{await navigator.clipboard.writeText(s);alert('Texto copiado')}catch{prompt('Copiá el texto',s)}}
function message9(p){
 const d=sheet8('Mensaje de obra')
 const n=field(d,'Revisá antes de compartir','area',['Portal Alcalá · '+(openUrgent(p)?'URGENTE':phase(p)),label(p),p.partida,p.nota,p.owner&&'Responsable: '+p.owner,p.due&&'Plazo: '+p.due,status(p)==='Pendiente'?'Favor confirmar la corrección con fotografía.':'Registro para seguimiento.',code8(p)].filter(Boolean).join('\n'))
 n.rows=8;button(d,'Copiar para WhatsApp',()=>copy9(n.value))
 if(navigator.share)button(d,'Compartir',async()=>{const f=new File([p.blob],p.filename,{type:'image/jpeg'});try{await navigator.share({text:n.value,...(navigator.canShare?.({files:[f]})?{files:[f]}:{})})}catch{}})
}
async function collage9(){
 const list=chosen(),d=sheet8('Resumen fotográfico'),c=el('canvas',d),x=c.getContext('2d')
 c.width=1600;c.height=158+list.length/2*674
 x.fillStyle='#0b1728';x.fillRect(0,0,c.width,c.height);x.fillStyle='#ffbf40';x.font='bold 46px sans-serif';x.fillText('LUX   /   PORTAL ALCALÁ',40,70)
 x.font='30px sans-serif';x.fillStyle='white';x.fillText('Supervisión de obra    •    '+getTodayKey(),42,119)
 for(const [i,p] of list.entries()){
 const im=await loadImageFromFile(p.blob),u=32+780*(i%2),v=146+674*Math.floor(i/2),k=Math.min(756/im.width,540/im.height)
 x.fillStyle='#152638';x.fillRect(u,v,756,648);x.drawImage(im,u+(756-im.width*k)/2,v+(540-im.height*k)/2,im.width*k,im.height*k)
 x.fillStyle='#81ddff';x.font='bold 30px sans-serif';x.fillText(label(p),u+18,v+584,718)
 x.fillStyle='white';x.font='26px sans-serif';x.fillText(day(p.timestamp)+' · '+p.partida,u+18,v+624,718)
 }
 button(d,'Descargar JPG',async()=>download(await jpg9(c),'Resumen_'+stamp()+'.jpg'),'gold')
}
function analyze9(img){
 const c=surface(160,120),x=c.getContext('2d');x.drawImage(img,0,0,160,120)
 const data=x.getImageData(0,0,160,120).data,y=new Float32Array(19200)
 let lap=0,avg=0,sq=0,hash=2166136261
 for(let i=0;i<y.length;i++){
 const n=i*4,v=y[i]=data[n]*.3+data[n+1]*.59+data[n+2]*.11
 avg+=v;sq+=v*v;hash=Math.imul(hash^Math.round(v),16777619)
 }
 for(let i=161;i<19039;i++)if(i%160&&i%160!==159)lap+=(4*y[i]-y[i-1]-y[i+1]-y[i-160]-y[i+160])**2
 avg/=y.length
 return {hash9:String(hash),blur9:lap/18644<42,dark9:avg<43,low9:sq/y.length-avg*avg<380}
}
const session9=new Set()
function check9(img){
 const a=analyze9(img),duplicate=session9.has(a.hash9)||allPhotos.some(p=>p.hash9===a.hash9)
 const warning=[duplicate?'Posible duplicado':'',a.dark9?'Muy oscura':a.blur9?'Posible desenfoque':''].filter(Boolean)
 return warning.length&&!confirm(warning.join(' · ')+'. ¿Guardar de todos modos?')?null:a
}
function coverage9(){
 const d=sheet8('Cobertura fotográfica'),date=field(d,'Jornada','date',getTodayKey()),box=el('div',d)
 function draw(){
 box.replaceChildren()
 const levels=FOLDERS.filter(f=>f.category==='niveles'),photos=allPhotos.filter(p=>day(p.timestamp)===date.value||p.fixedAt&&day(p.fixedAt)===date.value)
 const total=el('h2',box);let count=0
 el('small',box,'Fotos del día por apartamento. ! indica urgencias abiertas de cualquier fecha. No mide avance físico.')
 for(const f of levels){
 const group=el('details',box),s=el('summary',group),grid=el('div',group,'','grid9')
 let n=0,u=0
 for(const a of apt){
 const here=p=>p.folderId===f.id&&p.subzona===a
 const size=photos.filter(here).reduce((z,p)=>z+Number(day(p.timestamp)===date.value)+Number(!!p.fixedAt&&day(p.fixedAt)===date.value),0)
 const urgent=allPhotos.some(p=>here(p)&&openUrgent(p))
 if(size)n++;if(urgent)u++
 button(grid,a+' · '+size+(urgent?' !':''),()=>{d.close();locate(f,a);go('capture')},urgent?'critical':size?'good':'')
 }
 s.textContent=f.label+'   ·   '+n+'/8'+(u?'   ·   '+u+' con urgencia':'');count+=n
 }
 total.textContent=count+' de '+levels.length*8+' documentados'
 }
 date.onchange=draw;draw()
}
function week9(){
 const d=sheet8('Informe semanal'),date=field(d,'Último día','date',getTodayKey()),body=el('div',d)
 function draw(){
 if(!date.value)return
 const start=new Date(date.value+'T12:00:00');start.setDate(start.getDate()-6)
 const from=day(+start),within=t=>!!t&&day(t)>=from&&day(t)<=date.value
 const list=allPhotos.filter(p=>within(p.timestamp)||within(p.fixedAt)||within(p.validated))
 body.replaceChildren()
 const n=field(body,'Resumen de siete días','area',['Portal Alcalá | '+from+' al '+date.value, list.filter(p=>within(p.timestamp)).length+' registros nuevos',list.filter(p=>within(p.fixedAt)).length+' correcciones presentadas',list.filter(p=>within(p.validated)).length+' cierres validados',...teams.map(t=>t+' · '+list.filter(p=>p.team===t&&within(p.timestamp)).length+' registros'), 'Pendientes actuales del período',...list.filter(p=>status(p)==='Pendiente').map(p=>(p.urgent?'! ':'')+label(p)+' · '+p.partida+' · '+p.nota)].join('\n'))
 n.rows=10;button(body,'Copiar resumen',()=>copy9(n.value))
 if(list.length)button(body,'Anexo fotográfico PDF',()=>{d.close();report(list)})
 }
 date.onchange=draw;draw()
}
function inspector9(){
 const root=$('inspect9');root.replaceChildren()
 const r=el('div',root,'','pair9')
 const z=field(r,'Ubicación',spaces,currentSubzona);z.parentElement.hidden=currentCategory!=='niveles'
 const state=field(r,'Registro',['Avance','Pendiente','Urgente'],urgent?'Urgente':currentStatus==='Observación'?'Pendiente':'Avance')
 const job=field(root,'Actividad',options(),task()),line=el('div',root,'','bar9'),last=el('img',line)
 last.hidden=true;last.width=46;last.height=46;last.id='latest9'
 const note=el('input',line);note.placeholder='Nota en sitio';note.value=$('notaInput').value
 note.oninput=()=>$('notaInput').value=note.value
 button(line,'Dictar',()=>voice(note))
 function sync(){
 if(busy)return
 currentStatus=state.value==='Avance'?'Avance':'Observación';urgent=state.value==='Urgente'
 $('partidaSelect').value=job.value
 $('burstTargetLabel').textContent=folder().label+' · '+currentSubzona
 $('burstPartidaLabel').textContent=currentTeam+' · '+job.value
 }
 job.onchange=state.onchange=sync
 z.onchange=()=>{if(busy)return;currentSubzona=z.value;pinDraft=null;note.value='';note.oninput();$('owner').value=$('due').value=''
 capture();job.replaceChildren(...options().map(v=>new Option(v,v)));job.value=task();ghost8();last.hidden=true;sync()}
}
async function sum9(blob){
 const parts=[]
 for(let i=0;i<blob.size;i+=4194304)parts.push(await crypto.subtle.digest('SHA-256',await blob.slice(i,i+4194304).arrayBuffer()))
 return new Uint8Array(await crypto.subtle.digest('SHA-256',await new Blob(parts).arrayBuffer()))
}
async function protect9(blob){return new Blob([blob,await sum9(blob),'PA9!'])}
async function restore9(file){
 const checked=await file.slice(-4).text()==='PA9!'
 if(checked){
 const body=file.slice(0,-36),hash=await sum9(body),expect=new Uint8Array(await file.slice(-36,-4).arrayBuffer())
 if(!hash.every((v,i)=>v===expect[i]))throw Error('El respaldo está dañado. No se importó nada.')
 file=body
 }
 const rows=await unpack(file)
 for(const p of rows)if(p.ops9){
 const ops=JSON.parse(p.ops9)
 if(!Array.isArray(ops)||ops.some(m=>!m||typeof m.t!=='string'||(m.t!=='Girar'&&(!Array.isArray(m.pts)||m.pts.length<(m.t==='Perspectiva'?4:2)||m.pts.some(pt=>!Array.isArray(pt)||pt.length!==2||pt.some(z=>!Number.isFinite(z)||z<0||z>8192))))))throw Error('Historial de edición inválido')
 }
 return new Promise(done=>{
 const d=sheet8('Revisar respaldo');d.addEventListener('close',()=>done(null))
 el('p',d,(checked?'Integridad verificada':'Copia sin suma de control · estructura validada')+' · '+rows.length+' registros')
 const list=[...new Set(rows.filter(p=>!p.book).map(p=>p.folderLabel))].sort((a,b)=>a.localeCompare(b,'es',{numeric:true}))
 const scope=field(d,'Restaurar',['Todo el respaldo',...list])
 el('small',d,'Al elegir una ubicación se recuperan solo sus fotografías y seguimiento. Los vales y bitácoras requieren el respaldo completo.')
 button(d,'Continuar',()=>{done(scope.selectedIndex?rows.filter(p=>!p.book&&p.folderLabel===scope.value):rows);d.close()},'gold')
 })
}
