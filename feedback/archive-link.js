// Runs after the existing archive script; never changes its data or timestamp anchors.
(() => {
 const panel=document.querySelector('#panel'),list=document.querySelector('#list');
 if(!panel||!list)return;
 function link(href,text){const a=document.createElement('a');a.href=href;a.textContent=text;a.className='archive-feedback-link';return a}
 const style=document.createElement('style');style.textContent='.archive-feedback-link{display:inline-flex;align-items:center;border:1px solid #bfd3c9;border-radius:9px;padding:5px 12px;color:var(--leaf,#075c52);font-size:.87rem;text-decoration:none;background:#f0f7f3}.archive-feedback-link:hover{background:#e1efe7}.feedback-entry{margin-top:12px}@media print{.archive-feedback-link{display:none!important}}';document.head.append(style);
 const entry=document.createElement('div');entry.className='feedback-entry';entry.append(link('feedback/','💬 نظرات و پیشنهادها | Feedback | الآراء | آراء'));panel.append(entry);
 const labels={fa:'💬 نظر درباره برنامه یا زمان',ar:'💬 تعليق على البرنامج أو التوقيت',ur:'💬 پروگرام یا وقت پر تبصرہ',en:'💬 Comment on programme or timestamp'};
 for(const d of list.querySelectorAll('details[id^="v-"]')){const lang=d.dataset.lang||'fa',id=d.id.slice(2),container=d.querySelector('.links');if(container)container.append(link('feedback/?lang='+encodeURIComponent(lang)+'&video='+encodeURIComponent(id),labels[lang]||labels.fa))}
})();
