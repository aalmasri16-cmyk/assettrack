'use strict';
const $ = id => document.getElementById(id);
const cfg = window.ASSETTRACK_CONFIG || {};
let db, profile, page='dashboard', busy=false, generation=0, editing=null, saving=false;
let data={assets:[],employees:[],maintenance:[],audit:[]};
const admin=()=>profile?.role==='admin';
const titles={dashboard:['Dashboard','Overview of your IT inventory and equipment condition.'],assets:['IT Assets','Manage equipment, locations and staff assignments.'],employees:['Employees','Manage staff records used for asset assignments.'],maintenance:['Maintenance','Track equipment issues and repair status.'],audit:['Audit Log','Review database activity recorded by the audit triggers.']};
const statuses=['Available','Assigned','Maintenance','Damaged'];
const repairStatuses=['Open','In Progress','Resolved'];
function element(tag,value,cls){
  const n=document.createElement(tag); if(value!==undefined && value!==null)n.textContent=String(value); if(cls)n.className=cls; return n;
}
function message(id,txt='',error=false){const n=$(id);n.textContent=txt;n.hidden=!txt;n.classList.toggle('error',error)}
function fail(err){return err?.message||String(err)}
function validConfig(){return /^https:\/\/.+\.supabase\.co\/?$/.test(cfg.SUPABASE_URL||'') && (cfg.SUPABASE_KEY||'').startsWith('sb_publishable_') && cfg.ASSETS_API_URL===cfg.SUPABASE_URL.replace(/\/$/,'')+'/functions/v1/assets-api'}
function resetData(){data={assets:[],employees:[],maintenance:[],audit:[]}}
async function API(method='GET',id=null,body=null){
  const result=await db.auth.getSession();
  if(result.error)throw result.error;
  const token=result.data.session?.access_token;
  if(!token)throw new Error('Session expired. Please sign in again.');
  const endpoint=new URL(cfg.ASSETS_API_URL);
  if(id!==null)endpoint.searchParams.set('id',String(id));
  const res=await fetch(endpoint,{
    method,headers:{apikey:cfg.SUPABASE_KEY,Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})
  });
  const raw=await res.text(); let payload;
  try{payload=raw?JSON.parse(raw):null}catch{payload=null}
  if(!res.ok)throw new Error(payload?.error?.message||payload?.error||payload?.message||'Assets API error (HTTP '+res.status+')');
  return payload;
}
async function readTable(table,order='id'){
  const r=await db.from(table).select('*').order(order,{ascending:table!=='audit_logs'});
  if(r.error)throw r.error; return r.data||[];
}
async function getAssets(){
  const payload=await API();
  const rows=Array.isArray(payload)?payload:payload?.data??payload?.assets;
  if(!Array.isArray(rows))throw new Error('Unexpected response from assets-api. Check function output.');
  return rows;
}
async function establish(session){
  const ticket=++generation;
  if(!session){showLogin();return}
  const auth=await db.auth.getUser();
  if(auth.error||!auth.data.user)throw new Error('Unable to verify your session. Sign in again.');
  const r=await db.from('profiles').select('id,full_name,role').eq('id',auth.data.user.id).single();
  if(ticket!==generation)return;
  if(r.error||!['admin','viewer'].includes(r.data?.role))throw new Error('No valid AssetTrack profile. Check the profiles table in Supabase.');
  profile=r.data;
  $('user-name').textContent=profile.full_name||auth.data.user.email;
  $('user-role').textContent=profile.role;
  $('audit-nav').hidden=!admin();
  $('login').hidden=true;$('workspace').hidden=false;
  page='dashboard'; await load();
}
function showLogin(){
  ++generation;profile=null;resetData();busy=false;
  $('workspace').hidden=true;$('login').hidden=false;$('view').replaceChildren();
  $('password').value='';$('login-button').disabled=false;
  $('refresh').disabled=false;$('add').disabled=false;
  if($('editor').open)$('editor').close();
  invalidateImport();
}
async function boot(){
  if(!validConfig()){message('login-error','Setup required: paste your sb_publishable_ key into config.js.',true);$('login-button').disabled=true;return}
  if(!window.supabase){message('login-error','Supabase library could not load. Check internet and reload.');$('login-button').disabled=true;return}
  try{
    db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_KEY,{auth:{storage:window.sessionStorage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
    db.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')showLogin()});
    const r=await db.auth.getSession();if(r.error)throw r.error;
    if(r.data.session)await establish(r.data.session);
  }catch(e){showLogin();message('login-error',fail(e),true)}
}
$('login-form').addEventListener('submit',async e=>{
  e.preventDefault();if(!db)return;
  $('login-button').disabled=true;message('login-error');
  try{
    const r=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});
    if(r.error)throw r.error;
    $('password').value='';await establish(r.data.session);
  }catch(e){message('login-error',fail(e),true)}
  finally{$('login-button').disabled=false}
});
$('logout').addEventListener('click',async()=>{
  $('logout').disabled=true;
  try{const r=await db.auth.signOut({scope:'local'});if(r.error)throw r.error;showLogin();message('login-error')}
  catch(e){message('notice',fail(e),true)}
  finally{$('logout').disabled=false}
});
$('nav').addEventListener('click',e=>{const btn=e.target.closest('[data-page]');if(!btn||!profile||(btn.dataset.page==='audit'&&!admin()))return;page=btn.dataset.page;load()});
$('refresh').addEventListener('click',()=>load());
$('add').addEventListener('click',()=>openEditor());
function header(){
  $('page-title').textContent=titles[page][0];$('page-description').textContent=titles[page][1];
  $('add').hidden=!admin()||!['assets','employees','maintenance'].includes(page);
  $('add').textContent='+ Add '+({assets:'asset',employees:'employee',maintenance:'maintenance'}[page]||'record');
  document.querySelectorAll('[data-page]').forEach(b=>{const active=b.dataset.page===page;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
}
async function load(success=''){
  if(!profile)return;
  const ticket=++generation;const target=page;busy=true;header();message('notice');
  $('refresh').disabled=true;$('add').disabled=true;
  $('view').replaceChildren(element('p','Loading cloud data…','loading'));
  try{
    if(target==='dashboard'||target==='assets'||target==='maintenance'){
      const [assets,employees,maintenance]=await Promise.all([getAssets(),readTable('employees'),target==='assets'?Promise.resolve([]):readTable('maintenance')]);
      if(ticket!==generation)return;
      data.assets=assets;data.employees=employees;data.maintenance=maintenance;
    }else if(target==='employees'){
      const employees=await readTable('employees');if(ticket!==generation)return;data.employees=employees;
    }else{
      const audit=await readTable('audit_logs','created_at');if(ticket!==generation)return;data.audit=audit;
    }
    if(ticket!==generation)return;
    render();
    if(success)message('notice',success);
  }catch(e){
    if(ticket!==generation)return;
    $('view').replaceChildren(element('div','Unable to load this page. Use Refresh to retry.','empty'));
    message('notice',fail(e),true);
  }finally{if(ticket===generation){busy=false;$('refresh').disabled=false;$('add').disabled=false}}
}
const employeeName=id=>data.employees.find(x=>String(x.id)===String(id))?.full_name||'—';
const assetName=id=>data.assets.find(x=>String(x.id)===String(id))?.asset_tag||String(id??'—');
function badge(v){return element('span',v,'badge '+String(v).toLowerCase().replace(/ /g,'-'))}
function display(v){return v===null||v===undefined||v===''?'—':String(v)}
function date(v){if(!v)return '—';const d=new Date(v);return Number.isNaN(d.valueOf())?String(v):d.toLocaleString()}
const cols={
  assets:[['Asset tag',r=>r.asset_tag],['Serial number',r=>r.serial_number],['Category',r=>r.category],['Brand / model',r=>[r.brand,r.model].filter(Boolean).join(' ')],['Status',r=>badge(r.status)],['Assigned to',r=>r.employees?.full_name||employeeName(r.employee_id)],['Location',r=>r.location],['Purchase date',r=>r.purchase_date]],
  employees:[['Name',r=>r.full_name],['Department',r=>r.department],['Email',r=>r.email]],
  maintenance:[['Asset',r=>assetName(r.asset_id)],['Issue',r=>r.issue],['Status',r=>badge(r.status)],['Cost',r=>r.cost],['Created',r=>date(r.created_at)],['Resolved',r=>date(r.resolved_at)]],
  audit:[['Date / time',r=>date(r.created_at)],['Action',r=>badge(r.action)],['Table',r=>r.table_name],['Record ID',r=>r.record_id],['User ID',r=>r.user_id]]
};
function makeTable(rows,kind,actions=false){
  const wrap=element('div',null,'table-wrap');const table=element('table');const head=element('thead');const hr=element('tr');cols[kind].forEach(([t])=>hr.append(element('th',t)));if(actions)hr.append(element('th','Actions'));head.append(hr);table.append(head);
  const tbody=element('tbody');
  rows.forEach(r=>{
    const tr=element('tr');
    cols[kind].forEach(([,f])=>{const td=element('td');const v=f(r);if(v instanceof Node)td.append(v);else td.textContent=display(v);tr.append(td)});
    if(actions){const td=element('td');const box=element('div',null,'table-actions');
      const edit=element('button','Edit','secondary');edit.type='button';edit.onclick=()=>openEditor(r);
      const del=element('button','Delete','danger');del.type='button';del.onclick=()=>removeRecord(r);
      box.append(edit,del);td.append(box);tr.append(td)}
    tbody.append(tr);
  });table.append(tbody);wrap.append(table);
  if(!rows.length)wrap.append(element('div','No records found.','empty'));return wrap;
}
function bars(title,entries,total){
  const panel=element('section',null,'panel');panel.append(element('h2',title));
  if(!entries.length)panel.append(element('p','No records yet.','small'));
  for(const [name,count] of entries){
    const row=element('div',null,'bar-row');const track=element('div',null,'bar-track');const fill=element('div',null,'bar-fill');fill.style.width=(total?count/total*100:0)+'%';track.append(fill);
    row.append(element('span',name),track,element('span',count,'bar-count'));panel.append(row)
  }return panel;
}
function dashboard(){
  const stats=element('div',null,'stats');const a=data.assets;
  const count=s=>a.filter(r=>r.status===s).length;
  const metrics=[['Total assets',a.length,'Registered equipment'],['Assigned',count('Assigned'),'In use by employees'],['Available',count('Available'),'Ready for assignment'],['Maintenance',count('Maintenance'),'Equipment under repair']];
  for(const [label,val,note] of metrics){const card=element('div',null,'stat');card.append(element('div',label,'stat-label'),element('div',val,'stat-value'),element('small',note));stats.append(card)}
  const grid=element('div',null,'dashboard-grid');
  const categories=new Map();a.forEach(r=>{const k=r.category||'Other';categories.set(k,(categories.get(k)||0)+1)});
  grid.append(bars('Asset status',statuses.map(s=>[s,count(s)]),a.length),bars('Equipment by category',[...categories].sort((x,y)=>y[1]-x[1]),a.length));
  const panel=element('section',null,'panel table-panel');panel.append(element('h2','Recent assets','table-heading'),makeTable([...a].sort((x,y)=>String(y.created_at||'').localeCompare(String(x.created_at||''))||Number(y.id)-Number(x.id)).slice(0,5),'assets'));
  const summary=element('p',data.employees.length+' employees · '+data.maintenance.filter(r=>r.status!=='Resolved').length+' unresolved maintenance records','small');summary.style.marginBottom='15px';
  $('view').append(stats,summary,grid,panel);
}
function render(){
  $('view').replaceChildren();if(page==='dashboard'){dashboard();return}
  const kind=page;const panel=element('section',null,'panel table-panel');
  const toolbar=element('div',null,'toolbar');const search=element('input');search.type='search';search.placeholder='Search records…';search.setAttribute('aria-label','Search records');toolbar.append(search);
  let filter=null;const options=kind==='assets'?statuses:kind==='maintenance'?repairStatuses:null;
  if(options){filter=element('select');filter.setAttribute('aria-label','Filter by status');filter.append(new Option('All statuses',''));options.forEach(s=>filter.append(new Option(s,s)));toolbar.append(filter)}
  const label=element('span','','small');toolbar.append(label);
  let visibleRows=[];
  const results=element('div');panel.append(toolbar,results);$('view').append(panel);
  const update=()=>{
    const q=search.value.toLowerCase().trim();
    const rows=data[kind].filter(r=>{
      const text=[...cols[kind].map(([,f])=>{const v=f(r);return v instanceof Node?v.textContent:display(v)}),r.notes].join(' ').toLowerCase();
      return (!filter?.value||r.status===filter.value)&&(!q||text.includes(q))
    });
    visibleRows=rows;
    label.textContent=rows.length+' record'+(rows.length===1?'':'s');
    results.replaceChildren(makeTable(rows,kind,admin()&&kind!=='audit'));
  };search.oninput=update;if(filter)filter.onchange=update;update();
  if(admin()&&['assets','employees','maintenance'].includes(kind)) addTransferButtons(toolbar,kind,()=>visibleRows);
}
const fields={
  assets:[
    ['asset_tag','Asset tag','text',true],['serial_number','Serial number','text',true],['category','Category','text',true],['brand','Brand','text',true],['model','Model','text',true],['status','Status','status',true],['employee_id','Assigned employee','employee'],['location','Location','text'],['purchase_date','Purchase date','date'],['notes','Notes','textarea']
  ],
  employees:[['full_name','Full name','text',true],['department','Department','text',true],['email','Email','email',true]],
  maintenance:[['asset_id','Asset','asset',true],['issue','Issue / description','textarea',true],['status','Status','repair',true],['cost','Cost','number'],['resolved_at','Resolved date and time','datetime-local']]
};
function toLocalTime(value){
  if(!value)return '';const d=new Date(value);if(Number.isNaN(d.valueOf()))return '';
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
function openEditor(record=null){
  if(!admin()||busy||!fields[page])return;
  const kind=page;editing={kind,id:record?.id??null};message('form-error');
  $('editor-title').textContent=(record?'Edit ':'Add ')+({assets:'asset',employees:'employee',maintenance:'maintenance record'}[kind]);$('fields').replaceChildren();
  for(const [name,label,type,required] of fields[kind]){
    const l=element('label',label);let input;
    if(['status','repair','employee','asset'].includes(type)){
      input=element('select');
      if(type==='status')statuses.forEach(s=>input.append(new Option(s,s)));
      if(type==='repair')repairStatuses.forEach(s=>input.append(new Option(s,s)));
      if(type==='employee'){input.append(new Option('Unassigned',''));data.employees.forEach(r=>input.append(new Option(r.full_name+' · '+r.department,r.id)))}
      if(type==='asset'){input.append(new Option('Select asset',''));data.assets.forEach(r=>input.append(new Option(r.asset_tag+' · '+r.brand+' '+r.model,r.id)))}
    }else if(type==='textarea'){input=element('textarea');l.classList.add('wide')}
    else{input=element('input');input.type=type;if(type==='number'){input.min='0';input.step='0.01'}}
    input.name=name;input.required=!!required;
    if(record?.[name]!=null)input.value=type==='datetime-local'?toLocalTime(record[name]):String(record[name]);
    if(!record&&name==='cost')input.value='0';
    l.append(input);$('fields').append(l);
  }
  $('editor').showModal();
}
function cancelEditor(){if(!saving)$('editor').close()}
$('cancel-editor').onclick=cancelEditor;$('close-editor').onclick=cancelEditor;
$('editor').addEventListener('cancel',e=>{if(saving)e.preventDefault()});
function formBody(kind){
  const fd=new FormData($('edit-form'));const body={};
  for(const [name,,type,required] of fields[kind]){
    let value=String(fd.get(name)??'').trim();
    if(required&&!value)throw new Error('Complete all required fields.');
    if(['employee','asset','number'].includes(type))value=value===''?(type==='number'?0:null):Number(value);
    else if(type==='datetime-local')value=value?new Date(value).toISOString():null;
    else value=value||null;
    body[name]=value;
  }
  if(kind==='assets'&&body.status==='Assigned'&&!body.employee_id)throw new Error('Assigned assets require an employee.');
  if(kind==='assets'&&body.status==='Available'&&body.employee_id)throw new Error('Remove the employee assignment before setting Available.');
  if(kind==='maintenance'&&body.status==='Resolved'&&!body.resolved_at)body.resolved_at=new Date().toISOString();
  if(kind==='maintenance'&&body.status!=='Resolved')body.resolved_at=null;
  return body;
}
$('edit-form').addEventListener('submit',async e=>{
  e.preventDefault();if(!editing||saving||!admin())return;
  saving=true;$('save').disabled=true;$('cancel-editor').disabled=true;message('form-error');
  const {kind,id}=editing;
  try{
    const body=formBody(kind);
    if(kind==='assets')await API(id===null?'POST':'PUT',id,body);
    else{
      const table=db.from(kind);const r= id===null?await table.insert(body).select('id').single():await table.update(body).eq('id',id).select('id').single();
      if(r.error)throw r.error;
    }
    $('editor').close();await load('Record saved successfully.');
  }catch(e){message('form-error',fail(e),true)}
  finally{saving=false;$('save').disabled=false;$('cancel-editor').disabled=false}
});
async function removeRecord(r){
  if(!admin()||busy||!fields[page])return;
  if(!confirm('Delete this record? This cannot be undone. Related records may prevent deletion.'))return;
  const kind=page;busy=true;$('add').disabled=true;$('refresh').disabled=true;
  try{
    if(kind==='assets')await API('DELETE',r.id);
    else{const result=await db.from(kind).delete().eq('id',r.id).select('id').single();if(result.error)throw result.error}
    await load('Record deleted.');
  }catch(e){message('notice',fail(e),true);busy=false;$('add').disabled=false;$('refresh').disabled=false}
}
boot();
