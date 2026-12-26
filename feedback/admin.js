import {API} from './config.js';
const $=id=>document.getElementById(id);
let token='',cursor=null,epoch=0;
function say(s){$('notice').textContent=s}
async function call(path,data){if(!API)throw Error('offline');const r=await fetch(API+path,{method:data?'POST':'GET',headers:{authorization:'Bearer '+token,...(data?{'content-type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});if(!r.ok)throw Error(String(r.status));return r.json()}
function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=async()=>{b.disabled=true;try{await fn();say('انجام شد');await load()}catch{say('عملیات ناموفق بود؛ دوباره بررسی کنید.')}finally{b.disabled=false}};return b}
function render(c){const a=document.createElement('article');const h=document.createElement('strong');h.textContent='#'+c.id+' · '+(c.moderator?'مدیر':c.name||'ناشناس')+' · '+c.lang+' · '+c.status;h.dir='auto';a.append(h);
 const meta=document.createElement('div');meta.className='meta';meta.textContent=[c.country,c.created_at,c.scope,c.parent_id?'پاسخ به #'+c.parent_id:''].filter(Boolean).join(' · ');a.append(meta);
 if(c.video_id){const l=document.createElement('a');l.href='../#v-'+c.video_id;l.textContent=c.video_id;a.append(l);if(c.seconds!==null){const s=document.createElement('a');s.href='https://www.youtube.com/watch?v='+c.video_id+'&t='+c.seconds+'s';s.textContent=' · '+c.seconds+'s';a.append(s)}}
 const p=document.createElement('p');p.textContent=c.body;p.dir='auto';a.append(p);const buttons=document.createElement('div');buttons.className='actions';
 for(const [status,label] of [['approved','تأیید و انتشار'],['hidden','پنهان‌کردن'],['pending','بازگشت به انتظار']])if(c.status!==status)buttons.append(button(label,()=>call('/admin/moderate',{id:c.id,status})));
 a.append(buttons);
 if(c.parent_id===null&&c.status!=='hidden'){const field=document.createElement('textarea');field.rows=2;field.maxLength=2000;field.dir='auto';field.placeholder='پاسخ مدیر';a.append(field,button('ارسال پاسخ مدیر',()=>call('/admin/reply',{parent_id:c.id,lang:c.lang,body:field.value})))}
 return a;
}
async function load(reset=true){const n=++epoch;if(reset){cursor=null;$('items').replaceChildren()}const data=await call('/admin/comments?status='+encodeURIComponent($('filter').value)+(cursor?'&before='+cursor:''));if(n!==epoch)return;for(const c of data.items)$('items').append(render(c));if(!$('items').children.length)$('items').textContent='موردی یافت نشد.';cursor=data.next;$('next').hidden=!cursor}
$('login').onsubmit=async e=>{e.preventDefault();token=$('key').value;$('key').value='';try{await load();$('login').hidden=true;$('controls').hidden=false;say('وارد شدید')}catch{token='';say('دسترسی ناموفق است یا سامانه هنوز فعال نیست.')}};
$('logout').onclick=()=>{epoch++;token='';$('controls').hidden=true;$('items').replaceChildren();$('login').hidden=false;say('خارج شدید')};$('filter').onchange=()=>load().catch(()=>say('خطا در دریافت'));$('next').onclick=()=>load(false).catch(()=>say('خطا در دریافت'));if(!API)say('سامانه هنوز به Worker متصل نشده است.');
