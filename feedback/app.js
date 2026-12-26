import {API} from './config.js';
import {strings} from './i18n.js';
const $=id=>document.getElementById(id),form=$('feedback'),f=form.elements;
const params=new URLSearchParams(location.search);
let lang=strings[params.get('lang')]?params.get('lang'):'fa', catalog=new Map(),token='',widget=null,ready=false,parent=null,cursor=null,sequence=0;
const t=k=>strings[lang][k],format=s=>s>=3600?Math.floor(s/3600)+':'+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0'):Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const set=(id,key)=>$(id).textContent=t(key);
function option(value,txt){return new Option(txt,value)}
function parseTime(s){if(!/^\d{1,3}:\d{2}(?::\d{2})?$/.test(s))return null;const a=s.split(':').map(Number);if(a.slice(1).some(v=>v>59))return null;return a.reduce((n,v)=>n*60+v,0)}
function translate(){
 document.documentElement.lang=lang;document.documentElement.dir=lang==='en'?'ltr':'rtl';$('locale').value=lang;
 for(const [id,k] of Object.entries({back:'back',title:'title',formtitle:'form','scope-label':'scope','video-label':'choose','time-label':'time','name-label':'name','body-label':'body','country-label':'country',privacy:'privacy',send:'send','comments-title':'comments','filter-label':'filter',more:'more','cancel-reply':'cancel','admin-link':'admin'}))set(id,k);
 for(const opt of f.scope.options)opt.textContent=t(opt.value);
 for(const opt of $('filter').options)opt.textContent=t(opt.value);
 const custom=Array.from(f.cue.options).find(o=>o.value==='custom');if(custom)custom.textContent=t('custom');
 if(!API)$('status').textContent=t('offline');
}
function refreshTimes(preselected){
 const v=catalog.get(f.video_id.value);f.cue.replaceChildren(...(v?.cues||[]).map(x=>option(String(x.seconds),format(x.seconds)+' — '+x.title)),option('custom',t('custom')));
 if(preselected!=null){if(Array.from(f.cue.options).some(o=>o.value===String(preselected)))f.cue.value=String(preselected);else{f.cue.value='custom';f.manual.value=format(preselected)}}f.manual.hidden=f.cue.value!=='custom';
}
function scopeChanged(){ $('video-row').hidden=f.scope.value==='general';$('time-row').hidden=f.scope.value!=='timestamp';}
async function catalogLoad(){
 const res=await fetch('../index.html',{cache:'no-cache'});if(!res.ok)throw Error();
 const doc=new DOMParser().parseFromString(await res.text(),'text/html');
 for(const el of doc.querySelectorAll('#list details[id^="v-"]')){
  const id=el.id.slice(2);if(!/^[\w-]{11}$/.test(id))continue;
  const cues=Array.from(el.querySelectorAll('.cue')).map(a=>({seconds:Number(new URL(a.href).searchParams.get('t')?.replace(/s$/,'')),title:a.querySelector('span')?.textContent||a.textContent})).filter(x=>Number.isSafeInteger(x.seconds)&&x.seconds>=0);
  const duration=el.querySelector('summary .meta bdi')?.textContent;
  catalog.set(id,{title:el.querySelector('h2')?.textContent||id,lang:el.dataset.lang,cues,duration:parseTime(duration||'')});
 }
 f.video_id.replaceChildren(...Array.from(catalog,([id,v])=>option(id,v.title+' · '+v.lang.toUpperCase())));
 if(catalog.has(params.get('video'))){f.video_id.value=params.get('video');f.scope.value=params.has('t')?'timestamp':'video';$('filter').value='selected'}
 refreshTimes(params.has('t')?Number(params.get('t')):null);scopeChanged();
}
async function request(path,opts){const r=await fetch(API+path,opts);if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'error');return r.json()}
function titleFor(c){return c.scope==='general'?t('general'):(catalog.get(c.video_id)?.title||c.video_id)+(c.seconds===null?'':' · '+format(c.seconds))}
function render(c){
 const a=document.createElement('article');if(c.parent_id)a.className='reply';
 const h=document.createElement('strong');h.textContent=c.moderator?t('moderator'):(c.name||t('anon'));h.dir='auto';a.append(h);
 const m=document.createElement('div');m.className='meta';let country='';if(c.country)try{country=new Intl.DisplayNames([lang],{type:'region'}).of(c.country)}catch{}m.textContent=[country,new Date(c.created_at).toLocaleDateString(lang),c.parent_id?'#'+c.id+' ↪ #'+c.parent_id:'#'+c.id].filter(Boolean).join(' · ');a.append(m);
 const label=document.createElement(c.video_id?'a':'span');label.textContent=titleFor(c);if(c.video_id)label.href='../#v-'+c.video_id;a.append(label);
 if(c.seconds!==null){const seek=document.createElement('a');seek.href='https://www.youtube.com/watch?v='+encodeURIComponent(c.video_id)+'&t='+c.seconds+'s';seek.textContent=' ↗ '+format(c.seconds);seek.target='_blank';seek.rel='noopener noreferrer';a.append(seek)}
 const p=document.createElement('p');p.dir='auto';p.textContent=c.body;a.append(p);
 if(!c.parent_id){const b=document.createElement('button');b.type='button';b.textContent=t('reply');b.onclick=()=>{parent=c;$('replying').textContent=t('replying')+' #'+c.id+' — '+(c.name||t('anon'));$('replying').hidden=$('cancel-reply').hidden=false;f.scope.value=c.scope;if(c.video_id)f.video_id.value=c.video_id;refreshTimes(c.seconds);scopeChanged();for(const el of [f.scope,f.video_id,f.cue,f.manual])el.disabled=true;f.body.focus()};a.append(b)}
 return a;
}
function cancelReply(){parent=null;$('replying').hidden=$('cancel-reply').hidden=true;for(const el of [f.scope,f.video_id,f.cue,f.manual])el.disabled=false}
async function load(reset=true){
 if(!API)return;const seq=++sequence;if(reset){cursor=null;$('comments').replaceChildren()}
 const q=new URLSearchParams();if(cursor)q.set('before',cursor);if($('filter').value==='general')q.set('scope','general');if($('filter').value==='selected'&&f.video_id.value)q.set('video_id',f.video_id.value);
 try{const r=await request('/comments?'+q);if(seq!==sequence)return;for(const c of r.items)$('comments').append(render(c));if(!$('comments').children.length)$('comments').textContent=t('empty');cursor=r.next;$('more').hidden=!cursor}catch{$('comments').textContent=t('error')}
}
$('locale').onchange=()=>{lang=$('locale').value;translate();load()};f.scope.onchange=scopeChanged;f.video_id.onchange=()=>{refreshTimes();if($('filter').value==='selected')load()};f.cue.onchange=()=>f.manual.hidden=f.cue.value!=='custom';$('filter').onchange=()=>load();$('more').onclick=()=>load(false);$('cancel-reply').onclick=cancelReply;
form.onsubmit=async ev=>{
 ev.preventDefault();if(!ready||!token){$('status').textContent=t('verify');return;}
 const scope=f.scope.value,video_id=f.video_id.value,seconds=f.cue.value==='custom'?parseTime(f.manual.value):Number(f.cue.value);
 if(!parent&&scope!=='general'&&(!catalog.has(video_id)||(scope==='timestamp'&&(!Number.isSafeInteger(seconds)||seconds<0||seconds>(catalog.get(video_id).duration??86400))))){$('status').textContent=t('invalid');return}
 $('send').disabled=true;
 try{await request('/comments',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({scope,video_id,seconds,lang,name:f.name.value,body:f.body.value,share_country:f.showCountry.checked,website:f.website.value,parent_id:parent?.id??null,token})});f.body.value='';cancelReply();$('status').textContent=t('pending');}
 catch(e){$('status').textContent=t(e.message.startsWith('verification')?'verify':'error')}
 finally{token='';if(widget!==null)window.turnstile.reset(widget)}
};
translate();
try{await catalogLoad()}catch{$('status').textContent=t('error')}
if(API){try{const config=await request('/config');const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.onload=()=>window.turnstile.ready(()=>{widget=window.turnstile.render('#challenge',{sitekey:config.sitekey,action:'feedback',callback:v=>{token=v;ready=true;$('send').disabled=false},'expired-callback':()=>{token='';$('send').disabled=true},'error-callback':()=>{token='';$('send').disabled=true;$('status').textContent=t('verify')}})});script.onerror=()=>$('status').textContent=t('offline');document.head.append(script);load()}catch{$('status').textContent=t('offline')}}
