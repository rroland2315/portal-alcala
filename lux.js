const fold10=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
function location10(q){
 const num=q.match(/\b(?:apto\.?|apartamento|apartment|apt)\s*#?\s*(\d{1,4})\b/i)?.[1]
 const floor=q.match(/\bnivel\s*(\d+)/i)?.[1]
 const n=num?.length>=3?Number(num.slice(0,-2)):Number(floor),a=Number(num?.slice(-2))
 return {level:n?'Nivel '+n:'',zone:a?'Apto '+a:'',invalid:!!((num&&(!a||a>8))||((floor||num?.length>=3)&&(!n||n>21))||(floor&&n!==+floor))}
}
const active10=()=>byType('vale').map(bookData).filter(v=>!v.voided)
function daily10(){
 const date=getTodayKey(),today=t=>t&&day(t)===date,photos=allPhotos.filter(p=>today(p.timestamp)),fixed=allPhotos.filter(p=>today(p.fixedAt))
 const seen=new Set([...photos,...fixed].filter(p=>p.category==='niveles'&&apt.includes(p.subzona)).map(p=>p.folderId+p.subzona))
 const issues=openRows(),moves=entries('stock',date).map(bookData).filter(x=>x.valeId&&x.Concepto==='Entrega')
 const first=issues.slice().sort((a,b)=>Number(b.urgent)-Number(a.urgent)||Number(overdue(b))-Number(overdue(a))||a.timestamp-b.timestamp).slice(0,5)
 return ['Portal Alcalá · '+date,'Informe diario de supervisión','', (photos.length+fixed.length)+' fotos de obra · '+seen.size+' apartamentos documentados',allPhotos.filter(p=>today(p.validated)).length+' cierres validados hoy',new Set(moves.map(x=>x.valeId)).size+' vales con entregas hoy',issues.length+' pendientes actuales · '+issues.filter(openUrgent).length+' urgentes · '+issues.filter(overdue).length+' vencidos','','Prioridades de seguimiento',...first.map(p=>(p.urgent?'URGENTE · ':'')+label(p)+' · '+p.partida+(p.due?' · '+p.due:'')),...(!first.length?['Sin pendientes registrados']:[])].join('\n')
}
function estimate10(count){
 const map=new Map(),alerts=[],forecast=[]
 for(const v of active10()){
 if(!apt.includes(v.zone)||!/^Nivel /.test(v.level))continue
 for(const m of v.lines){
 const k=key72(m),z=v.level+' · '+v.zone
 if(!map.has(k))map.set(k,{name:m.name,unit:m.unit,values:new Map()})
 const values=map.get(k).values;values.set(z,(values.get(z)||0)+zero72(m))
 }}
 for(const {name,unit,values} of map.values()){
 const sample=[...values].filter(x=>x[1]>0),n=sample.length
 if(n<3)continue
 const total=sum(sample.map(x=>x[1]))
 forecast.push(name+' · '+round72(total/n*count)+' '+unit+' para '+count+' aptos. Promedio de '+n+' aptos.')
 if(n>=4)for(const [z,v] of sample){
 const base=(total-v)/(n-1)
 if(v>base*1.3)alerts.push(z+' · '+name+' · '+round72(v)+' '+unit+' (+'+Math.round((v/base-1)*100)+' % frente a los demás)')
 }
 }
 return ['Estimación de entregas netas',...forecast.length?forecast:['Faltan al menos 3 apartamentos con entregas del mismo material y unidad.'],'','Valores por revisar',...alerts.length?alerts:['Sin alertas con la muestra disponible.'],'','Se excluyen anulaciones y se restan devoluciones. La alerta requiere 4 apartamentos y más del 30 % sobre el promedio de los demás. Verificá la etapa y el tipo de apartamento antes de pedir material.'].join('\n')
}
function ask10(input){
 const q=fold10(input),team=teams.find(t=>new RegExp('\\b'+t+'\\b','i').test(q)),{level,zone,invalid}=location10(q)
 if(invalid)return 'Revisá el nivel (1–21) y el apartamento (1–8).'
 const match=(l,z,t)=>(!team||team===t)&&(!level||level===l)&&(!zone||zone===z)
 const ctx=[level,zone,team].filter(Boolean).join(' · ')
 if(/informe|resumen/.test(q))return daily10()
 if(/estim|previ|consumo|proyec/.test(q))return estimate10(Math.max(1,Math.min(168,Number(q.match(/(\d+)\s*(?:aptos|apartamentos)/)?.[1])||8)))
 if(/faltan|sin foto|sin evidencia|sin documentar/.test(q)){
 const lines=[]
 for(const f of FOLDERS.filter(f=>f.category==='niveles')){
 const missing=apt.filter(a=>match(f.label,a,team)&&!allPhotos.some(p=>p.folderId===f.id&&p.subzona===a&&(!team||p.team===team)&&[p.timestamp,p.fixedAt].some(t=>t&&day(t)===getTodayKey())))
 if(missing.length)lines.push(f.label+' · '+missing.map(a=>a.slice(5)).join(', '))
 }
 return 'Apartamentos sin foto hoy '+(team||'')+'\n'+(lines.join('\n')||'Todos documentados.')
 }
 if(/material|entreg|vale/.test(q)){
 const totals=new Map()
 for(const v of active10().filter(v=>match(v.level,v.zone,v.team)))for(const m of v.lines)if(zero72(m)>0){
 const k=[v.level,v.zone,m.name,m.unit].join(' · ');totals.set(k,(totals.get(k)||0)+zero72(m))}
 return 'Entregas netas acumuladas · '+(ctx||'Todo el proyecto')+'\n'+([...totals].map(([k,n])=>k+' · '+round72(n)).join('\n')||'Sin entregas detalladas.')
 }
 if(/pendiente|urgente|observacion|vencid|abiert|correccion/.test(q)){
 const monday=new Date();monday.setHours(0,0,0,0);monday.setDate(monday.getDate()-(monday.getDay()+6)%7)
 const week=q.includes('esta semana')
 const age=week?0:Number(q.match(/(\d+)\s*dias/)?.[1])||(/siete dias|semana/.test(q)?7:0)
 const rows=openRows().filter(p=>(!week||p.timestamp>=+monday)&&match(p.folderLabel,p.subzona,p.team)&&(!q.includes('urgente')||openUrgent(p))&&(!q.includes('vencid')||overdue(p))&&Date.now()-p.timestamp>=age*86400000)
 if(/mas |ranking/.test(q)&&!team)return 'Pendientes por subcontrato\n'+teams.map(t=>[t,rows.filter(p=>p.team===t).length]).sort((a,b)=>b[1]-a[1]).map(r=>r.join(' · ')).join('\n')
 return rows.length+' pendientes · '+(ctx||'Todo el proyecto')+(week?' · registrados esta semana':'')+(age?' · desde hace '+age+' días o más':'')+'\n'+rows.map(p=>[openUrgent(p)?'URGENTE':'',label(p),p.partida,p.nota,p.due].filter(Boolean).join(' · ')).join('\n')
 }
 return 'Probá una de las consultas sugeridas. Podés indicar subcontrato, nivel y apartamento.'
}
function lux10(){
 const d=sheet8('LUX AI'),n=field(d,'Consulta local','text')
 n.placeholder='Pendientes de JMSAR'
 const actions=el('div',d,'','bar9'),chips=el('div',d,'','grid9'),out=el('pre',d,'','answer10')
 function run(q){n.value=q;out.textContent=ask10(q);n.blur();out.scrollTop=0}
 button(actions,'Consultar',()=>run(n.value),'gold')
 button(actions,'Copiar respuesta',()=>copy9(out.textContent))
 n.onkeydown=e=>{if(e.key==='Enter')run(n.value)}
 for(const q of ['Informe de hoy','Pendientes de JMSAR','Abiertos hace 7 días','¿Quién tiene más pendientes?','Materiales del Apto 503','¿Qué aptos faltan?','Estimar 8 apartamentos','Urgentes'])button(chips,q,()=>run(q))
 el('small',d,'Consultas por reglas sobre este navegador. Apto 503 se interpreta como nivel 5, apartamento 3. Las entregas son acumuladas.')
 run('Informe de hoy')
}

function parse10(text){
 const units={m:'m',mts:'m',mt:'m',metros:'m',metro:'m',u:'unidades',und:'unidades',uds:'unidades',un:'unidades',unidad:'unidades',unidades:'unidades',rollo:'rollos',rollos:'rollos',caja:'cajas',cajas:'cajas',kg:'kg'}
 const q=fold10(text),loc=location10(q)
 const lines=[]
 for(const raw of text.split('\n')){
 const row=raw.trim().replace(/\s+/g,' ')
 const a=row.match(/^(\d+(?:[.,]\d+)?)\s*([a-z]+)\.?\s+(.+)$/i),b=row.match(/^(.+?)\s+(\d+(?:[.,]\d+)?)\s*([a-z]+)\.?$/i)
 if(!a&&!b)continue
 const unit=units[(a?a[2]:b[3]).toLowerCase()],req=Number((a?a[1]:b[2]).replace(',','.')),name=(a?a[3]:b[1]).trim()
 if(unit&&req>0&&/[a-z]/i.test(name))lines.push({name,unit,req})
 }
 const get=key=>text.match(new RegExp('^\\s*(?:'+key+')\\s*[:\\-]?\\s*([^\\n]+)','im'))?.[1]?.trim()||''
 return {...loc,lines,receiver:get('recibe|receptor'),requester:get('solicitante|solicita'),date:text.match(/\b\d{1,4}[/-]\d{1,2}[/-]\d{1,4}\b/)?.[0],team:teams.find(t=>new RegExp('\\b'+t+'\\b','i').test(text))}
}
async function voucher10(file,fields){
 const d=sheet8('Lectura de vale'),msg=el('p',d,'Leyendo la imagen en este dispositivo…')
 const n=field(d,'Transcripción editable','area')
 n.rows=7;n.placeholder='Recibe: Juan Pérez\nApto 503\nJMSAR\n20 m THHN #12'
 const preview=el('p',d,'','answer10')
 function show(){
 const p=parse10(n.value)
 preview.textContent=[p.invalid?'Ubicación por revisar':[p.level,p.zone].filter(Boolean).join(' · '),p.team,p.receiver&&'Recibe · '+p.receiver,p.requester&&'Solicita · '+p.requester,p.date&&'Fecha de hoja · '+p.date,...p.lines.map(m=>m.name+' · '+m.req+' '+m.unit),!p.lines.length?'Sin cantidades identificadas. Usá una línea por material, por ejemplo 20 m THHN #12.':''].filter(Boolean).join('\n')
 }
 n.oninput=show
 el('small',d,'Revisá nombres, medidas y ubicación. La letra manuscrita puede fallar. Se conserva la jornada seleccionada. La entrega queda en cero hasta que la confirmés.')
 button(d,'Pasar al formulario',()=>{
 const p=parse10(n.value),{level,zone,team,receiver,requester,notes,zones,append}=fields
 if(!n.value.trim())return n.focus()
 if(!p.invalid&&p.level){level.value=p.level;zones()}
 if(!p.invalid&&p.zone&&[...zone.options].some(o=>o.value===p.zone))zone.value=p.zone
 if(p.team)team.value=p.team
 if(p.receiver&&!receiver.value)receiver.value=p.receiver
 if(p.requester&&!requester.value)requester.value=p.requester
 if(append)append(p.lines)
 notes.value=[notes.value,'Transcripción para revisar',n.value.trim()].filter(Boolean).join('\n')
 dirty=true;d.close();level.scrollIntoView({block:'center'})
 },'gold')
 let worker
 try{
 const base=new URL('./ocr/',document.baseURI).href
 worker=await Tesseract.createWorker('eng',1,{workerPath:base+'worker.min.js',workerBlobURL:false,corePath:base+'tesseract-core-lstm.js',langPath:base,gzip:false,cacheMethod:'none',errorHandler:()=>msg.textContent='No se pudo leer. Podés transcribir la hoja aquí.'})
 const {data}=await worker.recognize(file)
 if(!n.value)n.value=data.text.trim()
 msg.textContent='Revisá el texto detectado antes de continuar.';show()
 }catch{msg.textContent='No se pudo leer. Podés transcribir la hoja aquí.'}
 finally{worker?.terminate()}
}
