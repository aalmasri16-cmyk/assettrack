'use strict';
// Optional spreadsheet library, loaded only when an administrator uses Excel.
const IMPORT_LIMIT=500, IMPORT_BYTES=5*1024*1024;
const SHEETJS_URL='https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
const assetHeaders=['asset_tag','serial_number','category','brand','model','status','employee_email','location','purchase_date','notes'];
const requiredHeaders=assetHeaders.slice(0,5);
const importStates=['Available','Assigned','Maintenance','Damaged'];
let sheetLoader=null, importToken=0, importRows=[], importRunning=false, importChanged=false;
function sheetJS(){
  if(window.XLSX)return Promise.resolve(window.XLSX);
  if(sheetLoader)return sheetLoader;
  sheetLoader=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=SHEETJS_URL;script.async=true;script.referrerPolicy='no-referrer';
    const timer=setTimeout(()=>{script.remove();reject(new Error('Excel library timed out. Check internet and retry.'))},20000);
    script.onload=()=>{clearTimeout(timer);window.XLSX?resolve(window.XLSX):reject(new Error('Excel library did not initialize.'))};
    script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error('Excel library unavailable. Check internet and retry.'))};
    document.head.append(script);
  }).catch(e=>{sheetLoader=null;throw e});
  return sheetLoader;
}
const clean=v=>String(v??'').trim();
const lower=v=>clean(v).toLowerCase();
const headKey=v=>lower(v).replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
function validISODate(v){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000'))return false;
  const dt=new Date(v+'T00:00:00Z');
  return !Number.isNaN(dt.getTime())&&dt.toISOString().slice(0,10)===v;
}
// Pure validation: no network writes. Rows with any issue are excluded.
function validateImport(matrix,assets,employees){
  if(!Array.isArray(matrix)||matrix.length<2)throw new Error('The worksheet is empty. Put headers in row 1.');
  if(matrix.length-1>IMPORT_LIMIT)throw new Error('Maximum 500 data rows per import.');
  const aliases={asset_tag:'asset_tag',serial_number:'serial_number',serial:'serial_number',category:'category',brand:'brand',model:'model',status:'status',assigned_employee_email:'employee_email',employee_email:'employee_email',location:'location',purchase_date:'purchase_date',notes:'notes'};
  const header=matrix[0].map(v=>aliases[headKey(v)]||null);
  const recognized=header.filter(Boolean);
  if(new Set(recognized).size!==recognized.length)throw new Error('Duplicate column headers. Use the Excel template.');
  const missing=requiredHeaders.filter(k=>!recognized.includes(k));
  if(missing.length)throw new Error('Required columns missing: '+missing.join(', '));
  const tags=new Set(assets.map(a=>lower(a.asset_tag))),serials=new Set(assets.map(a=>lower(a.serial_number)));
  const staff=new Map(employees.map(e=>[lower(e.email),e.id]));
  const entries=[];
  matrix.slice(1).forEach((line,index)=>{
    if(!line.some(v=>clean(v)))return;
    const raw={};header.forEach((k,i)=>{if(k)raw[k]=clean(line[i])});
    const errors=[];
    for(const k of requiredHeaders)if(!raw[k])errors.push(k+' is required');
    const status=importStates.find(s=>lower(s)===lower(raw.status||'Available'));
    if(!status)errors.push('Invalid status');
    const email=lower(raw.employee_email);
    const employee=email?staff.get(email):null;
    if(email&&employee==null)errors.push('Employee email not found');
    if(status==='Assigned'&&employee==null)errors.push('Assigned status requires an employee email');
    if(status==='Available'&&email)errors.push('Available assets must be unassigned');
    if(raw.purchase_date&&!validISODate(raw.purchase_date))errors.push('Purchase date must be valid YYYY-MM-DD');
    if(raw.asset_tag&&tags.has(lower(raw.asset_tag)))errors.push('Asset tag already exists');
    if(raw.serial_number&&serials.has(lower(raw.serial_number)))errors.push('Serial number already exists');
    const body={asset_tag:raw.asset_tag,serial_number:raw.serial_number,category:raw.category,brand:raw.brand,model:raw.model,status:status||null,employee_id:employee??null,location:raw.location||null,purchase_date:raw.purchase_date||null,notes:raw.notes||null};
    entries.push({row:index+2,body,errors,state:'pending'});
  });
  if(!entries.length)throw new Error('No asset data rows found.');
  const tc=new Map(),sc=new Map();
  for(const {body} of entries){const a=lower(body.asset_tag),s=lower(body.serial_number);if(a)tc.set(a,(tc.get(a)||0)+1);if(s)sc.set(s,(sc.get(s)||0)+1)}
  for(const r of entries){if(tc.get(lower(r.body.asset_tag))>1)r.errors.push('Duplicate asset tag in file');if(sc.get(lower(r.body.serial_number))>1)r.errors.push('Duplicate serial number in file');r.state=r.errors.length?'rejected':'valid'}
  return entries;
}
function transferButton(label,handler,primary=false){
  const b=element('button',label,primary?'primary':'secondary');b.type='button';
  b.onclick=async()=>{if(!admin())return;b.disabled=true;try{await handler()}catch(e){if(profile)message('notice',fail(e),true)}finally{b.disabled=false}};
  return b;
}
function addTransferButtons(toolbar,kind,getRows){
  const tools=element('div',null,'transfer-tools');
  if(kind==='assets')tools.append(transferButton('Import Excel',()=>openImport(),true));
  tools.append(transferButton('Export Excel',()=>exportExcel(kind,getRows().slice())),transferButton('Export PDF',()=>exportPDF(kind,getRows().slice())));
  toolbar.append(tools);
}
function importUI(){
  const close=()=>closeImport();
  $('import-close').onclick=close;$('import-cancel').onclick=close;
  $('import-dialog').oncancel=e=>{e.preventDefault();close()};
  $('import-file').onchange=()=>previewImport();
  $('import-confirm').onclick=()=>executeImport();
  $('import-template').onclick=async()=>{if(!admin())return;try{await downloadTemplate()}catch(e){message('import-message',fail(e),true)}};
}
function invalidateImport(){
  ++importToken;importRows=[];importRunning=false;importChanged=false;
  const dialog=$('import-dialog');if(dialog?.open)dialog.close();
  if($('import-file'))$('import-file').value='';
  $('import-preview')?.replaceChildren();
}
function openImport(){
  if(!admin()||page!=='assets'||busy||importRunning)return;
  invalidateImport();importUI();$('import-file').disabled=false;
  $('import-confirm').disabled=true;$('import-confirm').textContent='Import valid rows';
  $('import-close').disabled=false;$('import-cancel').disabled=false;
  message('import-message');$('import-dialog').showModal();
}
function closeImport(){
  if(importRunning)return;
  const changed=importChanged;invalidateImport();
  if(changed&&profile&&page==='assets')load('Import finished. Inventory refreshed.');
}
function renderImport(){
  const rows=importRows,valid=rows.filter(r=>r.state==='valid').length;
  const table=element('table');const hdr=element('thead');const tr=element('tr');
  ['Row','Asset tag','Serial number','Status','Result'].forEach(s=>tr.append(element('th',s)));hdr.append(tr);table.append(hdr);
  const tbody=element('tbody');
  for(const r of rows){
    const line=element('tr');
    for(const v of [r.row,r.body.asset_tag,r.body.serial_number,r.body.status])line.append(element('td',display(v)));
    const td=element('td');const labels={valid:'Ready',rejected:'Rejected',added:'Added',failed:'Failed',unknown:'Check database',pending:'Pending'};
    td.append(element('span',labels[r.state]||r.state,'badge import-'+r.state));if(r.errors.length)td.append(element('p',r.errors.join('; '),'small'));
    line.append(td);tbody.append(line);
  }
  table.append(tbody);$('import-preview').replaceChildren(table);
  $('import-confirm').disabled=importRunning||!valid;
  $('import-confirm').textContent=valid?'Import '+valid+' valid row'+(valid===1?'':'s'):'No valid rows to import';
}
async function previewImport(){
  if(!admin()||importRunning)return;
  const token=++importToken;const file=$('import-file').files[0];
  importRows=[];$('import-preview').replaceChildren();$('import-confirm').disabled=true;message('import-message');
  if(!file)return;
  try{
    if(!/\.(xlsx|xls|csv)$/i.test(file.name))throw new Error('Choose an XLSX, XLS or CSV file.');
    if(!file.size||file.size>IMPORT_BYTES)throw new Error('Select a non-empty file no larger than 5 MB.');
    message('import-message','Reading file and checking current inventory…');
    const [X,assets,employees,buffer]=await Promise.all([sheetJS(),getAssets(),readTable('employees'),file.arrayBuffer()]);
    if(token!==importToken||!admin())return;
    const wb=X.read(buffer,{type:'array',sheetRows:IMPORT_LIMIT+2,cellFormula:true,cellDates:false,dateNF:'yyyy-mm-dd',raw:true});
    const ws=wb.Sheets[wb.SheetNames[0]];
    if(!ws||!ws['!ref'])throw new Error('The first worksheet is empty.');
    const range=X.utils.decode_range(ws['!fullref']||ws['!ref']);
    if(range.e.r>=IMPORT_LIMIT+1)throw new Error('Maximum 500 data rows per import.');
    if(range.e.c>=50)throw new Error('Maximum 50 spreadsheet columns. Use the template.');
    if(Object.keys(ws).some(k=>!k.startsWith('!')&&(ws[k]?.f||ws[k]?.F)))throw new Error('Formulas are not supported. Paste values into the template first.');
    const matrix=X.utils.sheet_to_json(ws,{header:1,raw:false,defval:'',blankrows:true,dateNF:'yyyy-mm-dd',range:0});
    importRows=validateImport(matrix,assets,employees);renderImport();
    const valid=importRows.filter(r=>r.state==='valid').length;
    message('import-message',valid+' valid, '+(importRows.length-valid)+' rejected. Only valid rows will be created.',!valid);
  }catch(e){if(token===importToken)message('import-message',fail(e),true)}
}
async function executeImport(){
  if(!admin()||importRunning||!$('import-dialog').open)return;
  const pending=importRows.filter(r=>r.state==='valid');if(!pending.length)return;
  if(!confirm('Create '+pending.length+' new asset(s)? Rejected rows will be skipped. Existing records will not be changed.'))return;
  const token=importToken;importRunning=true;
  for(const id of ['import-file','import-close','import-cancel','import-confirm','import-template'])$(id).disabled=true;
  let added=0,unknown=0;
  try{
    // One existing, authorized POST per row. No privileged credentials or bulk bypass.
    for(const r of pending){
      if(token!==importToken||!admin())return;
      message('import-message','Importing '+(added+unknown+1)+' of '+pending.length+'…');
      try{await API('POST',null,r.body);r.state='added';added++;importChanged=true}
      catch(e){r.state='unknown';r.errors=[fail(e),'Check Asset Tag in inventory before retrying.'];unknown++;importChanged=true}
      if(token!==importToken||!admin())return;
      renderImport();
    }
    message('import-message',added+' created; '+unknown+' require verification. '+importRows.filter(r=>r.state==='rejected').length+' skipped. Close to refresh inventory.',unknown>0);
  }finally{
    if(token===importToken){importRunning=false;$('import-file').disabled=false;$('import-close').disabled=false;$('import-cancel').disabled=false;$('import-template').disabled=false;renderImport()}
  }
}
function createWorkbook(X,headers,rows,sheetName,filename){
  const ws=X.utils.aoa_to_sheet([headers,...rows.map(row=>row.map(v=>v==null?'':String(v)))]);
  // Force strings, including any leading = or +. Never create a formula cell.
  ws['!cols']=headers.map(h=>({wch:Math.max(13,Math.min(29,String(h).length+3))}));
  const wb=X.utils.book_new();X.utils.book_append_sheet(wb,ws,sheetName);X.writeFile(wb,filename,{compression:true});
}
async function downloadTemplate(){
  const X=await sheetJS();if(!admin()||!$('import-dialog').open)return;
  createWorkbook(X,assetHeaders,[['IT-DEMO-NEW-01','DEMO-SERIAL-NEW-01','Laptop','HP','ProBook','Available','','Gaza Office','2026-12-01','Example row — replace before import']],'Assets','AssetTrack_Import_Template.xlsx');
}
function reportData(kind,rows){
  if(kind==='assets'){
    const employeeEmail=id=>data.employees.find(e=>String(e.id)===String(id))?.email||'';
    return {headers:assetHeaders,rows:rows.map(r=>[r.asset_tag,r.serial_number,r.category,r.brand,r.model,r.status,employeeEmail(r.employee_id),r.location,r.purchase_date,r.notes])};
  }
  return {headers:cols[kind].map(([h])=>h),rows:rows.map(r=>cols[kind].map(([,f])=>{const v=f(r);return v instanceof Node?v.textContent:display(v)}))};
}
function reportDate(){return new Date().toISOString().slice(0,10)}
async function exportExcel(kind,rows){
  if(!admin()||!rows.length)throw new Error('No authorized records to export.');
  const report=reportData(kind,rows);
  const owner=profile?.id;
  const X=await sheetJS();if(!admin()||page!==kind||profile?.id!==owner)return;
  createWorkbook(X,report.headers,report.rows,kind==='assets'?'Assets':titles[kind][0],'AssetTrack_'+kind+'_'+reportDate()+'.xlsx');
}
function exportPDF(kind,rows){
  if(!admin()||!rows.length)throw new Error('No authorized records to export.');
  // Native browser print-to-PDF supports Unicode text, including Arabic, without a PDF library.
  const win=window.open('','_blank');
  if(!win)throw new Error('Allow pop-ups for this site to open the PDF report.');
  win.opener=null;
  const doc=win.document;doc.title='AssetTrack_'+kind+'_'+reportDate();
  const css=doc.createElement('style');
  css.textContent='@page{size:A4 landscape;margin:13mm}*{box-sizing:border-box}body{font:13px/1.45 Arial,sans-serif;margin:24px;color:#142236;background:white}h1{font-size:26px;margin:0;color:#146d66}h2{font-size:18px;margin:6px 0}p{margin:8px 0}table{border-collapse:collapse;width:100%;table-layout:auto;margin-top:18px}th,td{border:1px solid #cad4dd;text-align:left;padding:6px;overflow-wrap:anywhere;vertical-align:top}th{background:#e7eeef;color:#142236}tr:nth-child(even){background:#f6f8fa}thead{display:table-header-group}tr{break-inside:avoid}button{padding:10px 18px;background:#146d66;color:white;border:0;border-radius:6px;cursor:pointer}.toolbar{display:flex;align-items:center;gap:12px;margin-bottom:18px}@media print{.toolbar{display:none}body{margin:0;font-size:10px}h1{font-size:22px}th,td{padding:4px}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}';
  doc.head.append(css);
  const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=String(text);return n};
  const toolbar=el('div');toolbar.className='toolbar';const button=el('button','Print / Save as PDF');
  button.onclick=()=>win.print();toolbar.append(button,el('span','Choose “Save as PDF” in the print dialog.'));doc.body.append(toolbar);
  doc.body.append(el('h1','AssetTrack'),el('h2',titles[kind][0]+' Report'),el('p','Generated: '+new Date().toLocaleString()+' | Records: '+rows.length+' | Current search/filter results'));
  const table=el('table'),thead=el('thead'),hr=el('tr');
  // Print the same columns visible in the application, without write actions.
  for(const [h] of cols[kind])hr.append(el('th',h));thead.append(hr);table.append(thead);
  const tb=el('tbody');
  for(const r of rows){const tr=el('tr');for(const [,f] of cols[kind]){const v=f(r);tr.append(el('td',v instanceof Node?v.textContent:display(v)))}tb.append(tr)}
  table.append(tb);doc.body.append(table);
  win.focus();
}
