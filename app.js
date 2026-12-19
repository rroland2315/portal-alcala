
  // Registrar Service Worker externo si está en HTTPS
  if ('serviceWorker' in navigator && window.isSecureContext && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  let deferredInstallPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const btn = document.getElementById('btnInstallApp');
    if(btn)btn.hidden=false;
  });

  document.getElementById('btnInstallApp').addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      document.getElementById('btnInstallApp').style.display = 'none';
    }
    deferredInstallPrompt = null;
  });

  const FOLDERS = [
    { id: 'Estacionamiento_01', label: 'Estacionamiento 1', shortLabel: 'Estac. 1', category: 'estacionamientos' },
    { id: 'Estacionamiento_02', label: 'Estacionamiento 2', shortLabel: 'Estac. 2', category: 'estacionamientos' },
    { id: 'Estacionamiento_03', label: 'Estacionamiento 3', shortLabel: 'Estac. 3', category: 'estacionamientos' },

    ...Array.from({ length: 21 }, (_, i) => ({
      id: `Nivel_${String(i + 1).padStart(2, '0')}`,
      label: `Nivel ${i + 1}`,
      shortLabel: `N${i + 1}`,
      category: 'niveles'
    })),

    { id: 'Azotea_Cubierta', label: 'Azotea / Cubierta', shortLabel: 'Azotea', category: 'otros' },
    { id: 'Exteriores_Acometidas', label: 'Exteriores / Acometidas', shortLabel: 'Exteriores', category: 'otros' },
    { id: 'Area_Condensadoras', label: 'Área de Condensadoras', shortLabel: 'Condensadoras', category: 'otros' },
    { id: 'Otros_Detalles', label: 'Otros / Detalles Generales', shortLabel: 'Otros', category: 'otros' }
  ];

  const PARTIDAS_BY_CATEGORY = {
    estacionamientos: [
      'Canalización de iluminación',
      'Iluminación de emergencia',
      'Tomacorrientes',
      'Fuerza / Alimentadores',
      'Bandejas / Ductos Eléctricos',
      'Tableros / Subestación / Cuarto Eléctrico',
      'Sistema de Tierras / Pararrayos',
      'Inspección del estacionamiento'
    ],
    niveles: [
      'Canalización en losa',
      'Canalización de aire acondicionado en losa',
      'Canalización en divisiones',
      'Canalización de pasillos',
      'Cuarto Eléctrico / Ducto / Tableros',
      'Acometida / Tableros Aptos',
      'Cableado CCA · 12 y 10 AWG',
      'Telefonía',
      'Inspección del nivel'
    ],
    otros: [
      'Detalle Exterior / Fachada',
      'Obra Civil / Zanjas / Registros',
      'Equipos / Transformador / Generador',
      'Pararrayos / Bajante / Puesta a Tierra',
      'Materiales / Almacenamiento en Obra',
      'Inspección / Novedad General'
    ]
  };

  const DB_NAME = 'PortalAlcalaObraDB_v2';
  const DB_VERSION = 1;
  const STORE_NAME = 'photos';

  let db = null;
  let allPhotos = [];
  let currentCategory = 'niveles';
  let currentFolderId = 'Nivel_01';
  let currentSubzona = 'Pasillo / Áreas Comunes';
  let currentTeam = 'LUX';
  let currentStatus = 'Avance';
  
  let activeModalPhotoId = null;
  let burstStream = null;
  let burstCount = 0;

  function initDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (e) => {
        const database = e.target.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('folderId', 'folderId', { unique: false });
        }
      };
      request.onsuccess = (e) => {
        db = e.target.result;
        resolve(db);
      };
      request.onerror = (e) => reject(e.target.error);
    });
  }

  function getAllPhotosFromDB() {
    if (!db) return Promise.resolve([]);
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  function savePhotoToDB(photoObj) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(photoObj);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      req.onerror = () => reject(req.error);
    });
  }

  function deletePhotoFromDB(id) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      req.onerror = () => reject(req.error);
    });
  }

  function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.style.display = 'block';
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => { t.style.display = 'none'; }, 2200);
  }

  function formatDateTime(ts) {
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatFileTimestamp(ts) {
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  }

  function fitSingleLineText(ctx, text, maxWidth, startSize, minSize, isBold) {
    let size = startSize;
    while (size > minSize) {
      ctx.font = `${isBold ? 'bold ' : ''}${size}px sans-serif`;
      if (ctx.measureText(text).width <= maxWidth) {
        return size;
      }
      size -= 1;
    }
    ctx.font = `${isBold ? 'bold ' : ''}${minSize}px sans-serif`;
    return minSize;
  }

  function truncateToWidth(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    const ellipsis = '…';
    let s = text;
    while (s.length > 1 && ctx.measureText(s + ellipsis).width > maxWidth) {
      s = s.slice(0, -1);
    }
    return s + ellipsis;
  }

  function processImageSource(imgElement, meta) {
    return new Promise((resolve, reject) => {
      const MAX_DIM = meta.paper?3000:({'0.72':1200,'0.93':2400})[localStorage.imageQ]||1600;
      let w = imgElement.videoWidth || imgElement.width;
      let h = imgElement.videoHeight || imgElement.height;
      if (w > MAX_DIM || h > MAX_DIM) {
        if (w > h) {
          h = Math.round((h * MAX_DIM) / w);
          w = MAX_DIM;
        } else {
          w = Math.round((w * MAX_DIM) / h);
          h = MAX_DIM;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(imgElement, 0, 0, w, h);

      if (meta.stamp) {
        stampCanvas(canvas, meta);
      }

      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Error al generar JPG'));
      }, 'image/jpeg', meta.paper?0.94:meta.analysis?.low9&&localStorage.imageQ!=="0.93"?Math.min(.78,Number(localStorage.imageQ)||.85):Number(localStorage.imageQ)||0.85);
    });
  }

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = ev.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function saveCapturedImageElement(imgEl, offsetMs = 0, source=null) {
    if(imgEl.videoWidth){const snap=surface(imgEl.videoWidth,imgEl.videoHeight);snap.getContext('2d').drawImage(imgEl,0,0);imgEl=snap}
    const analysis=burstStream&&!inspectMode?analyze9(imgEl):check9(imgEl);if(!analysis)return null
    const folderObj = FOLDERS.find(f => f.id === currentFolderId);
    const partida = document.getElementById('partidaSelect').value;
    const subzona = (folderObj.category === 'niveles' || folderObj.category === 'estacionamientos') ? currentSubzona : '';
    const nota = document.getElementById('notaInput').value.trim();
    const stamp = document.getElementById('stampToggle').checked;
    const ts = Date.now() + offsetMs;
    const dateStr = formatDateTime(ts);


    const id='photo_'+uid(), inspector=discipline===disciplines[2]?$('engineer8').value:localStorage.supervisor||'Ing. Rolando Alvarado'
    const originalPromise=raw8(source,imgEl)
    const blob = await processImageSource(imgEl, {id,inspector,analysis,
      folderLabel: folderObj.label,
      subzona,
      partida,
      team: currentTeam,
      status: currentStatus, ...tracking(),
      nota,
      dateStr,
      stamp
    });

    const cleanPartida = partida.replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ]+/g, '_').replace(/^_|_$/g, '');
    const cleanSub = subzona ? '_' + subzona.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') : '';
    const filename = `${folderObj.id}${cleanSub}_${currentTeam}_${cleanPartida}_${formatFileTimestamp(ts)}.jpg`;

    const photoRecord = {
      ...analysis,id,inspector,original:await originalPromise,
      category: folderObj.category,
      folderId: folderObj.id,
      folderLabel: folderObj.label,
      subzona,
      partida,
      team: currentTeam,
      status: currentStatus, ...tracking(),
      nota,
      timestamp: ts,
      dateStr,
      filename,
      blob
    };

    if(pinDraft)Object.assign(photoRecord,pinDraft)
    await persist(photoRecord,'Registro inicial');
    session9.add(analysis.hash9)
    if(burstStream&&inspectMode){$('latest9').src=url(blob);$('latest9').hidden=false}
    return folderObj;
  }

  function openModal(photo, url) {
    activeModalPhotoId = photo.id;$('btnAnnotatePhoto').hidden=!!photo.base9;tools8(photo,false);
    document.getElementById('modalImg').src = url;
    const sub = photo.subzona ? ` (${photo.subzona})` : '';
    document.getElementById('modalTitle').textContent = `${photo.folderLabel}${sub} — ${photo.partida}`;
    document.getElementById('modalSubtitle').textContent = `[${photo.team || 'LUX'} • ${photo.status || 'Avance'}] ${detail(photo)} · ${photo.dateStr}${photo.nota ? ' | ' + photo.nota : ''}`;
    const dl = document.getElementById('btnDownloadSingle');
    dl.href = url;
    dl.download = photo.filename;
    document.getElementById('previewModal').classList.add('open');
  }

  // =========================================================
  // EDITOR DE DIBUJO / SEÑALIZACIÓN CON EL DEDO
  // =========================================================
  let editingPhotoRecord = null;
  let drawBaseImg = null;
  let drawColor = '#ef4444';
  let isDrawing = false;

  function openDrawEditor(photoRecord, imgUrl) {
    editingPhotoRecord = photoRecord;
    document.getElementById('previewModal').classList.remove('open');
    const modal = document.getElementById('drawModal');
    const canvas = document.getElementById('drawCanvas');
    const ctx = canvas.getContext('2d');

    const img = new Image();
    img.onload = () => {
      drawBaseImg = img;window.reset8();
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);
      modal.classList.add('open');
    };
    img.src = imgUrl;
  }

  (function setupDrawCanvas() {
    const canvas = document.getElementById('drawCanvas');
    const ctx = canvas.getContext('2d');

const reset8=editor8(canvas,ctx);window.reset8=reset8

    document.querySelectorAll('#drawModal [data-color]').forEach(btn => {
      btn.addEventListener('click', () => {
        drawColor = btn.dataset.color;
        showToast('Color seleccionado');
      });
    });

    document.getElementById('btnClearDraw').addEventListener('click', () => {
      if (drawBaseImg) {
        window.reset8();ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(drawBaseImg, 0, 0);
      }
    });

    document.getElementById('btnCancelDraw').addEventListener('click', () => {
      document.getElementById('drawModal').classList.remove('open');
    });

    document.getElementById('btnSaveDraw').addEventListener('click', () => {
      if (!editingPhotoRecord) return;
      canvas.toBlob(async (newBlob) => {
        if (newBlob) {
          editingPhotoRecord.original ||= editingPhotoRecord.blob;editingPhotoRecord.blob = newBlob;
          await persist(editingPhotoRecord);
          document.getElementById('drawModal').classList.remove('open');
          await refreshUI();
          showToast(' Marca guardada en la foto');
        }
      }, 'image/jpeg', 0.88);
    });
  })();

  // =========================================================
  // CÁMARA CONTINUA (MODO RÁFAGA EN OBRA)
  // =========================================================
  let inspectMode=false
  async function openBurstCamera(event) {
    if(burstStream||busy||!db)return
    inspectMode=event.currentTarget.id==='inspector91'
    if(!inspectMode&&!valid())return
    $('burstModal').classList.toggle('rapid91',!inspectMode)
    $('inspect9').hidden=!inspectMode
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert('Tu navegador no permite cámara continua aquí; usa el botón " Foto".');
      return;
    }
    try {
      burstStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1200 } },
        audio: false
      });
      const video = document.getElementById('burstVideo');
      video.srcObject = burstStream;ghost8();if(inspectMode)inspector9()
      $('burstModal').querySelector('.modal-content').scrollTop=0
      burstCount = 0;

      const folderObj = FOLDERS.find(f => f.id === currentFolderId);
      const sub = currentSubzona ? ` — ${currentSubzona}` : '';
      document.getElementById('burstTargetLabel').textContent = `${folderObj.label}${sub}`;
      document.getElementById('burstPartidaLabel').textContent = `[${currentTeam}] ${document.getElementById('partidaSelect').value}`;
      document.getElementById('burstSessionCount').textContent = '0 tomadas';
      document.getElementById('burstModal').classList.add('open');
    } catch (err) {
      alert('No se pudo abrir la cámara continua (revisa permisos de cámara). Usa el botón " Foto".');
    }
  }

  function closeBurstCamera() {$('overlay8').replaceChildren();
    if (burstStream) {
      burstStream.getTracks().forEach(t => t.stop());
      burstStream = null;$('burstVideo').srcObject=null;
    }
    document.getElementById('burstModal').classList.remove('open');
    refreshUI().then(()=>{if(burstCount)revealShots()});
  }

  $('inspector91').addEventListener('click',openBurstCamera)
  document.getElementById('btnOpenBurst').addEventListener('click', openBurstCamera);
  document.getElementById('btnCloseBurst').addEventListener('click', closeBurstCamera);

  document.getElementById('btnTakeBurstShot').addEventListener('click', async () => {
    const video = document.getElementById('burstVideo');
    if (!burstStream || !video || video.readyState < 2) return;
    if(busy)return
    if(inspectMode&&!valid()){$('inspect9').querySelector('input').focus();return}
    $('btnCloseBurst').disabled=true
    $('inspect9').inert=true;try{if(!await lock(()=>saveCapturedImageElement(video,burstCount)))return}finally{$('inspect9').inert=false;$('btnCloseBurst').disabled=false}
    burstCount++;
    document.getElementById('burstSessionCount').textContent = `${burstCount} tomada${burstCount === 1 ? '' : 's'}`;
    showToast(` Foto #${burstCount} guardada`);
  });

  document.getElementById('btnCloseModal').addEventListener('click', () => {
    document.getElementById('previewModal').classList.remove('open');
  });
  const AUTO_ZIP_ENABLED_KEY = 'portalAlcala_autoZip5pm_enabled';
  const AUTO_ZIP_LAST_KEY = 'portalAlcala_autoZip5pm_lastDate';

  function getTodayKey() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function updateAutoZipStatusText() {
    const enabled = localStorage.getItem(AUTO_ZIP_ENABLED_KEY) === 'true';
    const lastDate = localStorage.getItem(AUTO_ZIP_LAST_KEY);
    const statusEl = document.getElementById('autoZipStatus');
    if (!statusEl) return;
    if (!enabled) {
      statusEl.textContent = 'Desactivada (requiere app abierta o en segundo plano)';
      return;
    }
    const today = getTodayKey();
    if (lastDate === today) {
      statusEl.textContent = 'Activa • Descarga solicitada hoy';
    } else {
      statusEl.textContent = 'Activa • Desde las 5 PM con la app abierta';
    }
  }

  async function checkAutoZip5PM() {
    const enabled = localStorage.getItem(AUTO_ZIP_ENABLED_KEY) === 'true';
    if (!enabled) return;

    const now = new Date();
    const isAfter5PM = now.getHours() > 17 || (now.getHours() === 17 && now.getMinutes() >= 0);
    if (!isAfter5PM) return;

    const today = getTodayKey();
    const lastDate = localStorage.getItem(AUTO_ZIP_LAST_KEY);
    if (lastDate === today) return;

    if (allPhotos.length === 0) return;

    const ok = await exportZip({ isAuto: true });
    if (ok) {
      localStorage.setItem(AUTO_ZIP_LAST_KEY, today);
      updateAutoZipStatusText();
    }
  }

  const autoZipToggle = document.getElementById('autoZipToggle');
  autoZipToggle.checked = localStorage.getItem(AUTO_ZIP_ENABLED_KEY) === 'true';
  updateAutoZipStatusText();

  autoZipToggle.addEventListener('change', async (e) => {
    const checked = e.target.checked;
    localStorage.setItem(AUTO_ZIP_ENABLED_KEY, checked ? 'true' : 'false');
    updateAutoZipStatusText();
    showToast(checked ? ' Auto-ZIP a las 5:00 PM activado' : 'Auto-ZIP desactivado');
    if (checked) {
      await checkAutoZip5PM();
    }
  });

  document.getElementById('btnTestAutoZip').addEventListener('click', async () => {
    await exportZip({ isAuto: true });
  });

  setInterval(checkAutoZip5PM, 30000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkAutoZip5PM();
  });
const $=id=>document.getElementById(id), nav=document.querySelector('nav')
const teams=['LUX','ENG','SEMAT','JMSAR'], pass='Pasillo / Áreas Comunes', ce='Cuarto Eléctrico', park='Área Estacionamiento'
const apt=Array.from({length:8},(_,i)=>'Apto '+(i+1)), spaces=[pass,ce,...apt]
const pages=['home','tower','capture','pending','more','gallery','work'], names=['Inicio','Proyecto','Captura','Seguimiento','Más']
const paths=['M2 7h5l2-3h6l2 3h5v13H2z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0','M5 21V3h14v18M2 21h20M9 7h1m4 0h1M9 11h1m4 0h1M10 21v-5h4v5','M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5M15 8h1','M12 3L2 21h20zM12 10v4m0 3v.2','M4 12h1m6 0h1m6 0h1','M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12','M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2']
const icon=i=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[i]}"/></svg>`
const day=t=>formatFileTimestamp(t).slice(0,8).replace(/^(....)(..)(..)$/, '$1-$2-$3')
const folder=()=>FOLDERS.find(f=>f.id===currentFolderId)
const task=()=>$('partidaSelect').value
const status=p=>p.fixed&&!p.review?'Solventada':p.status==='Observación'?'Pendiente':'Avance'
const label=p=>[p.folderLabel,p.subzona,p.team].filter(Boolean).join(' · ')
const el=(tag,parent,txt='',cls='')=>{const n=document.createElement(tag);n.textContent=txt;n.className=cls;parent.append(n);return n}
function button(parent,name,fn,cls=''){const b=el('button',parent,name,cls);b.type='button';b.onclick=fn;return b}
let page='home', walking=false, busy=false, trash=[], issueMode='Pendiente', selectedIssue
const urls=[]
function url(blob){let u=URL.createObjectURL(blob);urls.push(u);return u}
function clean(){releaseStrip();$('report').replaceChildren();urls.splice(0).forEach(u=>URL.revokeObjectURL(u))}
function theme(light){
 document.documentElement.classList.toggle('light',light)
 $('theme').innerHTML=icon(light?5:6)
 localStorage.setItem('light',String(light))
}
theme(localStorage.light==='true')
$('theme').onclick=()=>theme(localStorage.light!=='true')
$('stampToggle').checked=localStorage.stamp!=='false'
$('stampToggle').onchange=()=>localStorage.stamp=$('stampToggle').checked
$('shoot').innerHTML=icon(0)+' Foto'
function tabs(id,values,active,change,labels=values){
 const root=$(id);root.replaceChildren()
 values.forEach((v,i)=>button(root,labels[i],()=>{change(v);render()},v===active?'on':'').setAttribute('aria-pressed',v===active))
}
function choose(title,values,fn,active){
 $('caption').textContent=title;$('choices').replaceChildren()
 values.forEach((v,i)=>button($('choices'),v,()=>{$('sheet').close();fn(v,i)},active===v?'on':''))
 $('sheet').showModal()
}
$('close').onclick=()=>$('sheet').close()
function go(p){if(!canLeave())return;page=p;render();window.scrollTo(0,0)}
paths.push('M3 10l9-7 9 7v11h-6v-7H9v7H3z')
pages.slice(0,5).forEach((p,i)=>button(nav,'',()=>go(p)).innerHTML=icon([7,1,0,3,4][i])+names[i])
function render(){
 const total=allPhotos.filter(openUrgent).length
 nav.children[3].dataset.count=total?String(total):''
 nav.children[3].setAttribute('aria-label',total?'Seguimiento · '+total+' urgentes':'Seguimiento')
 clean()
 pages.forEach((p,i)=>{$(p).hidden=page!==p;if(i<5)nav.children[i].classList.toggle('on',page===p||page==='gallery'&&i===1||page==='work'&&i===workTab())})
 ;({home,work,capture,tower,gallery,pending,more})[page]()
}
async function refreshUI(){
 const rows=await getAllPhotosFromDB()
 rows.sort((a,b)=>b.timestamp-a.timestamp)
 books=rows.filter(p=>p.book);trash=rows.filter(p=>p.deleted);allPhotos=rows.filter(p=>!p.deleted&&!p.book).map(p=>/^señales débiles$/i.test(p.partida)?{...p,partida:'Telefonía'}:p)
 render()
}
async function persist(p,action){await savePhotoToDB(traced(p,action))}
async function lock(fn){
 if(busy)return
 busy=true;document.querySelector('main').inert=nav.inert=true
 try{return await fn()}finally{busy=false;document.querySelector('main').inert=nav.inert=false}
}
window.addEventListener('unhandledrejection',e=>{console.error(e.reason);alert('Operación incompleta. '+(e.reason?.message||'Verificá el archivo y el espacio del dispositivo.'))})
const disciplines=['Eléctrico','Cableado','Seguridad industrial']
let discipline=disciplines[0],urgent=false,queue='Todos'
const controlOf=p=>p.control||(/alambrado|cableado/i.test(p.partida)?disciplines[1]:disciplines[0])
const openUrgent=p=>p.urgent&&status(p)==='Pendiente'
const overdue=p=>status(p)==='Pendiente'&&p.due&&p.due<getTodayKey()
const priorityOf=p=>p.urgent?'Urgente':'Normal'
const detail=p=>[p.inspector,elapsed8(p),p.status==='Observación'?ref(p):null,p.status==='Observación'?phase(p):null,controlOf(p),p.urgent?(p.fixed&&!p.review?'Prioridad original urgente':'¡Urgente!'):null,p.owner&&'Responsable: '+p.owner,p.due&&(overdue(p)?'Vencido: ':'Plazo: ')+p.due].filter(Boolean).join(' · ')
function tracking(){return {control:task()==='Cableado'?'Cableado':discipline,urgent:currentStatus==='Observación'&&urgent,owner:currentStatus==='Observación'?$('owner').value.trim():'',due:currentStatus==='Observación'?$('due').value:''}}
const partidaActual=v=>({'Canalizado en Losa':'Canalización en losa','Canalizado A/C en Losa':'Canalización de aire acondicionado en losa','Canalizado en Divisiones':'Canalización en divisiones','Alambrado CCA #12 / #10':'Cableado CCA · 12 y 10 AWG','Alambrado':'Cableado','Inspección / Observación Nivel':'Inspección del nivel','Canalizado Pasillos (Luces / Emerg. / Tomas)':'Canalización de pasillos','Señales débiles':'Telefonía'}[v]||v)
function options(){
 if(discipline===disciplines[2])return ['Equipo de protección personal','Trabajo en altura','Riesgo eléctrico','Orden y limpieza','Señalización y accesos','Andamios y escaleras','Herramientas y equipos','Excavaciones y aberturas','Incidente o casi accidente','Inspección general']
 if(discipline===disciplines[1]){
 const list=['Cableado de iluminación','Cableado de tomacorrientes','Cableado de emergencia','Cableado de A/C','Cableado CCA · 12 y 10 AWG','Cableado de telefonía','Cableado de datos','Conductor de tierra','Identificación y pruebas']
 if(currentSubzona===ce)return ['Cableado','Cableado de tableros','Alimentadores y montantes','Cableado de control','Terminaciones y conexiones',...list]
 if(!apt.includes(currentSubzona))list.unshift('Alimentadores y circuitos derivados')
 return ['Cableado',...list]
 }
 const n=PARTIDAS_BY_CATEGORY.niveles
 if(currentSubzona===ce)return ['Tableros','Cableado','Telefonía','Datos','Alimentadores','Canalizaciones','Puesta a tierra','Montantes','Equipamiento',n[4],'Inspección de cuarto eléctrico']
 if(currentCategory!=='niveles')return [...PARTIDAS_BY_CATEGORY[currentCategory].slice(0,1),'Cableado','Telefonía','Datos',...PARTIDAS_BY_CATEGORY[currentCategory].slice(1)]
 if(currentSubzona===pass)return [n[3],'Cableado','Telefonía','Datos','Iluminación','Iluminación de emergencia','Tomacorrientes','Luminarias',n[0],n[8]]
 return [n[0],'Cableado',n[7],'Datos',n[1],n[2],'Acometidas','Tableros',n[8]]
}
function locate(f,sub){
 if(pinDraft&&pinDraft.level!==f.id)pinDraft=null
 currentCategory=f.category;currentFolderId=f.id
 walking=false;currentSubzona=sub??(currentCategory==='niveles'?pass:currentCategory==='otros'?'':park)
 $('notaInput').value=''
}
// Las fotos de obra se agrupan por ubicación, independientemente del filtro de la galería.
let localShots=[],shotIndex=0,viewerURL='',finger=null
const thumbURLs=[]
function releaseStrip(){
 thumbURLs.splice(0).forEach(u=>URL.revokeObjectURL(u))
 $('quickPhotos').replaceChildren()
 localShots=[]
}
function revealShots(){
 if(page!=='capture'||!localShots.length)return
 const rect=$('quickPhotos').getBoundingClientRect()
 if(rect.top<0||rect.bottom>$('dock').getBoundingClientRect().top)window.scrollBy(0,rect.top-65)
}
function drawStrip(choices){
 releaseStrip()
 const groups=new Map()
 for(const p of allPhotos){
  if(p.folderId!==currentFolderId)continue
  const key=currentCategory==='otros'?'':p.subzona==='Ducto / Cuarto Eléctrico'?ce:p.subzona
  if(!groups.has(key))groups.set(key,[])
  const shots=groups.get(key)
  shots.push({p,blob:p.blob,when:p.timestamp})
  if(p.fixed)shots.push({p,blob:p.fixed,when:p.fixedAt||p.timestamp,correction:true})
 }
 choices.forEach((s,i)=>{
  const n=groups.get(s)?.length
  if(n){
   const b=$('spaces').children[i]
   b.setAttribute('aria-label',s+', '+n+(n===1?' foto':' fotos'))
   el('span',b,n,'picCount')
  }
 })
 localShots=(groups.get(currentSubzona)||[]).sort((a,b)=>b.when-a.when)
 const box=$('quickPhotos'),count=localShots.length
 if(!count){el('small',box,'Sin fotos en esta ubicación','noShots');return}
 const row=el('div',box,'','stripTitle')
 el('strong',row,(currentSubzona===pass?'Pasillo':currentSubzona||folder().label)+' · '+count+(count===1?' foto':' fotos'))
 button(row,count===1?'Ampliar ›':'Ver todas ›',()=>showShot(0))
 const rail=el('div',box,'','rail73')
 for(const [i,shot] of localShots.slice(0,8).entries()){
  const b=button(rail,'',()=>showShot(i))
  const img=el('img',b);img.alt=[shot.correction?'Corrección':'Foto',shot.p.partida,formatDateTime(shot.when)].join(' · ')
  img.loading='lazy';img.decoding='async';img.src=URL.createObjectURL(shot.blob);thumbURLs.push(img.src)
  if(!i)el('span',b,'Última')
  else if(shot.correction)el('span',b,'Corrección')
 }
 if(count>8)button(rail,'+'+(count-8),()=>showShot(8))
}
function endShot(){
 $('quickNav').hidden=true
 $('btnAnnotatePhoto').hidden=$('btnDeleteModal').hidden=false
 if(viewerURL)URL.revokeObjectURL(viewerURL)
 viewerURL='';finger=null
}
function showShot(i){
 if(!localShots[i])return
 endShot();shotIndex=i
 const {p,blob,when,correction}=localShots[i]
 viewerURL=URL.createObjectURL(blob)
 openModal(p,viewerURL);tools8(p,correction)
 $('quickNav').hidden=localShots.length<2
 $('photoIndex').textContent=(i+1)+' de '+localShots.length
 $('photoPrev').disabled=i===0
 $('photoNext').disabled=i===localShots.length-1
 $('btnDeleteModal').hidden=!!correction||!!p.fixed
 $('btnAnnotatePhoto').hidden=!!correction||!!p.base9
 $('modalSubtitle').textContent=[p.team,p.inspector,phase(p),formatDateTime(when),correction?p.resolution:p.nota].filter(Boolean).join(' · ')
 if(correction){
  $('modalTitle').textContent='Corrección · '+$('modalTitle').textContent
  $('btnDownloadSingle').download='Correccion_'+p.filename
 }
 $('previewModal').querySelector('.modal-content').scrollTop=0
}
$('photoPrev').onclick=()=>showShot(shotIndex-1)
$('photoNext').onclick=()=>showShot(shotIndex+1)
$('btnCloseModal').addEventListener('click',endShot)
$('btnAnnotatePhoto').addEventListener('click',endShot)
$('modalImg').addEventListener('touchstart',e=>{finger=e.touches.length===1?e.touches[0]:null},{passive:true})
$('modalImg').addEventListener('touchend',e=>{
 if(!viewerURL||!finger||e.touches.length)return
 const dx=e.changedTouches[0].clientX-finger.clientX,dy=e.changedTouches[0].clientY-finger.clientY
 finger=null
 if(Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.5)showShot(shotIndex+(dx<0?1:-1))
},{passive:true})
document.addEventListener('keydown',e=>{
 if(!viewerURL||document.querySelector('dialog[open]'))return
 if(e.key==='Escape')$('btnCloseModal').click()
 if(e.key==='ArrowLeft')showShot(shotIndex-1)
 if(e.key==='ArrowRight')showShot(shotIndex+1)
})

function capture(){ $('safety8').hidden=discipline!==disciplines[2];
 pinLabel()
 tabs('discipline',disciplines,discipline,v=>{if(v!==discipline){discipline=v;$('notaInput').value=''}},['Eléctrico','Cableado','Seguridad industrial'])
 $('taskTitle').textContent=discipline===disciplines[2]?'Aspecto de seguridad':discipline===disciplines[1]?'Actividad de cableado':'Partida eléctrica'
 const isIssue=currentStatus==='Observación'
 $('assignment').hidden=!isIssue
 $('warning').hidden=!urgent
 $('target').classList.toggle('high',urgent)
 
 const tower=currentCategory==='niveles'
 tabs('zones',['estacionamientos','niveles','otros'],currentCategory,c=>{if(c!==currentCategory)locate(FOLDERS.find(f=>f.category===c))},['Parqueos','Niveles','Otros'])
 $('folder').textContent=folder().label
 $('walk').hidden=!tower;$('walk').classList.toggle('on',walking)
 $('walk').textContent=walking?'Salir de ruta':'Recorrido'
 const choices=tower?walking?apt:spaces:currentCategory==='otros'?[]:[park,ce]
 const items=options()
 if(!items.includes(task()))$('partidaSelect').value=items[0]
 $('task').textContent=task()
 const covered=apt.filter(a=>allPhotos.some(p=>p.folderId===currentFolderId&&p.subzona===a&&partidaActual(p.partida)===task()&&p.team===currentTeam))
 tabs('spaces',choices,currentSubzona,v=>{if(v!==currentSubzona){currentSubzona=v;$('notaInput').value=''}},choices.map(v=>(v===pass?'Pasillo / común':v)+(walking&&covered.includes(v)?' ✓':'')))
 $('spaces').classList.toggle('route',walking);drawStrip(choices);actions8(tower)
 $('progress').textContent=walking?covered.length+'/8 con evidencia · '+(covered.length===8?'Recorrido completo':'Faltan '+apt.filter(a=>!covered.includes(a)).map(a=>a.slice(5)).join(', ')):''
 tabs('teams',teams,currentTeam,t=>{if(currentTeam!==t){$('owner').value='';currentTeam=t}})
 tabs('states',['Avance','Observación','Urgente'],urgent?'Urgente':currentStatus,s=>{
 urgent=s==='Urgente';currentStatus=s==='Avance'?'Avance':'Observación'
 if(currentStatus==='Observación')requestAnimationFrame(()=>{const delta=$('assignment').getBoundingClientRect().bottom-$('dock').getBoundingClientRect().top+12;if(delta>0)window.scrollBy(0,delta)})
 },[discipline===disciplines[2]?'Registro':'Avance','Pendiente','! Urgente'])
 $('noteLabel').textContent=currentStatus==='Avance'?'Nota en sitio (opcional)':'Descripción del pendiente *'
 $('notaInput').placeholder=currentStatus==='Avance'?'Añadir detalle':'¿Qué debe corregir '+currentTeam+'?'
 $('target').textContent=[folder().label,currentSubzona,currentTeam,discipline===disciplines[2]?'Seguridad':task()==='Cableado'||task()==='Telefonía'?task():discipline,urgent?'¡Urgente!':isIssue?'Pendiente':null].filter(Boolean).join(' · ')
 $('prev').hidden=$('next').hidden=!walking;$('btnOpenBurst').hidden=false;$('upload').hidden=walking
 $('prev').disabled=currentSubzona===apt[0];$('next').disabled=currentSubzona===apt[7]
}
$('walk').onclick=()=>{walking=!walking;if(!apt.includes(currentSubzona)){currentSubzona=apt[0];$('notaInput').value=''}capture()}
for(const [id,d] of [['prev',-1],['next',1]])$(id).onclick=()=>{currentSubzona=apt[apt.indexOf(currentSubzona)+d];$('notaInput').value='';capture()}
$('folder').onclick=()=>{
 const list=FOLDERS.filter(f=>f.category===currentCategory)
 choose('Seleccionar ubicación',list.map(f=>f.label),(_,i)=>{const route=walking;locate(list[i],currentSubzona);walking=route;capture()},folder().label)
}
$('task').onclick=()=>{
 const box=$('choices')
 box.replaceChildren()
 $('caption').textContent=$('taskTitle').textContent
  el('small',box,[folder().label,currentSubzona].filter(Boolean).join(' · '),'context71')
 const words=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 const field=el('input',box)
 field.type='search';field.placeholder='Buscar actividad';field.setAttribute('aria-label','Buscar actividad')
 const list=el('div',box,'','list71')
 function draw(){
 list.replaceChildren()
 for(const v of options().filter(v=>words(v).includes(words(field.value.trim())))){
 const b=button(list,v,()=>{
 $('sheet').close()
 $('partidaSelect').value=v
 capture()
 },v===task()?'on':'')
 b.setAttribute('aria-pressed',v===task())
 if(v==='Cableado'&&discipline===disciplines[0])el('small',b,'Registro general')
 }
 if(!list.children.length)el('p',list,'Sin coincidencias. Probá otra palabra.')
 }
 field.oninput=draw;draw();$('sheet').showModal();$('sheet').scrollTop=0
}
function valid(){
 if(!db){alert('Almacenamiento local no disponible.');return false}
 if(currentStatus==='Observación'&&!$('notaInput').value.trim()){$('notaInput').focus();showToast('Describí la observación');return false}return true
}
$('btnOpenBurst').addEventListener('click',e=>{if(!db)e.stopImmediatePropagation()},true)
for(const [id,input] of [['shoot','camera'],['upload','files']]){
 $(id).onclick=()=>{if(valid())$(input).click()}
 $(input).onchange=()=>lock(async()=>{
 const files=[...$(input).files];$(input).value='';let count=0
 try{for(const file of files){if(await saveCapturedImageElement(await loadImageFromFile(file),count,file))count++}}
 finally{await refreshUI();if(count)revealShots();showToast(count+' de '+files.length+' guardadas · '+(currentSubzona||folder().label))}
 })
}
function tone(rows){return !rows.length?'empty':rows.some(openUrgent)?'critical':rows.some(p=>status(p)==='Pendiente')?'warn':rows.some(p=>p.fixed)?'done':'good'}
function tower(){
 $('levels').replaceChildren()
 for(const f of FOLDERS.filter(f=>f.category==='niveles')){
 const rows=allPhotos.filter(p=>p.folderId===f.id)
 const groups=spaces.map(s=>rows.filter(p=>p.subzona===s||s===ce&&p.subzona==='Ducto / Cuarto Eléctrico'))
 const count=groups.filter(a=>a.length).length
 const details=el('details',$('levels'));details.open=f.id===currentFolderId
 const sum=el('summary',details,f.label)
 if(rows.some(openUrgent))el('span',sum,' ! '+rows.filter(openUrgent).length,'badge critical')
 el('small',sum,count+'/10 · '+rows.filter(p=>status(p)==='Pendiente').length+' pend.')
 el('i',el('div',details,'','track')).style.width=count*10+'%'
 const grid=el('div',details,'','grid')
 spaces.forEach((s,i)=>button(grid,(groups[i].some(openUrgent)?'! ':'')+(i===0?'Pasillo':s)+' · '+groups[i].length,()=>{locate(f,s);go('capture')},tone(groups[i])))
 }
}
function select(id,list){
 const n=$(id),value=n.value
 n.replaceChildren(new Option('Todos',''),...list.map(v=>new Option(v)))
 if(list.includes(value))n.value=value
}
select('kind',[...disciplines,'Calidad']);select('priority',['Normal','Urgente']);select('which',[...disciplines,'Calidad']);select('contract',teams);select('team',teams);select('state',['Avance','Pendiente','Solventada'])
select('place',FOLDERS.map(f=>f.label))
function filtered(){
 const q=$('search').value.trim().toLowerCase()
 return allPhotos.filter(p=>[['kind',controlOf(p)],['priority',priorityOf(p)],['place',p.folderLabel],['team',p.team],['activity',p.partida],['state',status(p)]].every(([id,v])=>!$(id).value||$(id).value===v)
 &&(!$('from').value||day(p.timestamp)>=$('from').value)&&(!$('to').value||day(p.timestamp)<=$('to').value)
 &&[label(p),detail(p),p.partida,p.nota,p.resolution].join(' ').toLowerCase().includes(q))
}
function preview(p){openModal(p,url(p.blob))}
function gallery(){
 select('activity',[...new Set(allPhotos.map(p=>p.partida))])
 results()
}
function results(){
 selectionUI()
 clean();const list=filtered()
 $('count').textContent=list.length+' evidencias';$('photos').replaceChildren()
 $('export').disabled=!list.length
 if(!list.length)el('p',$('photos'),'Sin fotos para mostrar.')
 for(const p of list){
 const b=button($('photos'),'',()=>picking?togglePick(p,b):preview(p),picked.has(p.id)?'chosen':'')
 const img=el('img',b);img.loading='lazy';img.src=url(p.blob);img.alt=p.partida
 el('span',b,label(p));el('small',b,p.partida);el('small',b,p.dateStr);el('small',b,detail(p));if(p.nota)el('small',b,p.nota);el('span',b,openUrgent(p)?'! Urgente':status(p),'badge '+tone([p]))
 }
}
for(const n of document.querySelectorAll('#gallery input,#gallery select'))n.oninput=results
$('reset').onclick=()=>{document.querySelectorAll('#gallery input,#gallery select').forEach(n=>n.value='');results()}
$('btnAnnotatePhoto').onclick=()=>{const p=allPhotos.find(p=>p.id===activeModalPhotoId);openDrawEditor({...p},url(p.blob))}
$('btnDeleteModal').onclick=async()=>{
 const p=allPhotos.find(p=>p.id===activeModalPhotoId)
 if(confirm('¿Mover la evidencia y su seguimiento a la papelera?')){
 await persist({...p,deleted:Date.now()});$('btnCloseModal').click();await refreshUI();showToast('En papelera · Recuperá desde Más')
 }}
function comparison(parent,p,print=false){
 const grid=el('div',parent,'','filters')
 for(const [blob,caption] of [[p.blob,'Registro · '+p.dateStr],[p.fixed,'Corrección · '+(p.fixedAt?formatDateTime(p.fixedAt):'')]]){
 if(!blob)continue
 const wrap=el('div',grid),img=el('img',wrap);img.src=url(blob);img.alt=caption
 if(!print)img.onclick=()=>{if(blob===p.blob)preview(p);else{const d=$('choices');d.replaceChildren();$('caption').textContent='Corrección';el('img',d).src=img.src;$('sheet').showModal()}}
 el('small',wrap,caption)
 }}
$('which').onchange=$('contract').onchange=()=>render()
function assign(p){
 const root=$('choices');root.replaceChildren();$('caption').textContent='Seguimiento'
 const owner=el('input',el('label',root,'Responsable'));owner.value=p.owner||'';owner.maxLength=80
 const date=el('input',el('label',root,'Fecha límite'));date.type='date';date.value=p.due||''
 const priority=el('input',el('label',root,'Urgente '));priority.type='checkbox';priority.checked=!!p.urgent
 el('p',root,'La prioridad actual se refleja en los reportes. El sello de la foto conserva el registro inicial.')
 button(root,'Guardar cambios',async()=>{
 await persist({...p,owner:owner.value.trim(),due:date.value,urgent:priority.checked},'Asignación y plazo actualizados')
 $('sheet').close();await refreshUI();showToast('Seguimiento actualizado')
 })
 $('sheet').showModal()
}
function pending(){
 $('queue').hidden=issueMode!=='Pendiente'
 tabs('queue',['Todos','Urgentes','Vencidos','Por validar'],queue,v=>queue=v)
 tabs('mode',['Pendiente','Solventada'],issueMode,v=>issueMode=v,['Pendientes','Solventadas'])
 $('issues').replaceChildren()
 const rows=allPhotos.filter(p=>status(p)===issueMode&&(!$('which').value||controlOf(p)===$('which').value)&&(!$('contract').value||p.team===$('contract').value)
 &&(issueMode!=='Pendiente'||queue==='Todos'||(queue==='Urgentes'?openUrgent(p):queue==='Por validar'?p.review:overdue(p))))
 if(issueMode==='Pendiente')rows.sort((a,b)=>Number(!!b.urgent)-Number(!!a.urgent)||(a.due||'9999').localeCompare(b.due||'9999'))
 $('issueCount').textContent=rows.length+' registros'
 $('issueExport').disabled=!rows.length
 $('issueExport').onclick=()=>exportsFor(rows)
 if(!rows.length)el('p',$('issues'),'Sin registros para estos filtros.')
 for(const p of rows){
 const a=el('article',$('issues'));el('h2',a,label(p));el('span',a,openUrgent(p)?'! Urgente':status(p),'badge '+tone([p]));el('p',a,detail(p));el('strong',a,p.partida)
 el('p',a,p.nota||'Sin descripción')
 const age=Math.max(0,Math.floor(((p.validated||p.fixedAt&&!p.review&&p.fixedAt||Date.now())-p.timestamp)/86400000))
 el('small',a,age+' días transcurridos · '+(p.validator?'Validó '+p.validator:phase(p)));comparison(a,p)
 workflow(a,p)
 if(p.fixed){el('p',a,p.resolution);continue}
 const actions=el('div',a,'','row')
 button(actions,'Editar seguimiento',()=>assign(p))
 button(actions,'Copiar aviso',async()=>{
 const text=['Portal Alcalá · '+(p.urgent?'URGENTE':'Pendiente'),label(p),detail(p),p.partida,p.dateStr,p.nota].join('\n')
 try{await navigator.clipboard.writeText(text);showToast('Aviso copiado para compartir')}catch{prompt('Copiá el aviso',text)}
 })
 const note=el('textarea',a);note.placeholder='Detalle de la corrección';note.maxLength=450
 button(a,'Presentar corrección con foto',()=>{selectedIssue={p,note:note.value.trim()};$('fix').click()},'gold')
 }}
$('fix').onchange=()=>lock(async()=>{
 const file=$('fix').files[0];if(!file)return;$('fix').value=''
 const {p,note}=selectedIssue,now=Date.now()
const rawFix=await raw8(file,await loadImageFromFile(file)); const fixed=await processImageSource(await loadImageFromFile(file),{...p,stamp:$('stampToggle').checked,dateStr:formatDateTime(now),nota:'Por validar · '+note,status:'Revisión',urgent:false})
 await persist({...p,rawFix,fixed,fixedAt:now,resolution:note,review:true,stage:'Por validar'},'Corrección presentada · '+note);await refreshUI();showToast('Pendiente de validación')
})
const mb=n=>(n/1048576).toFixed(1)+' MB'
async function more(){
 $('metrics').replaceChildren()
 const size=[...allPhotos,...trash,...books.filter(p=>p.blob)].reduce((s,p)=>s+p.blob.size+(p.base9?.size||0)+(p.original?.size||0)+(p.rawFix?.size||0)+(p.fixed?.size||0),0)
 for(const [k,v] of [['Urgentes',allPhotos.filter(openUrgent).length],['Vencidos',allPhotos.filter(overdue).length],['Fotos de hoy',allPhotos.filter(p=>day(p.timestamp)===getTodayKey()).length],['Evidencias',allPhotos.length],['Pendientes',allPhotos.filter(p=>status(p)==='Pendiente').length],['Fotos y papelera',mb(size)]]){
 const m=el('div',$('metrics'),'','metric');el('small',m,k);el('strong',m,v)}
 $('last').textContent=localStorage.lastCopy?'Última copia solicitada · '+localStorage.lastCopy+' · Verificá el archivo descargado.':'Sin copia .alcala registrada.'
 $('binTitle').textContent='Papelera · '+trash.length
 $('bin').replaceChildren()
 for(const p of trash){
 const a=el('article',$('bin'));el('img',a).src=url(p.blob);el('p',a,label(p)+' · '+p.dateStr)
 button(a,'Recuperar',async()=>{await persist({...p,deleted:0});await refreshUI()})
 button(a,'Eliminar definitivamente',async()=>{if(prompt('Esta acción es irreversible. Escribí ELIMINAR para borrar la foto y su seguimiento.')==='ELIMINAR'){await deletePhotoFromDB(p.id);await refreshUI()}},'btn-danger')
 }
 await storage()
}
async function storage(){
 const s=await navigator.storage?.estimate?.().catch(()=>null)
 if(!s?.quota){$('space').textContent='El navegador no informa su cuota.';return}
 const left=s.quota-s.usage, low=left<100*1048576||left<s.quota*.1
 $('space').textContent=(low?'Poco espacio. Creá una copia. ':'')+mb(left)+' disponibles en la cuota del navegador.'
 if(low&&!sessionStorage.warned){sessionStorage.warned='1';alert($('space').textContent)}
}
function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
const stamp=()=>formatFileTimestamp(Date.now())
function records(list){
 const seen=new Set()
 return list.map(p=>{
 const path=({niveles:'02_Niveles_Torre',estacionamientos:'01_Estacionamientos',sotanos:'01_Estacionamientos',cuartos_electricos:'01_Estacionamientos',otros:'03_Otros_y_Exteriores'}[p.category]||'Otros')+'/'+p.folderId+'/'
 let name=path+p.filename,i=1
 while(seen.has(name))name=path+(++i)+'_'+p.filename
 seen.add(name)
 return {...p,name,after:p.fixed?'correcciones/'+name:''}
 })}
function csv(rows){
 const cell=v=>'"'+String(v??'').replace(/^[=+@-]/,m=>"'"+m).replaceAll('"','""')+'"'
 const data=[['Área','Ubicación','Zona','Subcontrato','Partida','Fecha','Estado','Descripción','Archivo','Fecha de corrección','Corrección','Foto final','Control','Prioridad','Responsable','Fecha límite','Vencido','Código','Seguimiento','Historial','Inspector','Tiempo'],...rows.map(p=>[p.category,p.folderLabel,p.subzona,p.team,p.partida,p.dateStr,status(p),p.nota,p.name,p.fixedAt?formatDateTime(p.fixedAt):'',p.resolution,p.after,controlOf(p),priorityOf(p),p.owner,p.due,overdue(p)?'Sí':'No',p.status==='Observación'?ref(p):'',phase(p),p.history,p.inspector,elapsed8(p)])]
 return new Blob(['\uFEFF'+data.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
}
async function exportZip({list=allPhotos}={}){
 if(!list.length||exportZip.busy){if(!list.length)showToast('No hay fotos');return false}
 exportZip.busy=true
 try{
 const rows=records(list), entries=[['Bitacora.csv',csv(rows)]]
 for(const p of rows){entries.push([p.name,p.blob]);if(p.fixed)entries.push([p.after,p.fixed]);for(const [key,b] of [['originales',p.original],['correcciones_originales',p.rawFix]])if(b)entries.push([key+'/'+p.name.slice(0,-4)+'.'+b.type.split('/')[1],b])}
 showToast('Preparando ZIP…');download(await packZip(entries),'Alcala_'+stamp()+'.zip');showToast('Descarga solicitada');return true
 }finally{exportZip.busy=false}
}
async function report(list){
 const r=$('report');r.replaceChildren();el('b',r,'LUX INGENIEROS   /   PORTAL ALCALÁ','logo')
 el('h1',r,list.length===1?'Ficha fotográfica · '+code8(list[0]):'Informe fotográfico de obra')
 el('p',r,'Emisión '+formatDateTime(Date.now())+' · '+list.length+' evidencias · '+list.filter(p=>status(p)==='Pendiente').length+' pendientes')
 list.forEach((p,i)=>{const a=el('article',r);el('h2',a,(i+1)+'. '+label(p));el('strong',a,p.partida+' · '+status(p));el('p',a,detail(p));el('p',a,p.nota);if(p.history&&list.length>1)el('small',a,p.history);comparison(a,p,true);if(p.resolution)el('p',a,'Corrección · '+p.resolution)})
 if(list.length===1)el('p',r,'Firma de supervisión ____________________     Fecha __________');await Promise.all([...r.querySelectorAll('img')].map(i=>i.decode()));window.print()
}
function exportsFor(list){
 if(!list.length)return showToast('Sin evidencia para exportar')
 choose('Exportar · '+list.length,['ZIP por carpetas','CSV para Excel','Informe PDF · Imprimir','Excel .xlsx'],(_,i)=>[()=>exportZip({list}),()=>download(csv(records(list)),'Alcala_'+stamp()+'.csv'),()=>report(list),()=>excel(list,[])][i]())
}
$('export').onclick=()=>exportsFor(filtered())
$('exportAll').onclick=()=>exportsFor(allPhotos)
// Archivo binario: longitud del índice, índice UTF-8 e imágenes en orden.
function archive(rows){
 const chunks=[],meta=rows.map(({blob,fixed,original,rawFix,base9,...p})=>{
 if(blob)chunks.push(blob);if(fixed)chunks.push(fixed);for(const b of [original,rawFix,base9])if(b)chunks.push(b)
 return {...p,bytes:blob?.size||0,raw:[original,rawFix,base9].map(b=>b?[b.size,b.type]:null),afterBytes:fixed?.size||0}
 })
 const index=new TextEncoder().encode(JSON.stringify({format:'Alcala-9',meta}))
 const header=new DataView(new ArrayBuffer(4));header.setUint32(0,index.length)
 return new Blob([header,index,...chunks],{type:'application/octet-stream'})
}
async function unpack(file){
 const fail=()=>{throw Error('Copia inválida o incompleta')}
 if(file.size<5)fail()
 const n=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0)
 if(n>file.size-4||n>67108864)fail()
 const data=JSON.parse(await file.slice(4,n+4).text())
 if(!['Alcala-6','Alcala-7','Alcala-8','Alcala-9'].includes(data.format)||!Array.isArray(data.meta))fail()
 let offset=n+4
 const read=async length=>{
 if(!Number.isSafeInteger(length)||length<4||offset+length>file.size)fail()
 const image=file.slice(offset,offset+length,'image/jpeg');offset+=length
 const sig=new Uint8Array(await image.slice(0,2).arrayBuffer())
 if(sig[0]!==255||sig[1]!==216)fail()
 const img=new Image();img.src=URL.createObjectURL(image)
 try{await img.decode()}finally{URL.revokeObjectURL(img.src)}
 return image
 }
 const rows=[],ids=new Set()
 for(const {bytes,afterBytes,raw,...p} of data.meta){
 if(p.book){
 if(!Object.hasOwn(titles,p.book)||typeof p.id!=='string'||!p.id.startsWith('book_')||ids.has(p.id)||typeof p.payload!=='string'||typeof p.date!=='string'||afterBytes||Boolean(bytes)!==(['plan','proof'].includes(p.book)))fail()
 const obj=JSON.parse(p.payload);if(!obj||typeof obj!=='object'||Array.isArray(obj)||!Number.isFinite(p.timestamp)||!/^\d{4}-\d{2}-\d{2}$/.test(p.date))fail()
 if(obj.photos&&(!Array.isArray(obj.photos)||obj.photos.some(id=>typeof id!=='string')))fail()
 if(p.book==='vale'&&!validVale(obj))fail()
 if(p.book==='stock'&&(typeof obj.Material!=='string'||!Number.isFinite(+obj.Cantidad)||!Number.isFinite(+obj.Mínimo)||!['Entrada','Salida'].includes(obj.Movimiento)))fail()
 ids.add(p.id);if(bytes)p.blob=await read(bytes);rows.push(p);continue
 }
 if(['id','category','folderId','folderLabel','filename','partida','dateStr'].some(k=>typeof p[k]!=='string')||!Number.isFinite(p.timestamp)||ids.has(p.id)||[p.category,p.folderId,p.filename].some(s=>/[\\/]/.test(s)||s.includes('..'))||Object.values(p).some(v=>v!==null&&typeof v==='object'))fail()
 ids.add(p.id);p.blob=await read(bytes);if(afterBytes)p.fixed=await read(afterBytes);for(const [i,key] of ['original','rawFix','base9'].entries()){
 delete p[key];if(!raw?.[i])continue
 const [n,type]=raw[i];if(!Number.isSafeInteger(n)||n<4||offset+n>file.size||!['image/jpeg','image/png','image/webp'].includes(type))fail()
 p[key]=file.slice(offset,offset+n,type);offset+=n;await loadImageFromFile(p[key])
 }
 rows.push(p)
 }
 if(offset!==file.size)fail()
 return rows
}
$('backup').onclick=()=>lock(async()=>{
 const rows=await getAllPhotosFromDB()
 if(!rows.length)return showToast('Sin datos para respaldar')
 download(await protect9(archive(rows)),'Alcala_'+stamp()+'.alcala')
 localStorage.copy9=Date.now();localStorage.lastCopy=formatDateTime(Date.now());await more()
})
$('restore').onclick=()=>$('restoreFile').click()
$('restoreFile').onchange=()=>lock(async()=>{
 const file=$('restoreFile').files[0];if(!file)return;$('restoreFile').value=''
 showToast('Validando imágenes…')
 const rows=await restore9(file);if(!rows)return
 const saved=await getAllPhotosFromDB(),ids=new Set(saved.map(p=>p.id))
 const journals=new Set(saved.filter(r=>['staff','daily'].includes(r.book)).map(r=>r.book+r.date))
 const fresh=rows.filter(p=>!ids.has(p.id)&&!journals.has(p.book+p.date)&&!(p.book&&ids.has(bookData(p).valeId)))
 const numbers=new Set(saved.filter(r=>r.book==='vale').map(r=>bookData(r).number))
 for(const r of fresh.filter(v=>v.book==='vale')){
 const x=bookData(r)
 if(numbers.has(x.number))return alert('El correlativo '+x.number+' ya existe con otro identificador. Usá una copia del mismo dispositivo.')
 numbers.add(x.number)
 }
 if(!fresh.length)return alert('No hay registros nuevos. Se conservaron los existentes.')
 if(!confirm('¿Agregar '+fresh.length+' registros? Se omitirán '+(rows.length-fresh.length)+' ya existentes, incluidos los de la papelera.'))return
 await new Promise((resolve,reject)=>{
 const tx=db.transaction(STORE_NAME,'readwrite');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)
 const store=tx.objectStore(STORE_NAME);for(const p of fresh)store.add(p)
 })
 await refreshUI();showToast('Copia restaurada')
})

// Gestión local de obra
let books=[],module7='daily',chosenDate=getTodayKey(),dirty=false,pinDraft=null,picking=false
const picked=new Set()
const titles={vale:'Vales de materiales',proof:'Adjuntos de vales',catalog:'Catálogo',daily:'Bitácora diaria',staff:'Personal',stock:'Materiales',quality:'Calidad',safety:'Seguridad industrial',change:'Instrucciones y cambios',plan:'Planos'}
const bookData=r=>JSON.parse(r.payload)
const byType=k=>books.filter(r=>r.book===k)
const entries=(k,date)=>books.filter(r=>r.book===k&&r.date===date)
const staffLabels=['Electricistas','Auxiliares','Encargados']
const sum=a=>a.reduce((x,y)=>x+Number(y),0)
const people=d=>{const row=entries('staff',d)[0];return row?sum(Object.values(bookData(row))):0}
const openRows=()=>allPhotos.filter(p=>status(p)==='Pendiente')
const ref=p=>p.code||'OBS-'+day(p.timestamp).replaceAll('-','')+'-'+p.id.slice(-6).toUpperCase()
const uid=()=>crypto.randomUUID()
const phase=p=>p.status!=='Observación'?'Avance':status(p)==='Solventada'?'Solventada':p.review?'Por validar':p.stage|| (p.owner?'Asignada':'Registrada')
function traced(p,action){
 const old=[...allPhotos,...trash].find(r=>r.id===p.id)
 const now=Date.now(),next={...p,updated:now}
 if(p.status!=='Observación')next.history=[p.history,formatDateTime(now)+' · '+(action||(p.deleted?'A papelera':old?.deleted?'Recuperada':'Evidencia actualizada'))].filter(Boolean).join('\n')
 if(p.status==='Observación'){
 next.code=ref(p)
 if(p.owner&&(!p.stage||p.stage==='Registrada'))next.stage='Asignada'
 if(!p.owner&&p.stage==='Asignada')next.stage='Registrada'
 const what=action||(p.deleted?'A papelera':old?.deleted?'Recuperada':'Evidencia actualizada')
 next.history=[p.history||(!p.history&&old?p.dateStr+' · Registro anterior':''),[formatDateTime(now),localStorage.supervisor||'Dispositivo local',what,phase(next),p.owner,p.due,priorityOf(p)].filter(Boolean).join(' · ')].filter(Boolean).join('\n')
 }
 return next
}
function workflow(a,p){
 const h=el('details',a);el('summary',h,'Historial · '+ref(p));el('p',h,p.history||p.dateStr+' · Registro anterior','lines')
 if(status(p)==='Solventada')return
 if(p.review){
 const row=el('div',a,'','row')
 button(row,'Aprobar cierre',async()=>{
 const who=prompt('Nombre de quien valida la corrección',localStorage.supervisor||'')?.trim()
 if(!who)return
 await persist({...p,review:false,validated:Date.now(),validator:who},'Cierre aprobado por '+who)
 await refreshUI();showToast('Cierre validado')
 },'good')
 button(row,'Devolver',async()=>{
 const reason=prompt('Motivo de la devolución')?.trim();if(!reason)return
 const prior=ref(p)+' · Corrección devuelta. '+(p.resolution||'')+' · '+reason
 const evidence={...p,id:'photo_'+uid(),filename:'Devuelta_'+uid()+'.jpg',status:'Avance',urgent:false,blob:p.fixed,original:p.rawFix,base9:null,ops9:null,rawFix:null,fixed:null,review:false,nota:prior,code:'',stage:'',history:'',timestamp:p.fixedAt,dateStr:formatDateTime(p.fixedAt)}
 const next=traced({...p,review:false,stage:'En proceso',rawFix:null,fixed:null,fixedAt:null,resolution:''},'Devuelta · '+reason)
 await writeRows([evidence,next]);await refreshUI()
 },'warn')
 }else if(phase(p)!=='En proceso')button(a,'Marcar en proceso',async()=>{await persist({...p,stage:'En proceso'},'Trabajo iniciado');await refreshUI()})
}
function writeRows(rows){
 return new Promise((ok,fail)=>{
 const tx=db.transaction(STORE_NAME,'readwrite');tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)
 const store=tx.objectStore(STORE_NAME);for(const r of rows)store.put(r)
 })
}
function canLeave(){
 if(dirty&&!confirm('Hay cambios sin guardar. ¿Descartarlos?'))return false
 dirty=false;return true
}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true}})
function workTab(){return module7==='plan'?1:['quality','safety'].includes(module7)?3:4}
function openWork(k,date=getTodayKey()){
 if(!canLeave())return
 module7=k;chosenDate=date;go('work')
}
function menu(parent,keys){
 const box=el('div',parent,'','launch')
 for(const k of keys)button(box,titles[k]||({gallery:'Galería',tower:'Torre',pending:'Observaciones'})[k],()=>titles[k]?openWork(k):go(k))
}
menu($('tools7'),['vale','catalog','daily','staff','stock','change','quality','safety','plan','gallery'])
menu($('projectMenu'),['gallery','plan'])
menu($('followMenu'),['quality','safety'])
$('backProject').onclick=()=>go('tower')
for(const [id,key] of [['quality','imageQ'],['supervisor','supervisor']]){
 $(id).value=localStorage[key]||$(id).value
 $(id).onchange=()=>localStorage[key]=$(id).value.trim()
}
function openQueue(q){
 $('contract').value=$('which').value='';queue=q;issueMode='Pendiente';go('pending')
}
function home(){
 const root=$('home');root.replaceChildren()
 const today=getTodayKey(),open=openRows(),urgentRows=open.filter(openUrgent),late=open.filter(overdue),closed=allPhotos.filter(p=>p.fixed&&!p.review)
 const total=open.length+closed.length
 const hero=el('div',root,'','hero')
 el('small',hero,new Date().toLocaleDateString('es-SV',{weekday:'long',day:'numeric',month:'long'}))
 el('h1',hero,'Resumen de obra')
 const stripe=el('div',hero,'','stripe')
 el('strong',stripe,open.length+' pendientes')
 button(stripe,'Ver seguimiento ›',()=>openQueue('Todos'))
 const cards=el('div',root,'','stats7')
 for(const [title,value,fn,cls] of [
 ['Urgentes',urgentRows.length,()=>openQueue('Urgentes'),'red'],
 ['Vencidos',late.length,()=>openQueue('Vencidos'),'amber'],
 ['Por validar',open.filter(p=>p.review).length,()=>openQueue('Por validar'),'blue'],
 ['Fotos de hoy',allPhotos.filter(p=>day(p.timestamp)===today).length,()=>{$('reset').click();$('from').value=$('to').value=today;go('gallery')}],
 ['Evidencias',allPhotos.length,()=>{$('reset').click();go('gallery')}],
 ['Personal hoy',entries('staff',today).length?people(today):'—',()=>openWork('staff')]]){
 const b=button(cards,'',fn,value?cls||'':'');el('strong',b,value);el('small',b,title)
 }
 const ai=button(root,'LUX AI  ·  Consultar obra',lux10,'voucherAccess')
 el('small',ai,'Informe diario · Pendientes · Materiales')
 const quick9=el('div',root,'','bar9')
 button(quick9,'Cobertura de hoy',coverage9);button(quick9,'Informe semanal',week9)
 const shortcut=button(root,'Vales de materiales',()=>openWork('vale'),'voucherAccess')
 el('small',shortcut,'Hoja firmada · Entrega por apartamento')
 menu(root,['daily','gallery','quality','safety'])
 const panel=el('article',root)
 el('h2',panel,'Cierre de observaciones')
 const rate=total?Math.round(100*closed.length/total):0
 el('strong',panel,total?rate+' % · '+closed.length+' de '+total+' solventadas':'Sin observaciones registradas')
 el('i',el('div',panel,'','track')).style.width=rate+'%'
 const warn=stockSummary().filter(m=>m.balance<=m.min)
 if(warn.length)button(root,warn.length+' materiales en mínimo · Revisar',()=>openWork('stock'),'warn wide')
 const changes=byType('change').filter(r=>{const x=bookData(r);return x.Plazo&&x.Plazo<=today&&x.Estado!=='Cerrada'})
 if(changes.length)button(root,'Instrucciones por atender · '+changes.length,()=>openWork('change'),'warn wide')
 if(allPhotos.length&&Date.now()-Number(localStorage.copy9||0)>3*86400000)button(root,'Verificá tu respaldo · Sin copia reciente',()=>go('more'),'wide')
 const chart=(title,series)=>{
 const a=el('article',root);el('h2',a,title)
 const max=Math.max(1,...series.map(t=>t[1]))
 for(const [name,num] of series){
 const row=el('div',a,'','bar7');el('small',row,name)
 el('i',el('div',row,'','track')).style.width=num*100/max+'%';el('b',row,num)
 }}
 chart('Pendientes por subcontrato',teams.map(t=>[t,open.filter(p=>p.team===t).length]))
 chart('Evidencias · Últimos 7 días',Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return [day(d).slice(5),allPhotos.filter(p=>day(p.timestamp)===day(d)).length]}))
 const floors=FOLDERS.map(f=>[f.shortLabel,open.filter(p=>p.folderId===f.id).length]).filter(v=>v[1])
 if(floors.length)chart('Pendientes por ubicación',floors)
}
function pinLabel(){
 const box=$('pinNotice');box.replaceChildren()
 if(pinDraft&&pinDraft.level!==currentFolderId)pinDraft=null
 if(pinDraft)button(box,'Punto en plano · Quitar vínculo ×',()=>{pinDraft=null;capture()},'wide')
}
function togglePick(p,b){
 if(picked.has(p.id))picked.delete(p.id);else picked.add(p.id)
 b.classList.toggle('chosen',picked.has(p.id));selectionUI()
}
function selectionUI(){
 const visible=new Set(filtered().map(p=>p.id));for(const id of picked)if(!visible.has(id))picked.delete(id)
 $('pick').textContent=picking?'Cancelar':'Seleccionar fotos'
 $('batch').hidden=!picking;$('batch').disabled=!picked.size;$('batch').textContent='Exportar ('+picked.size+')'
 $('collage9').hidden=![2,4,6].includes(picked.size);$('compare').hidden=picked.size!==2
}
$('collage9').onclick=collage9; $('pick').onclick=()=>{picking=!picking;picked.clear();results()}
const chosen=()=>allPhotos.filter(p=>picked.has(p.id))
$('batch').onclick=()=>exportsFor(chosen())
$('compare').onclick=()=>{
 const root=$('choices');root.replaceChildren();$('caption').textContent='Antes y después'
 const grid=el('div',root,'','filters')
 for(const p of chosen().reverse()){const box=el('div',grid);el('img',box).src=url(p.blob);el('small',box,p.dateStr+' · '+label(p))}
 button(root,'Alternar vista vertical',()=>grid.classList.toggle('filters'));$('sheet').showModal()
}
function voice(n){
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!Speech){showToast('Usá el micrófono del teclado en este navegador');n.focus();return}
 if(!confirm('El navegador puede enviar audio a su servicio de dictado. ¿Continuar?'))return
 const mic=new Speech();mic.lang='es-SV';mic.onresult=e=>{n.value=(n.value+' '+e.results[0][0].transcript).trim();n.dispatchEvent(new Event('input',{bubbles:true}))};mic.onerror=()=>showToast('Dictado no disponible. Usá el teclado.');mic.start()
}
button($('helpers'),'Dictar',()=>voice($('notaInput')))
button($('helpers'),'Plantillas',()=>choose('Añadir nota',['Verificar contra plano vigente','Corregir identificación del circuito','Revisar fijación y soportes','Falta evidencia de corrección','Pendiente de inspección','Coordinar con Seguridad Industrial'],v=>$('notaInput').value=v))
button($('helpers'),'Repetir datos',()=>{
 const p=allPhotos[0];if(!p)return showToast('Sin fotos anteriores')
 const f=FOLDERS.find(f=>f.id===p.folderId);if(!f)return
 locate(f,p.subzona);currentTeam=p.team;discipline=disciplines.includes(controlOf(p))?controlOf(p):disciplines[0];$('partidaSelect').value=partidaActual(p.partida);currentStatus=p.status;urgent=!!p.urgent;$('notaInput').value=p.nota||'';$('owner').value=p.owner||'';$('due').value=p.due||'';capture();showToast('Datos de la última foto. Revisá antes de capturar.')
})

const tasks7={
 'Canalizado en losa':['Ubicación de cajas según plano','Diámetro de tuberías','Fijación de canalizaciones','Separación de sistemas','Integridad de tuberías','Protección de extremos','Revisión de plano vigente','Evidencia previa al colado'],
 'Telefonía':['Ubicación de salidas','Canalización','Identificación de puntos','Cableado de telefonía','Registro de pruebas'],
 'Cableado':['Circuitos según plano','Identificación de conductores','Calibre y material especificados','Registro de pruebas','Evidencia de instalación'],
 'Tableros':['Ubicación según plano','Rotulación','Registro de conexiones','Documentación de pruebas','Evidencia final'],
 'Inspección general':['Planos vigentes','Materiales especificados','Ejecución observada','Registro fotográfico']
}
const dailyFields=['Clima','Actividades ejecutadas','Actividades programadas','Materiales recibidos','Inconvenientes','Instrucciones recibidas','Acuerdos y compromisos']
const safetyTypes=['Inspección de seguridad','Entrega de EPP','Charla de seguridad','Acto inseguro','Condición insegura','Incidente','Casi accidente','Permiso de trabajo']
const stockList=['THHN CCA #12','THHN CCA #10','Tubería PVC','Tubería EMT','Cajas eléctricas','Tableros','Luminarias']
function stockSummary(){
 const map=new Map()
 for(const r of byType('stock').reverse()){
 const x=bookData(r),key=x.Material.trim().toUpperCase()+' '+x.Unidad
 const m=map.get(key)||{name:x.Material,unit:x.Unidad,balance:0,received:0,used:0}
 m.min=+x.Mínimo
 if(x.Movimiento==='Entrada')m.received+=+x.Cantidad;else m.used+=+x.Cantidad
 m.balance=+(m.received-m.used).toFixed(3);map.set(key,m)
 }
 return [...map.values()]
}
function bookRow(kind,date,values,old){
 return {id:old?.id||'book_'+uid(),book:kind,date,timestamp:Date.now(),payload:JSON.stringify(values),author:localStorage.supervisor||'Local'}
}
function field(root,name,type='text',value='',required=false){
 const lab=el('label',root,name+(required?' *':''))
 const n=el(Array.isArray(type)?'select':type==='area'?'textarea':'input',lab)
 if(Array.isArray(type)){for(const v of type)n.add(new Option(v,v))}
 else if(type!=='area')n.type=type
 n.name=name;n.required=required
 if(type==='number'){n.min=0;n.step='1'}
 if(value!==''&&value!=null)n.value=value
 return n
}
function linkedPhotos(parent,ids=[]){
 const wrap=el('details',parent);const title=el('summary',wrap,'Vincular evidencias')
 const find=el('input',wrap);find.placeholder='Nivel, nota, fecha o partida';find.type='search'
 const box=el('div',wrap,'','photos')
 const chosen=new Set(ids)
 function draw(){
 box.replaceChildren();title.textContent='Vincular evidencias · '+chosen.size
 const q=find.value.toLowerCase()
 for(const p of allPhotos.filter(p=>[label(p),p.nota,p.partida,day(p.timestamp)].join(' ').toLowerCase().includes(q)).sort((a,b)=>Number(chosen.has(b.id))-Number(chosen.has(a.id))||Number(day(b.timestamp)===chosenDate)-Number(day(a.timestamp)===chosenDate))){
 const b=button(box,'',()=>{if(chosen.has(p.id))chosen.delete(p.id);else chosen.add(p.id);dirty=true;b.classList.toggle('chosen',chosen.has(p.id));title.textContent='Vincular evidencias · '+chosen.size},chosen.has(p.id)?'chosen':'')
 const img=el('img',b);img.loading='lazy';img.src=url(p.blob);el('small',b,label(p)+' · '+p.partida+' · '+day(p.timestamp))
 }
 if(!box.children.length)el('p',box,'Sin fotos para vincular.')
 }
 wrap.ontoggle=()=>{if(wrap.open)draw()};find.oninput=draw
 return chosen
}
function showBook(parent,r,print=false){
 if(r.book==='proof'||r.book==='catalog')return
 if(r.book==='vale')return receipt(parent,r,print)
 
 const v=bookData(r),a=el('article',parent)
 el('h2',a,titles[r.book]+' · '+r.date)
 el('small',a,[r.author,v.Subcontrato,v.Tipo,v.Material].filter(Boolean).join(' · '))
 if(r.book==='staff'){
 for(const t of teams)el('p',a,t+' · '+staffLabels.map(l=>l+' '+v[t+' '+l]).join(' / '))
 el('strong',a,'Personal total · '+sum(Object.values(v)))
 }else{
 for(const [key,val] of Object.entries(v)){
 if(!val||key==='photos'||key==='issue')continue
 const line=el('p',a,'','lines');el('strong',line,key+' · ');line.append(String(val))
 }
 }
 const issue=allPhotos.find(p=>p.id===v.issue)
 if(v.issue)el('small',a,issue?ref(issue)+' · '+phase(issue):'Observación fuera de la galería')
 const list=allPhotos.filter(p=>v.photos?.includes(p.id)||p.id===v.issue)
 if(list.length){
 const box=el('div',a,'','photos')
 for(const p of list){const b=el('div',box);const img=el('img',b);img.src=url(p.blob);img.alt=p.partida;if(!print)img.onclick=()=>preview(p);el('small',b,label(p)+' · '+p.dateStr)}
 }
 if(print&&issue?.fixed){el('p',a,'Seguimiento · '+phase(issue)+' · '+(issue.resolution||''));el('img',a).src=url(issue.fixed)}
 if(!print){
 if(r.book!=='stock')button(a,'Abrir registro',()=>{if(canLeave()){chosenDate=r.date;work(r);window.scrollTo(0,0)}})
 button(a,'Duplicar para hoy',()=>{if(canLeave()){chosenDate=getTodayKey();work(r,true);window.scrollTo(0,0)}})
 button(a,'PDF',()=>printBooks([r]))
 }}
async function printBooks(rows){
 const r=$('report');r.replaceChildren()
 el('b',r,'LUX INGENIEROS   /   PORTAL ALCALÁ','logo');el('h1',r,'Informe de supervisión')
 el('p',r,'Emisión · '+formatDateTime(Date.now()))
 for(const row of rows)showBook(r,row,true)
 const dates=new Set(rows.map(row=>row.date))
 if(rows.some(row=>row.book==='daily')){
 const included=new Set(rows.flatMap(row=>{const x=bookData(row);return [...(x.photos||[]),x.issue]}))
 const others=allPhotos.filter(p=>dates.has(day(p.timestamp))&&!included.has(p.id))
 if(others.length)el('h2',r,'Anexo fotográfico de la jornada')
 for(const p of others){const a=el('article',r);el('h2',a,label(p));el('p',a,p.partida+' · '+detail(p));el('p',a,p.nota);comparison(a,p,true)}
 }
 await Promise.all([...r.querySelectorAll('img')].map(i=>i.decode()));window.print()
}
function work(edit=null,duplicate=false){
 const k=module7,root=$('work');root.replaceChildren()
 const top=el('div',root,'','row');button(top,'‹ '+names[workTab()],()=>go(pages[workTab()]))
 if(k==='vale')return vouchers(root,top)
 if(k==='catalog')return catalogView(root)
 if(k!=='plan')button(top,'Excel',()=>{const log=byType(k);const ids=new Set(log.flatMap(r=>{const x=bookData(r);return [...(x.photos||[]),x.issue]}));excel(allPhotos.filter(p=>ids.has(p.id)),log)})
 el('h1',root,titles[k])
 if(k==='plan')return drawPlan(root)
 const date=field(root,'Jornada','date',chosenDate,true)
 date.onchange=()=>{if(date.value&&canLeave()){chosenDate=date.value;render()}else date.value=chosenDate}
 const single=['staff','daily'].includes(k)
 const old=single?entries(k,chosenDate)[0]:duplicate?null:edit
 const v=edit?bookData(edit):old?bookData(old):{}
 if(duplicate){delete v.photos;delete v.issue;delete v.Historial;delete v.Estado;delete v.Plazo}
 if(old)el('p',root,'Editando registro de '+old.date+' · '+old.author)
 if(k==='daily'){
 const actions=el('div',root,'','row')
 button(actions,'Personal · '+people(chosenDate),()=>openWork('staff',chosenDate))
 button(actions,'PDF de jornada',()=>{if(dirty)return showToast('Guardá primero la bitácora');const list=books.filter(r=>r.date===chosenDate&&r.book!=='plan');if(list.length)printBooks(list);else showToast('Sin registros')})
 button(actions,'Copia del día',()=>backupDay(chosenDate))
 }
 if(k==='stock'){
 menu(root,['vale','catalog']);const summary=stockSummary()
 for(const m of summary){
 const a=el('article',root);el('strong',a,m.name+' · '+m.balance+' '+m.unit)
 el('small',a,'Entradas '+m.received+' · Salidas '+m.used+' · Mínimo '+m.min)
 if(m.balance<=m.min)el('span',a,'Reponer','badge warn')
 }
 }
 const form=el('form',root,'','bookform');form.oninput=()=>dirty=true
 const f=(name,type='text',req=false,def='')=>field(form,name,type,v[name]??def,req)
 let link,check,proof,makeIssue
 if(k==='daily'){
 for(const key of dailyFields){const n=f(key,key==='Clima'?'text':'area',key==='Actividades ejecutadas');if(key==='Actividades ejecutadas')button(form,'Dictar actividades',()=>voice(n))}
 }
 if(k==='staff'){
 const total=el('h2',form)
 for(const team of teams){
 el('strong',form,team)
 const group=el('div',form,'','staff7')
 for(const key of staffLabels){const n=field(group,key,'number',v[team+' '+key]||0,true);n.name=team+' '+key;n.max=9999}
 }
 const recount=()=>total.textContent='Personal total · '+sum([...new FormData(form).values()])
 form.addEventListener('input',recount);recount()
 }
 if(k==='stock'){
 const input=f('Material','text',true);input.setAttribute('list','materials7')
 const dl=el('datalist',form);dl.id='materials7'
 for(const name of new Set([...catalogNames(),...stockSummary().map(m=>m.name)]))dl.append(new Option(name,name))
 const unit=f('Unidad',['m','unidades','rollos','cajas','kg'],true)
 f('Movimiento',['Entrada','Salida'],true)
 const qty=f('Cantidad','number',true);qty.min='0.001';qty.step='0.001'
 const minimum=f('Mínimo','number',true,0);minimum.step='0.001'
 input.onchange=()=>{const m=stockSummary().find(m=>m.name.toUpperCase()===input.value.trim().toUpperCase());unit.value=m?.unit||catalogUnit(input.value)||(input.value.startsWith('THHN')?'m':'unidades');minimum.value=m?.min||0}
 f('Subcontrato',['Bodega',...teams],true)
 f('Entrega o recibe','text',true);f('Referencia o vale')
 }
 if(k==='change'){
 f('Solicitante','text',true);f('Medio',['Reunión','Plano','Correo','WhatsApp','Verbal','Otro'])
 f('Referencia de plano o documento');f('Instrucción y motivo','area',true);f('Modificación ejecutada','area')
 f('Responsable','text',true);f('Plazo','date');f('Estado',['Abierta','En ejecución','Cerrada'])
 }
 if(['quality','safety','change'].includes(k)){
 f('Subcontrato',teams,true,currentTeam);f('Ubicación',FOLDERS.map(t=>t.label),true,folder().label)
 f('Zona','text',false,currentSubzona)
 }
 if(k==='quality'){
 const kind=f('Tipo',Object.keys(tasks7),true)
 f('Plano y revisión','text',true);f('Inspector','text',true,localStorage.supervisor||'')
 check=el('div',form)
 const checks=()=>{check.replaceChildren();for(const q of tasks7[kind.value])field(check,q,['Pendiente','Conforme','No conforme','No aplica'],v[q])}
 kind.onchange=checks;checks()
 el('p',form,'El control documenta la inspección. La liberación requiere la revisión del responsable.')
 }
 if(k==='safety'){f('Ingeniero',['Ing. Alberto Ortiz','Ing. Jairo Castillo'],true,$('engineer8').value);
 f('Tipo',safetyTypes,true);f('Riesgo',['Sin clasificar','Bajo','Medio','Alto','Crítico'])
 f('Detalle y personal involucrado','area',true);f('Referencia de permiso, entrega o charla')
 f('Medidas correctivas','area');f('Estado',['Registrado','En seguimiento','Cerrado'])
 el('p',form,'Registro interno. Los permisos y autorizaciones se documentan por separado.')
 }
 if(['quality','safety'].includes(k)){
 f('Observaciones','area');f('Responsable','text',false,localStorage.supervisor||'');f('Fecha compromiso','date')
 if(old&&v.issue)el('p',form,'Seguimiento vinculado · '+(allPhotos.find(p=>p.id===v.issue)?.code||'Ver papelera'))
 else{
 makeIssue=field(form,'Crear observación con evidencia','checkbox')
 proof=field(form,'Foto para la observación','file');proof.accept='image/*'
 el('small',form,'Una no conformidad o riesgo crítico abre una observación. Adjuntá una foto o elegí una evidencia existente.')
 }
 }
 if(!['stock','staff'].includes(k))link=linkedPhotos(form,v.photos||[])
 const save=el('button',form,old?'Guardar cambios':'Guardar registro','wide gold');save.type='submit'
 form.onsubmit=async e=>{
 e.preventDefault();if(!db||busy)return
 const x=Object.fromEntries(new FormData(form))
 if(link)x.photos=[...link]
 if(k==='stock'){
 x.Material=x.Material.trim()
 if(!x.Material)return showToast('Escribí el material')
 const m=stockSummary().find(m=>m.name.toUpperCase()===x.Material.toUpperCase()&&x.Unidad===m.unit)
 if(x.Movimiento==='Salida'){
 const history=byType('stock').reverse().map(r=>({...bookData(r),date:r.date})).filter(t=>t.Material.trim().toUpperCase()===x.Material.toUpperCase()&&t.Unidad===x.Unidad)
 history.push({...x,date:chosenDate});let available=0
 for(const t of history.sort((a,b)=>a.date.localeCompare(b.date))){
 available+=t.Movimiento==='Entrada'?+t.Cantidad:-t.Cantidad
 if(available<-.00001)return alert('No hay suficientes existencias para esa fecha.')
 }
 }
 if(x.Movimiento==='Salida'&&(+x.Cantidad>(m?.balance||0)||x.Subcontrato==='Bodega'))return alert('Revisá las existencias y elegí un subcontrato para la salida.')
 }
 if(k==='change')x.Historial=[v.Historial,formatDateTime(Date.now())+' · '+x.Estado+' · '+x.Solicitante+' · '+x['Instrucción y motivo']+' · '+(x['Modificación ejecutada']||'')].filter(Boolean).join('\n')
 if(old&&single&&!confirm('¿Actualizar la jornada del '+chosenDate+'?'))return
 const rows=[]
 if(old&&v.issue){
 x.issue=v.issue
 const linked=allPhotos.find(p=>p.id===v.issue)
 if(k==='safety'&&x.Estado==='Cerrado'&&(!linked||status(linked)!=='Solventada'))return alert('Validá la observación vinculada antes de cerrar el registro.')
 }
 if(makeIssue){
 delete x[makeIssue.name];delete x[proof.name]
 const fails=Object.keys(x).filter(key=>x[key]==='No conforme')
 if(makeIssue.checked||fails.length||x.Riesgo==='Crítico'||proof.files.length){
 if(k==='safety')x.Estado='En seguimiento'
 const picture=proof.files[0],existing=allPhotos.find(p=>link.has(p.id))
 if(!picture&&!existing)return alert('Adjuntá o vinculá una foto para documentar la observación.')
 const loc=FOLDERS.find(f=>f.label===x.Ubicación),now=Date.now()
 const p={id:'photo_'+uid(),category:loc.category,folderId:loc.id,folderLabel:loc.label,subzona:x.Zona,team:x.Subcontrato,partida:x.Tipo,control:k==='quality'?'Calidad':'Seguridad industrial',status:'Observación',inspector:x.Ingeniero||localStorage.supervisor,owner:x.Responsable,due:x['Fecha compromiso'],urgent:['Alto','Crítico'].includes(x.Riesgo),nota:[fails.join(', '),x.Observaciones,x['Detalle y personal involucrado'],x['Medidas correctivas']].filter(Boolean).join(' · ')||x.Tipo,dateStr:formatDateTime(now),timestamp:now,filename:'Control_'+uid()+'.jpg'}
 p.blob=picture?await processImageSource(await loadImageFromFile(picture),{...p,stamp:$('stampToggle').checked}):existing.blob;p.original=picture?await raw8(picture,await loadImageFromFile(picture)):existing.original||existing.blob
 x.issue=p.id;rows.push(traced(p,'Creada desde '+titles[k]))
 }}
 save.disabled=true
 try{await writeRows([...rows,bookRow(k,chosenDate,x,old)]);dirty=false;await refreshUI();showToast(rows.length?'Registro y observación guardados':'Registro guardado');window.scrollTo(0,0)}finally{save.disabled=false}
 }
 if(edit)button(form,'Cancelar',()=>{if(canLeave())render()})
 el('h2',root,'Historial')
 for(const r of byType(k))showBook(root,r)
}

let planLevel='Nivel_01'
function drawPlan(root){
 const level=field(root,'Ubicación',FOLDERS.map(f=>f.label),'')
 level.value=FOLDERS.find(f=>f.id===planLevel).label
 level.onchange=()=>{planLevel=FOLDERS.find(f=>f.label===level.value).id;render()}
 const list=byType('plan').filter(r=>bookData(r).level===planLevel)
 const file=field(root,'Agregar planta o revisión · JPG / PNG','file');file.accept='image/png,image/jpeg'
 file.onchange=async()=>{
 const source=file.files[0];if(!source)return
 const image=await loadImageFromFile(source)
 const c=document.createElement('canvas'),scale=Math.min(1,4096/Math.max(image.width,image.height))
 c.width=image.width*scale;c.height=image.height*scale;const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height)
 const blob=await new Promise(res=>c.toBlob(res,'image/jpeg',.94));if(!blob)throw Error('No se pudo guardar el plano')
 await writeRows([{...bookRow('plan',getTodayKey(),{level:planLevel,name:source.name}),blob}]);await refreshUI()
 }
 if(!list.length){el('p',root,'Cargá una imagen de la planta para ubicar fotos y observaciones. Se mantiene una copia local de hasta 4096 px.');return}
 const revision=field(root,'Revisión',list.map((r,i)=>(list.length-i)+' · '+bookData(r).name+' · '+r.date))
 const pane=el('div',root)
 function paint(){
 pane.replaceChildren()
 const r=list[revision.selectedIndex],rows=allPhotos.filter(p=>p.planId===r.id)
 const bar=el('div',pane,'','row')
 const viewport=el('div',pane,'','viewport7'),canvas=el('div',viewport,'','canvas7')
 let zoom=1
 for(const [title,z] of [['Ajustar',1],['2×',2],['4×',4]])button(bar,title,()=>{zoom=z;canvas.style.width=(zoom*100)+'%'})
 el('p',pane,'Tocá un punto para vincular una foto. Tocá el marcador para consultar su historial.')
 const img=el('img',canvas);img.src=url(r.blob);img.alt=bookData(r).name
 function at(x,y,items=[]){
 const draft={level:planLevel,planId:r.id,px:x,py:y}
 const box=$('choices');box.replaceChildren();$('caption').textContent='Punto · '+level.value
 button(box,'Capturar en este punto',()=>{$('sheet').close();locate(FOLDERS.find(f=>f.id===planLevel),items[0]?.subzona);pinDraft=draft;go('capture')})
 button(box,'Vincular foto del nivel',()=>{
 const available=allPhotos.filter(p=>p.folderId===planLevel&&!p.planId)
 if(!available.length){alert('No hay fotos sin ubicar en este nivel.');return}
 box.replaceChildren()
 for(const p of available){
 const b=button(box,label(p)+' · '+p.partida+' · '+p.dateStr,async()=>{await persist({...p,...draft},'Vinculada a plano');$('sheet').close();await refreshUI()})
 el('img',b).src=url(p.blob)
 }
 })
 for(const p of items){
 el('p',box,label(p)+' · '+phase(p)+' · '+p.dateStr+' · '+p.nota)
 const image=el('img',box);image.src=url(p.blob);image.onclick=()=>{$('sheet').close();preview(p)}
 button(box,'Desvincular del plano',async()=>{await persist({...p,planId:'',px:0,py:0},'Desvinculada de plano');$('sheet').close();await refreshUI()})
 }
 $('sheet').showModal()
 }
 img.onclick=e=>{const rect=img.getBoundingClientRect();at((e.clientX-rect.x)/rect.width,(e.clientY-rect.y)/rect.height)}
 const groups=new Map()
 for(const p of rows){const key=p.px+'-'+p.py;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p)}
 for(const items of groups.values()){
 const {px,py}=items[0],b=button(canvas,(items.some(openUrgent)?'! ':'')+items.length,()=>at(px,py,items),'pin7 '+tone(items))
 b.style.left='clamp(18px,'+100*px+'%,100% - 18px)';b.style.top='clamp(18px,'+100*py+'%,100% - 18px)'
 }
 el('p',pane,groups.size+' puntos · '+rows.length+' evidencias')
 }
 revision.onchange=paint;paint()
}
async function backupDay(date){
 const all=await getAllPhotosFromDB(),ids=new Set()
 const rows=all.filter(p=>p.book?p.date===date:day(p.timestamp)===date||day(p.updated||p.timestamp)===date)
 for(const r of rows.filter(p=>p.book)){const x=bookData(r);ids.add(x.issue);for(const id of x.photos||[])ids.add(id)}
 const links=new Set(rows.map(r=>r.book==='vale'?r.id:r.book&&bookData(r).valeId).filter(Boolean))
 const linked=all.filter(p=>rows.includes(p)||ids.has(p.id)||links.has(p.id)||p.book&&links.has(bookData(p).valeId))
 const plans=new Set(linked.map(p=>p.planId))
 const pack=all.filter(p=>linked.includes(p)||plans.has(p.id))
 if(!pack.length)return showToast('Sin registros para esta jornada')
 download(await protect9(archive(pack)),'Jornada_'+date+'.alcala')
}
function xml7(v){return String(v??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')}
async function excel(list,logs){
 const tables=[]
 if(list.length)tables.push(['Evidencias',list.map(p=>({Fecha:p.dateStr,Ubicación:p.folderLabel,Zona:p.subzona,Inspector:p.inspector,Tiempo:elapsed8(p),Subcontrato:p.team,Control:controlOf(p),Partida:p.partida,Estado:phase(p),Código:p.status==='Observación'?ref(p):'',Prioridad:priorityOf(p),Responsable:p.owner,Plazo:p.due,Detalle:p.nota,Corrección:p.resolution,Validador:p.validator,Historial:p.history,Archivo:p.filename}))])
 for(const k of Object.keys(titles)){
 if(k==='proof')continue
 if(k==='vale'){const selected=logs.filter(v=>v.book==='vale');if(selected.length)valeSheets(tables,selected);continue}
 const rows=logs.filter(r=>r.book===k).map(r=>{const {photos,issue,...v}=bookData(r);return {Jornada:r.date,Autor:r.author,...v,Evidencias:photos?.join(', '),Observación:issue?ref(allPhotos.find(p=>p.id===issue)||{id:issue,timestamp:r.timestamp}):''}})
 if(rows.length)tables.push([titles[k],rows])
 }
 if(logs.some(r=>r.book==='stock'))tables.push(['Existencias',stockSummary().map(m=>({Material:m.name,Unidad:m.unit,Entradas:m.received,Salidas:m.used,Saldo:m.balance,Mínimo:m.min}))])
 if(!tables.length)return showToast('Sin registros para Excel')
 const dir='http://schemas.openxmlformats.org/',rel=dir+'officeDocument/2006/relationships',main=dir+'spreadsheetml/2006/main',pkg=dir+'package/2006/relationships'
 const files=[],add=(name,content)=>files.push([name,new Blob(['<?xml version="1.0" encoding="UTF-8"?>'+content])])
 const links=content=>'<Relationships xmlns="'+pkg+'">'+content+'</Relationships>'
 const link=(i,type,path)=>'<Relationship Id="rId'+i+'" Type="'+rel+'/'+type+'" Target="'+path+'"/>'
 const override=(path,type)=>'<Override PartName="/xl/'+path+'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+type+'+xml"/>'
 add('_rels/.rels',links(link(1,'officeDocument','xl/workbook.xml')))
 let sheets='',rels='',types=override('workbook.xml','sheet.main')
 tables.forEach(([title,rows],index)=>{
 const id=index+1,path='worksheets/sheet'+id+'.xml'
 sheets+='<sheet name="'+xml7(title)+'" sheetId="'+id+'" r:id="rId'+id+'"/>'
 rels+=link(id,'worksheet',path);types+=override(path,'worksheet')
 const keys=[...new Set(rows.flatMap(Object.keys))]
 const line=arr=>'<row>'+arr.map(v=>typeof v==='number'?'<c><v>'+v+'</v></c>':'<c t="inlineStr"><is><t xml:space="preserve">'+xml7(v)+'</t></is></c>').join('')+'</row>'
 const body=line(keys)+rows.map(r=>line(keys.map(k=>r[k]))).join('')
 add('xl/'+path,'<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="'+keys.length+'" width="24" customWidth="1"/></cols><sheetData>'+body+'</sheetData></worksheet>')
 })
 add('[Content_Types].xml','<Types xmlns="'+dir+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+types+'</Types>')
 add('xl/workbook.xml','<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+sheets+'</sheets></workbook>')
 add('xl/_rels/workbook.xml.rels',links(rels))
 download(await packZip(files),'Alcala_'+stamp()+'.xlsx')
}
button($('tools7'),'Libro completo de Excel',()=>excel(allPhotos,books),'wide')

const units72=['m','unidades','rollos','cajas','kg']
const norm72=s=>s.trim().replace(/\s+/g,' ').toUpperCase()
const key72=m=>norm72(m.name)+'|'+m.unit
const round72=n=>Math.round(n*1000)/1000
const zero72=m=>round72(m.out-m.back)
const pending72=m=>round72(m.req-m.out)
const catalogNames=()=>[...new Set([...byType('catalog').map(r=>bookData(r).name),...stockList,...stockSummary().map(m=>m.name)])]
const catalogUnit=name=>byType('catalog').map(bookData).find(m=>m.name===name)?.unit
const code72=x=>x.voided?'Anulado':!x.lines.length?'Por detallar':x.lines.some(m=>m.back)&&x.lines.every(m=>!zero72(m))?'Devuelto':!x.lines.some(m=>m.out)?'Solicitado':x.lines.some(m=>pending72(m)>0)?'Entrega parcial':'Entregado'
const tone72=x=>x.voided?'critical':code72(x)==='Entregado'?'good':code72(x)==='Devuelto'?'done':'warn'
function validVale(x){
 return typeof x.number==='string'&&Array.isArray(x.log)&&Array.isArray(x.lines)&&x.lines.every(m=>typeof m.name==='string'&&units72.includes(m.unit)&&[m.out,m.back,m.req].every(n=>Number.isFinite(n)&&n>=0)&&m.out<=m.req&&m.back<=m.out)
}
function nextCode(rows){
 const prefix='VAL-'+getTodayKey().slice(0,4)+'-'
 let n=0
 for(const r of rows.filter(r=>r.book==='vale')){const num=bookData(r).number;if(num.startsWith(prefix))n=Math.max(n,Number(num.slice(prefix.length))||0)}
 return prefix+String(n+1).padStart(4,'0')
}
function catalogView(root,edit){
 el('h1',root,'Catálogo de materiales')
 el('p',root,'Usá el mismo nombre y unidad en bodega y en los vales. Editar una ficha conserva las entregas anteriores.')
 const form=el('form',root,'','bookform'),v=edit?bookData(edit):{}
 const name=field(form,'Material','text',v.name,true),unit=field(form,'Unidad',units72,v.unit||'unidades')
 const cable=el('details',form);el('summary',cable,'Clasificar cable')
 const type=field(cable,'Conductor',['CCA','Cobre','Aluminio'],v.type)
 const gauge=field(cable,'Calibre AWG','text',v.gauge),color=field(cable,'Color','text',v.color)
 button(cable,'Usar nombre de cable',()=>{
 if(!gauge.value.trim()||!color.value.trim())return showToast('Indicá calibre y color')
 name.value='THHN '+type.value+' #'+gauge.value.replace('#','').trim()+' '+color.value.trim();unit.value='m';dirty=true
 })
 form.oninput=()=>dirty=true
 el('button',form,'Guardar ficha','gold wide')
 form.onsubmit=async e=>{
 e.preventDefault()
 const value={name:name.value.trim(),unit:unit.value,type:type.value,gauge:gauge.value,color:color.value}
 if(!value.name||byType('catalog').some(r=>r.id!==edit?.id&&key72(bookData(r))===key72(value)))return showToast('Revisá el nombre o la ficha repetida')
 await writeRows([bookRow('catalog',getTodayKey(),value,edit)]);dirty=false;await refreshUI()
 }
 for(const n of catalogNames()){
 const r=byType('catalog').find(r=>bookData(r).name===n)
 button(root,n+' · '+(catalogUnit(n)||stockSummary().find(m=>m.name===n)?.unit||(n.startsWith('THHN')?'m':'unidades')),()=>{
 if(!canLeave())return
 if(r){root.replaceChildren();button(root,'‹ Catálogo',()=>openWork('catalog'));catalogView(root,r)}
 else{name.value=n;unit.value=stockSummary().find(m=>m.name===n)?.unit||(n.startsWith('THHN')?'m':'unidades')}
 window.scrollTo(0,0)
 },'wide')
 }
}
function movementRows(voucher,old,source){
 const v=bookData(voucher),before=old?bookData(old):null
 if(!validVale(v))throw Error('Revisá las cantidades solicitadas, entregadas y devueltas.')
 const delta=new Map(),balances=new Map()
 for(const r of source.filter(p=>p.book==='stock')){
 const m=bookData(r),k=key72({name:m.Material,unit:m.Unidad})
 const b=balances.get(k)||{balance:0,min:0}
 b.balance=round72(b.balance+(m.Movimiento==='Entrada'?1:-1)*Number(m.Cantidad))
 if(!b.time||b.time<r.timestamp){b.time=r.timestamp;b.min=m.Mínimo}
 balances.set(k,b)
 }
 for(const [x,factor] of [[before,-1],[v,1]])if(x&&!x.voided)for(const m of x.lines){
 const k=key72(m);delta.set(k,{...m,amount:round72((delta.get(k)?.amount||0)+factor*zero72(m))})
 }
 const output=[]
 for(const [k,m] of delta){
 if(!m.amount)continue
 const b=balances.get(k)||{balance:0,min:0}
 if(m.amount>0&&m.amount>b.balance)throw Error('Saldo insuficiente de '+m.name+'. Disponible: '+b.balance+' '+m.unit+'. Registrá la entrada en Materiales o guardá solo lo solicitado.')
 output.push(bookRow('stock',getTodayKey(),{Material:m.name,Unidad:m.unit,Movimiento:m.amount>0?'Salida':'Entrada',Cantidad:Math.abs(m.amount),Mínimo:b.min,Subcontrato:v.team,'Entrega o recibe':v.receiver,'Referencia o vale':v.number,Ubicación:v.level+' · '+v.zone,Concepto:v.voided?'Anulación':m.amount<0?'Devolución':'Entrega',valeId:voucher.id}))
 }
 return output
}
async function commit72(old,x,attachments,reason){
 const now=Date.now()
 return new Promise((resolve,reject)=>{
 const tx=db.transaction(STORE_NAME,'readwrite'),store=tx.objectStore(STORE_NAME)
 const req=store.getAll()
 let failure,saved
 tx.oncomplete=()=>resolve(saved)
 tx.onabort=()=>reject(failure||tx.error||Error('No se pudo guardar el vale'))
 req.onsuccess=()=>{
 try{
 const source=req.result
 if(old&&source.find(r=>r.id===old.id)?.payload!==old.payload)throw Error('Este vale cambió en otra pestaña. Volvé a abrirlo.')
 const v={...x,number:old?bookData(old).number:nextCode(source),created:old?bookData(old).created:now}
 const log=[formatDateTime(now),localStorage.supervisor||v.issuer||'Local',reason,code72(v),v.receiver,v.requester,v.issuer,v.activity,v.notes,v.lines.map(m=>m.name+' ('+m.unit+') '+m.req+'/'+m.out+'/'+m.back).join(', '),attachments.map(a=>a.title).join(', ')].filter(Boolean).join(' · ')
 v.log=[...(v.log||[]),log]
 saved=bookRow('vale',old?.date||getTodayKey(),v,old)
 const movements=movementRows(saved,old,source)
 for(const m of movements)store.add(m)
 for(const a of attachments)store.add({...bookRow('proof',getTodayKey(),{valeId:saved.id,title:a.title,number:v.number}),blob:a.blob})
 store.put(saved)
 }catch(e){failure=e;tx.abort()}
 }
 })
}
function signature72(form){
 const d=el('details',form);el('summary',d,'Firma en pantalla · Opcional')
 el('p',d,'Firma de quien recibe. Revisá las cantidades antes de firmar.')
 const c=el('canvas',d,'','sign72');c.width=900;c.height=360
 const ctx=c.getContext('2d');let started=false,signed=false
 function clear(){ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);signed=false}
 clear()
 const pos=e=>{const rect=c.getBoundingClientRect();return [(e.clientX-rect.x)*900/rect.width,(e.clientY-rect.y)*360/rect.height]}
 c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);started=true;ctx.beginPath();ctx.moveTo(...pos(e))}
 c.onpointermove=e=>{if(!started)return;ctx.lineWidth=4;ctx.strokeStyle='#16243d';ctx.lineCap='round';ctx.lineTo(...pos(e));ctx.stroke();signed=dirty=true}
 c.onpointerup=c.onpointercancel=()=>started=false
 button(d,'Limpiar firma',clear)
 return async()=>signed?new Promise(res=>c.toBlob(res,'image/jpeg',.92)):null
}
function attach72(form,quick,fields){
 const inputs=[]
 const attach=(title,required=false)=>{
 const group=el('div',form,'','attach72')
 el('label',group,title+(required?' *':''))
 const n=el('input',group);n.type='file';n.accept='image/*';n.hidden=true
 const actions=el('div',group,'','row')
 button(actions,'Tomar foto',()=>{n.setAttribute('capture','environment');n.click()},'done')
 button(actions,'Galería',()=>{n.removeAttribute('capture');n.click()})
 const thumb=el('img',group,'','thumb72');thumb.hidden=true;thumb.alt=title
 const clear=button(group,'Quitar foto',()=>{n.value='';thumb.hidden=clear.hidden=true;thumb.removeAttribute('src')})
 clear.hidden=true
 n.onchange=()=>{thumb.hidden=clear.hidden=!n.files.length;if(n.files.length)thumb.src=url(n.files[0])}
 if(fields&&title==='Hoja firmada')button(group,'Leer vale · LUX AI',()=>{if(!n.files.length)return alert('Tomá o seleccioná la foto de la hoja firmada.');voucher10(n.files[0],fields)},'wide')
 inputs.push([title,n])
 }
 attach('Hoja firmada',quick)
 const opt=el('details',form);el('summary',opt,'Otras evidencias')
 form=opt;attach('Solicitud escrita');attach('Material entregado')
 return async()=>{
 const result=[]
 for(const [title,n] of inputs)if(n.files.length){
 const img=await loadImageFromFile(n.files[0]);result.push({title,blob:await processImageSource(img,{stamp:false,paper:title!=='Material entregado'})})
 }
 return result
 }
}
function voucherForm(old,mode='detail',copy){
 if(!canLeave())return
 clean();const root=$('work');root.replaceChildren();window.scrollTo(0,0)
 const quick=mode==='quick',back=mode==='return',v=old?bookData(old):copy?bookData(copy):{}
 const frozen=!!old,posted=frozen&&v.lines.some(m=>m.out>0)
 button(root,'‹ Vales',()=>openWork('vale'))
 el('h1',root,back?'Devolución de materiales':quick?'Registro rápido':old?v.number:'Vale detallado')
 el('p',root,back?'Ingresá solo las cantidades que regresan a bodega.':quick?'Fotografiá la hoja firmada. Completá las cantidades después para descontar el inventario.':posted?'La entrega adicional se suma a lo ya registrado.':'Ingresá las cantidades de esta entrega. Usá cero para registrar solo una solicitud.')
 const form=el('form',root,'','bookform');form.oninput=form.onchange=()=>dirty=true
 const area=el('div',form,'','filters')
 const level=field(area,'Ubicación',FOLDERS.map(f=>f.label),v.level||folder().label,true)
 const zone=field(area,'Zona',[],null,true)
 const zones=()=>{
 const loc=FOLDERS.find(f=>f.label===level.value)
 const values=loc.category==='niveles'?[...apt,pass,ce]:loc.category==='otros'?['General']:[park,ce]
 zone.replaceChildren(...values.map(s=>new Option(s===pass?'Pasillo':s===ce?'C. eléctrico':s===park?'Parqueo':s,s)))
 if(values.includes(v.zone))zone.value=v.zone
 else if(!copy&&values.includes(currentSubzona))zone.value=currentSubzona
 }
 zones();level.onchange=zones
 const team=field(form,'Subcontrato',teams,v.team||currentTeam,true)
 const receiver=field(form,'Recibe','text',copy?'':v.receiver||'',true)
 if(frozen)for(const n of [level,zone,team,receiver])n.disabled=true
 if(copy)el('p',form,'Copia sin firmas ni fotos. Verificá el apartamento y las cantidades antes de confirmar.')
 const more=quick?el('details',form):form
 if(quick)el('summary',more,'Datos adicionales')
 const requester=field(more,'Solicitante','text',copy?'':v.requester||'')
 const issuer=field(more,'Entrega','text',v.issuer||localStorage.supervisor||'')
 const activity=field(more,'Actividad','text',v.activity||task())
 const notes=field(more,'Observaciones','area',copy?'':v.notes||'')
 const lines=[];let append
 if(!quick){
 const dl=el('datalist',form);dl.id='catalog72'
 for(const name of catalogNames())dl.append(new Option(name,name))
 const list=el('div',form)
 function line(m={},locked=false){
 const box=el('article',list)
 const name=field(box,'Material','text',m.name||'',true);name.setAttribute('list','catalog72')
 const unit=field(box,'Unidad',units72,m.unit||'unidades')
 const balance=el('p',box)
 function stockInfo(adjust){
 const stock=stockSummary().filter(s=>norm72(s.name)===norm72(name.value))
 if(adjust)unit.value=catalogUnit(name.value)||stock[0]?.unit||(name.value.startsWith('THHN')?'m':'unidades')
 const free=stock.find(s=>s.unit===unit.value)?.balance||0
 balance.textContent='En bodega · '+free+' '+unit.value
 }
 name.onchange=()=>stockInfo(true);unit.onchange=()=>stockInfo(false);stockInfo(false)
 if(locked)el('small',box,'Entregado '+m.out+' · Devuelto '+m.back+' · Pendiente '+pending72(m))
 const g=el('div',box,'','filters')
 const req=field(g,'Solicitado','number',m.req||'',true);req.step=req.min='0.001'
 const qty=field(g,back?'Devolver':locked?'Adicional':'Entregar','number',0,true);qty.step='0.001'
 if(locked){name.disabled=unit.disabled=req.disabled=true;qty.max=back?zero72(m):pending72(m)}
 else req.oninput=()=>qty.max=req.value
 const item={box,name,unit,req,qty,base:locked?m:null};lines.push(item)
 if(!locked)button(box,'Quitar material',()=>{lines.splice(lines.indexOf(item),1);box.remove();dirty=true})
 }
 append=items=>{
 for(const m of items){
 if(lines.some(l=>norm72(l.name.value)===norm72(m.name)&&l.unit.value===m.unit))continue
 const empty=lines.findIndex(l=>!l.name.value&&!l.req.value&&!Number(l.qty.value))
 if(empty>=0)lines.splice(empty,1)[0].box.remove()
 line(m)
 }
 }
 if(v.lines?.length)for(const m of v.lines)line(m,posted)
 else line()
 if(!posted)button(form,'+ Agregar material',()=>{line();dirty=true},'wide')
 }
 const photos=attach72(form,quick,frozen?null:{level,zone,team,receiver,requester,notes,zones,append}),sign=signature72(form)
 const submit=el('button',form,back?'Confirmar devolución':quick?'Guardar hoja firmada':'Revisar y guardar','wide gold')
 form.onsubmit=async e=>{
 e.preventDefault();if(submit.disabled||!db)return
 submit.disabled=true
 try{
 const items=lines.map(({name,unit,req,qty,base})=>({name:name.value.trim(),unit:unit.value,req:+req.value,out:round72((base?.out||0)+(back?0:+qty.value)),back:round72((base?.back||0)+(back?+qty.value:0))}))
 if(!quick&&(!items.length||items.some(m=>!m.name)||new Set(items.map(key72)).size!==items.length))throw Error('Agregá materiales sin repetir el nombre y la unidad.')
 if(!receiver.value.trim())throw Error('Indicá quién recibe.')
 const delta=sum(lines.map(l=>l.qty.value))
 if(posted&&!delta)throw Error('Indicá una cantidad para registrar el movimiento.')
 const x={level:level.value,zone:zone.value,team:team.value,receiver:receiver.value.trim(),requester:requester.value.trim()||receiver.value.trim(),issuer:issuer.value.trim(),activity:activity.value.trim(),notes:notes.value.trim(),lines:items,log:old?v.log:[]}
 if(!validVale({...x,number:''}))throw Error('Revisá las cantidades ingresadas.')
 const msg=lines.filter(l=>+l.qty.value).map(l=>l.name.value+' · '+l.qty.value+' '+l.unit.value).join('\n')
 if(!quick&&!confirm([x.level+' · '+x.zone+' · '+x.team,delta?(back?'Ingresará a bodega':'Saldrá de bodega'):'Solicitud sin salida de bodega',msg,'¿Confirmar?'].filter(Boolean).join('\n')))return
 if(quick&&!form.querySelector('.attach72 input').files.length)throw Error('Agregá la foto de la hoja firmada.')
 const attachments=await photos(),signature=await sign()
 if(signature)attachments.push({title:'Firma de recepción',blob:signature})
 const r=await commit72(old,x,attachments,quick?'Hoja recibida':back?'Devolución':delta?'Entrega confirmada':'Solicitud')
 dirty=false;await refreshUI();openReceipt(r);showToast(bookData(r).number+' guardado')
 }catch(err){alert(err?.message||'No se pudo guardar el vale. Revisá las imágenes y el espacio disponible.')}finally{submit.disabled=false}
 }
}

function short72(v){return [v.level,v.zone,v.team].join(' · ')}
function breakdown72(rows){
 const totals=new Map()
 for(const r of rows){
 const v=bookData(r);if(v.voided)continue
 for(const m of v.lines){
 const k=[v.level,v.zone,key72(m)].join('|')
 const x=totals.get(k)||{Ubicación:v.level,Zona:v.zone,Material:m.name,Unidad:m.unit,Solicitado:0,Entregado:0,Devuelto:0,Neto:0,Pendiente:0}
 for(const [n,q] of [['Solicitado',m.req],['Entregado',m.out],['Devuelto',m.back],['Neto',zero72(m)],['Pendiente',pending72(m)]])x[n]=round72(x[n]+q)
 totals.set(k,x)
 }}
 return [...totals.values()].sort((a,b)=>a.Material.localeCompare(b.Material)||a.Ubicación.localeCompare(b.Ubicación,'es',{numeric:true})||a.Zona.localeCompare(b.Zona))
}
function valeSheets(tables,rows){
 const head=[],items=[],history=[]
 for(const r of rows){
 const v=bookData(r)
 head.push({Vale:v.number,Fecha:formatDateTime(v.created),Estado:code72(v),Nivel:v.level,Zona:v.zone,Subcontrato:v.team,Recibe:v.receiver,Solicita:v.requester,Entrega:v.issuer,Actividad:v.activity,Observaciones:v.notes,Anulación:v.voided||''})
 for(const m of v.lines)items.push({Vale:v.number,Estado:code72(v),Nivel:v.level,Zona:v.zone,Material:m.name,Unidad:m.unit,Solicitado:m.req,Entregado:m.out,Devuelto:m.back,Neto:v.voided?0:zero72(m),Pendiente:v.voided?0:pending72(m)})
 for(const log of v.log)history.push({Vale:v.number,Movimiento:log})
 }
 tables.push(['Vales',head])
 if(items.length)tables.push(['Detalle de vales',items])
 const totals=breakdown72(rows)
 if(totals.length)tables.push(['Por apartamento',totals])
 if(history.length)tables.push(['Historial de vales',history])
}
function receipt(parent,r,print=false){
 const v=bookData(r),panel=el('article',parent,'','receipt72')
 el('small',panel,'VALE DE MATERIALES · '+formatDateTime(v.created))
 el('h2',panel,v.number)
 el('span',panel,code72(v),'badge '+tone72(v))
 el('h2',panel,short72(v))
 for(const [title,value] of [['Solicita',v.requester],['Entrega',v.issuer],['Recibe',v.receiver],['Actividad',v.activity],['Observaciones',v.notes],['Anulación',v.voided]])if(value)el('p',panel,title+' · '+value)
 if(!v.lines.length)el('p',panel,'Hoja sin detalle digitado. Sin movimiento de inventario.')
 if(v.lines.length){
 const table=el('table',panel);const tr=el('tr',table)
 for(const h of ['Material','Sol.','Entr.','Dev.','Pend.'])el('th',tr,h)
 for(const m of v.lines){
 const row=el('tr',table);for(const val of [m.name+' ('+m.unit+')',m.req,m.out,m.back,v.voided?'—':pending72(m)])el('td',row,val)
 }
 el('small',panel,'Solicitado · Entregado · Devuelto · Pendiente')
 }
 const proof=byType('proof').filter(a=>bookData(a).valeId===r.id)
 for(const p of proof){
 const box=el('div',panel,'','proof72');el('small',box,bookData(p).title+' · '+formatDateTime(p.timestamp))
 const img=el('img',box);img.src=url(p.blob);img.alt=bookData(p).title
 if(!print)button(box,'Ver original guardado',()=>{const root=$('choices');root.replaceChildren();$('caption').textContent=img.alt;el('img',root).src=img.src;const a=el('a',root,'Descargar foto','btn');a.href=img.src;a.download=v.number+'_'+p.timestamp+'.jpg';$('sheet').showModal()})
 }
 const history=print?panel:el('details',panel)
 el(print?'h2':'summary',history,'Historial')
 el('small',history,'Cantidades en orden solicitado / entregado / devuelto')
 for(const line of v.log)el('p',history,line)
}
function openReceipt(r){
 if(!canLeave())return
 const v=bookData(r),root=$('work');root.replaceChildren();window.scrollTo(0,0)
 const top=el('div',root,'','row')
 button(top,'‹ Vales',()=>openWork('vale'));button(top,'Imprimir / PDF',()=>printBooks([r]))
 if(!v.voided&&(!v.lines.length||v.lines.some(m=>pending72(m)>0)))button(root,v.lines.some(m=>m.out)?'Completar entrega':'Detallar y confirmar',()=>voucherForm(r),'gold wide')
 const actions=el('div',root,'','row')
 button(actions,'Duplicar',()=>voucherForm(null,'detail',r))
 if(!v.voided&&v.lines.some(m=>zero72(m)>0))button(actions,'Devolver',()=>voucherForm(r,'return'))
 receipt(root,r)
 if(!v.voided)button(root,'Anular vale',async()=>{
 const reason=prompt('Motivo de anulación de '+v.number)?.trim()
 if(!reason||!confirm('¿Anular '+v.number+'? Se reintegrará el saldo entregado a bodega. El historial se conserva.'))return
 try{const saved=await commit72(r,{...v,voided:reason},[],'Anulado · '+reason);await refreshUI();openReceipt(saved)}catch(e){alert(e.message)}
 },'btn-danger')
}
function vouchers(root,top){
 el('h1',root,'Vales de materiales')
 const actions=el('div',root,'','row')
 button(actions,'Hoja firmada',()=>voucherForm(null,'quick'),'gold')
 button(actions,'Vale detallado',()=>voucherForm(null))
 el('p',root,'La hoja firmada guarda la foto sin descontar inventario. Confirmá las cantidades una sola vez desde el vale.')
 menu(root,['stock','catalog'])
 const search=el('input',root);search.type='search';search.placeholder='Vale, persona, actividad o material'
 const extra=el('details',root);el('summary',extra,'Filtrar por ubicación, estado y fecha');const filters=el('div',extra,'','filters')
 const level=field(filters,'Ubicación',['Todas',...FOLDERS.map(f=>f.label)])
 const zone=field(filters,'Zona',['Todas',...apt,pass,ce,park,'General'])
 const team=field(filters,'Subcontrato',['Todos',...teams])
 const state=field(filters,'Estado',['Todos','Por detallar','Solicitado','Entrega parcial','Entregado','Devuelto','Anulado'])
 const start=field(filters,'Desde','date'),end=field(filters,'Hasta','date')
 button(extra,'Limpiar filtros',()=>{for(const n of filters.querySelectorAll('select'))n.selectedIndex=0;start.value=end.value=search.value='';draw()});const output=el('div',root),rows=byType('vale')
 let filtered=[]
 button(top,'Excel',()=>excel([],filtered))
 function draw(){
 output.replaceChildren()
 filtered=rows.filter(r=>{
 const v=bookData(r)
 return (!level.selectedIndex||v.level===level.value)&&(!zone.selectedIndex||v.zone===zone.value)&&(!team.selectedIndex||v.team===team.value)&&(!state.selectedIndex||code72(v)===state.value)&&(!start.value||r.date>=start.value)&&(!end.value||r.date<=end.value)&&norm72([v.number,v.receiver,v.issuer,v.requester,v.activity,...v.lines.map(m=>m.name)].join(' ')).includes(norm72(search.value))
 })
 const totals=breakdown72(filtered)
 if(totals.length){
 const summary=el('details',output);el('summary',summary,'Consumo por apartamento')
 el('small',summary,'Neto entregado menos devoluciones. Se excluyen anulados y hojas sin detalle.')
 for(const x of totals){
 const a=el('div',summary,'','summary72')
 el('strong',a,x.Material+' · '+x.Neto+' '+x.Unidad)
 el('small',a,x.Ubicación+' · '+x.Zona+' · Pendiente '+x.Pendiente+' '+x.Unidad)
 }}
 el('h2',output,filtered.length+' vales')
 for(const r of filtered){
 const v=bookData(r),b=button(output,'',()=>openReceipt(r),'wide item72')
 el('span',b,code72(v),'badge '+tone72(v));el('strong',b,v.number);el('small',b,short72(v));el('small',b,r.date+' · '+v.receiver)
 }
 }
 filters.onchange=search.oninput=draw;draw()
}
render()
initDB().then(async()=>{await refreshUI();route8();await storage();await checkAutoZip5PM()}).catch(e=>alert('Revisá el almacenamiento local. '+e.message))
