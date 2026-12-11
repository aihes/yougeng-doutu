import './style.css';
import './responsive.css';
import {renderMeme,loadImage,blobFromCanvas,downloadCanvas} from './meme.js';

const $=id=>document.getElementById(id);
const heart='<svg class="heart-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg>';
const down='<svg class="download-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>';
const samples=[
 {text:'问题不大\n我先躺会儿',kind:'panda',mood:'tired'},
 {text:'我不理解\n但我大受震撼',kind:'cat',mood:'shocked'},
 {text:'你说得对\n我选择沉默',kind:'panda',mood:'smug'},
 {text:'今天也有\n好好发疯',kind:'cat',mood:'happy'},
 {text:'表面稳如老狗\n内心慌得一批',kind:'panda',mood:'shocked'},
 {text:'不想努力了\n想被投喂',kind:'cat',mood:'sad'},
].map((x,i)=>({...x,id:`sample-${i}`,source:'原创模板',visual:`A funny expressive ${x.kind==='panda'?'panda':'orange cat'} looking ${x.mood}, bold black outlines, simple doodle reaction sticker, white background`}));
let items=structuredClone(samples),mode='smart',style='mix',busy=false,variation=0,current=null,editorRevision=0,searchRevision=0,searchOffset=0,searchQuery='',searchTotal=0,searchSource='all',toastTimer;
let saved=[];try{const raw=JSON.parse(localStorage.getItem('yougeng-saved')||'[]');saved=Array.isArray(raw)?raw.filter(x=>x&&typeof x.text==='string').slice(0,24):[];}catch{}
function toast(text){$('toast').textContent=text;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3500);}
function setStatus(text,type=''){const el=$('status');el.hidden=!text;el.textContent=text;el.className=type;}
function element(tag,className,text){const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el;}
function key(item){return JSON.stringify([item.text,item.kind,item.mood,item.image||'',item.settings||{}]);}
function isSaved(item){return saved.some(x=>key(x)===key(item));}
function updateCount(){$('saved-count').textContent=saved.length;}
function saveItem(item){
  const index=saved.findIndex(x=>key(x)===key(item));const previous=[...saved];
  if(index>=0)saved.splice(index,1);else{if(saved.length>=24){toast('收藏夹已满，先取消几张再来吧（最多 24 张）');return;}saved.unshift(structuredClone(item));}
  try{localStorage.setItem('yougeng-saved',JSON.stringify(saved));}catch{saved=previous;toast('浏览器储存空间不够，先下载这张图吧');return;}
  updateCount();renderGrid($('results'),items);if(!$('saved-section').hidden)renderSaved();toast(index>=0?'已取消收藏':'已收藏到当前浏览器 ♡');
}
async function renderCard(item){
  const article=element('article','meme-card');const picture=element('button','meme-picture');picture.type='button';picture.setAttribute('aria-label',`编辑斗图：${item.text||item.title||'我的图片'}`);
  const canvas=element('canvas');canvas.width=512;canvas.height=512;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',item.text||item.title||'斗图');picture.append(canvas);picture.onclick=()=>openEditor(item);article.append(picture);
  const tools=element('div','meme-card-tools');const label=element('span','meme-label',item.source||'原创模板');tools.append(label);
  const actions=element('div','mini-actions');const like=element('button',isSaved(item)?'saved':'');like.type='button';like.innerHTML=heart;like.setAttribute('aria-label',isSaved(item)?'取消收藏':'收藏这张图');like.setAttribute('aria-pressed',String(isSaved(item)));like.onclick=()=>saveItem(item);actions.append(like);
  const download=element('button');download.type='button';download.innerHTML=down;download.setAttribute('aria-label','下载这张斗图');download.onclick=async()=>{try{await renderMeme(canvas,item,item.settings);await downloadCanvas(canvas);toast('图片已开始下载');}catch(e){toast(e.message);}};actions.append(download);tools.append(actions);article.append(tools);
  renderMeme(canvas,item,item.settings).catch(async()=>{if(item.source==='经典梗图'){item.image=null;item.kind='panda';item.source='原创替补';label.textContent='经典素材加载失败 · 原创替补';await renderMeme(canvas,item,item.settings);}else{picture.replaceChildren(element('span','meme-error','这张图片加载失败\n点开后可以重试'));}});
  return article;
}
async function renderGrid(container,list){const cards=await Promise.all(list.map(renderCard));container.replaceChildren(...cards);}
function renderSaved(){$('saved-empty').hidden=saved.length>0;renderGrid($('saved-results'),saved);}
function configureStyle(list){return list.map((item,i)=>{
  const next={...item,id:`${Date.now()}-${i}`,source:mode==='literal'?'原话上图':'原创模板'};
  if(style==='panda'||style==='cat'){next.kind=style;const subject=style==='cat'?'orange cat':'panda';next.visual=`An original ${subject} reaction meme sticker. ${(item.visual||'').replace(/panda|orange cat|cat/gi,subject)}`;}
  if(style==='classic'){const ids=['fine','doge','fry','buzz','drake','success'];next.image=`/api/template?id=${ids[(i+variation)%ids.length]}`;next.source='经典梗图';next.sourceUrl='https://memegen.link';}
  return next;
});}
async function api(path,data,timeout=36000){const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(timeout)});const result=await response.json();if(!response.ok)throw new Error(result.error||'暂时没接上，请再试一次');return result;}
async function generate(){
  const text=$('prompt').value.trim();if(!text){$('prompt').focus();toast('先写一句话，让我接招');return;}if(busy)return;
  busy=true;$('generate').disabled=true;$('shuffle').disabled=true;$('generate').querySelector('span').textContent=mode==='literal'?'正在把原话放上图…':'正在脑洞大开…';setStatus(mode==='literal'?'正在排版你的台词…':'正在理解你的意思，给你找六种接招姿势…','loading');$('results-panel')?.classList.add('busy');
  try{const data=await api('/api/generate',{text,mode,tone:$('tone').value,variation:variation++});items=configureStyle(data.items);await renderGrid($('results'),items);$('results-title').textContent='你的斗图，已就位。';$('results-subtitle').textContent=`${data.source} · 6 种接招姿势，挑一张发出去。`;setStatus(data.notice||'');}
  catch(error){setStatus(error.name==='TimeoutError'?'这次灵感来得有点慢，稍后点「再来一组」重试。':error.message,'error');}
  finally{busy=false;$('generate').disabled=false;$('shuffle').disabled=false;$('generate').querySelector('span').textContent='再来一组';}
}
$('create-form').onsubmit=e=>{e.preventDefault();generate();};
$('prompt').oninput=()=>{$('char-count').textContent=`${Array.from($('prompt').value).length} / 160`;};
$('prompt').onkeydown=e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();generate();}};
document.querySelectorAll('[data-prompt]').forEach(button=>button.onclick=()=>{$('prompt').value=button.dataset.prompt;$('prompt').dispatchEvent(new Event('input'));$('prompt').focus();});
document.querySelectorAll('[data-mode]').forEach(button=>button.onclick=()=>{mode=button.dataset.mode;document.querySelectorAll('[data-mode]').forEach(x=>x.setAttribute('aria-selected',String(x===button)));$('tone').disabled=mode==='literal';$('generate').querySelector('span').textContent=mode==='literal'?'原话直接上图':'给我整一组';});
document.querySelectorAll('[data-style]').forEach(button=>button.onclick=()=>{style=button.dataset.style;document.querySelectorAll('[data-style]').forEach(x=>x.classList.toggle('selected',x===button));});
$('shuffle').onclick=()=>{if($('prompt').value.trim())generate();else{variation++;items=configureStyle([...samples.slice(variation%6),...samples.slice(0,variation%6)]);renderGrid($('results'),items);toast('灵感热身完毕，写一句话试试看');}};

function currentOptions(){return {fontSize:Number($('font-size').value),bg:current?.bg||'#ffffff',layout:$('layout').value};}
async function renderEditor(){if(!current)return false;const revision=++editorRevision;current.item.text=$('caption').value;current.item.settings=currentOptions();$('download').setAttribute('aria-disabled','true');$('download').removeAttribute('href');$('copy-image').disabled=true;
  const scratch=document.createElement('canvas');scratch.width=768;scratch.height=768;
  try{await renderMeme(scratch,current.item,current.item.settings);if(revision===editorRevision&&current){const ctx=$('editor-canvas').getContext('2d');ctx.clearRect(0,0,768,768);ctx.drawImage(scratch,0,0);const png=scratch.toDataURL('image/png');$('editor-image').src=png;$('download').href=png;$('download').setAttribute('aria-disabled','false');$('copy-image').disabled=false;return true;}}
  catch(error){if(revision===editorRevision)toast(error.message);}return false;
}
function updateEditorSource(){const source=$('editor-source');source.replaceChildren(document.createTextNode(current.item.source||'原创模板'));if(current.item.sourceUrl){const link=element('a','', ' 查看来源 ↗');link.href=current.item.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';source.append(link);}}
async function openEditor(item){
  current={item,bg:item.settings?.bg||'#fff'};$('caption').value=item.text||'';$('font-size').value=item.settings?.fontSize||48;$('font-size-value').textContent=$('font-size').value;$('layout').value=item.settings?.layout||'bottom';$('draw-ai').disabled=false;$('draw-ai').textContent='✳ 让 AI 重新画一张';$('draw-note').textContent='按这张图的情绪画一张新表情，约需 10–30 秒。';
  document.querySelectorAll('[data-bg]').forEach(x=>x.classList.toggle('selected',x.dataset.bg===(item.settings?.bg||'#ffffff')));
  $('original-download').hidden=!item.animated;if(item.animated&&item.originalUrl)$('original-download').href=`${item.originalUrl}${item.originalUrl.includes('?')?'&':'?'}download=1`;
  $('editor-image').removeAttribute('src');updateEditorSource();$('editor').showModal();await renderEditor();
}
$('caption').oninput=renderEditor;$('layout').onchange=renderEditor;$('font-size').oninput=()=>{$('font-size-value').textContent=$('font-size').value;renderEditor();};
document.querySelectorAll('[data-bg]').forEach(button=>button.onclick=()=>{if(!current)return;current.bg=button.dataset.bg;document.querySelectorAll('[data-bg]').forEach(x=>x.classList.toggle('selected',x===button));renderEditor();});
$('download').onclick=e=>{if($('download').getAttribute('aria-disabled')==='true'){e.preventDefault();return;}toast('图片已开始下载，去聊天里接招吧');};
$('copy-image').onclick=async()=>{try{if(!navigator.clipboard?.write||!window.ClipboardItem)throw new Error('当前浏览器不支持复制图片，请点「下载 PNG」');await navigator.clipboard.write([new ClipboardItem({'image/png':blobFromCanvas($('editor-canvas'))})]);toast('图片已复制，可以粘贴到聊天框了');}catch(e){toast(e.name==='NotAllowedError'?'浏览器未允许复制，请下载图片或长按保存':e.message);}};
$('draw-ai').onclick=async()=>{
  if(!current)return;const target=current;const button=$('draw-ai');button.disabled=true;button.textContent='✳ 画师正在认真发疯…';$('draw-note').textContent='正在生成新的原创表情，完成后会自动更新预览。';
  try{const result=await api('/api/draw',{text:target.item.text||target.item.title||'惊讶的猫猫',visual:target.item.visual||'A funny surprised orange cat reaction sticker, expressive face, white background'},55000);if(current!==target)return;target.item.image=result.image;target.item.source='AI 原创';delete target.item.sourceUrl;delete target.item.animated;$('original-download').hidden=true;updateEditorSource();await renderEditor();$('draw-note').textContent='画好了！台词仍可自由修改，下载就能用。';toast('AI 原创表情已生成 ✳');}
  catch(error){if(current===target){$('draw-note').textContent=error.name==='TimeoutError'?'这次画得有点久，请稍后再试。':error.message;toast('这次没有画完，现有图片仍可下载');}}
  finally{if(current===target){button.disabled=false;button.textContent='✳ 再让 AI 画一张';}}
};
document.querySelectorAll('.close-dialog').forEach(button=>button.onclick=()=>button.closest('dialog').close());
$('editor').addEventListener('close',()=>{editorRevision++;current=null;renderGrid($('results'),items);if(!$('saved-section').hidden)renderSaved();});
document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}}));

$('upload').onchange=async()=>{
  const file=$('upload').files?.[0];if(!file)return;$('upload').value='';
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)){toast('请上传 PNG、JPG 或 WebP 图片');return;}if(file.size>12*1024*1024){toast('图片请小于 12MB');return;}
  const url=URL.createObjectURL(file);try{const img=await loadImage(url);const scale=Math.min(1,1400/Math.max(img.width,img.height));const canvas=document.createElement('canvas');canvas.width=img.width*scale;canvas.height=img.height*scale;canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);const item={id:crypto.randomUUID(),text:$('prompt').value.trim().slice(0,60)||'此刻的我',image:canvas.toDataURL('image/jpeg',.88),source:'我的上传',mood:'smug',kind:'cat'};items=[item,...items.slice(0,5)];await renderGrid($('results'),items);await openEditor(item);}catch{toast('图片没有成功读取，请换一张试试');}finally{URL.revokeObjectURL(url);}
};

function setActiveSourceTab(source){
  searchSource=source;
  document.querySelectorAll('#source-tabs [data-source]').forEach(btn=>btn.setAttribute('aria-selected',String(btn.dataset.source===source)));
}
function updateSourceCounts(counts){
  if(!counts)return;
  for(const key of ['all','cn','gif','global']){
    const el=document.querySelector(`#source-tabs [data-count="${key}"]`);
    if(el)el.textContent=typeof counts[key]==='number'?String(counts[key]):'';
  }
}
function renderExpandedTerms(expandedTerms,aiExpanded){
  const box=$('expanded-terms');
  if(!box)return;
  const zh=Array.isArray(expandedTerms?.zh)?expandedTerms.zh.slice(0,8):[];
  const en=Array.isArray(expandedTerms?.en)?expandedTerms.en.slice(0,3):[];
  const terms=[...zh,...en];
  if(!terms.length){box.hidden=true;box.replaceChildren();return;}
  const frag=document.createDocumentFragment();
  frag.append(element('span','expanded-label',aiExpanded?'✳ AI 联想热词':'✳ 相关热词'));
  for(const term of terms){
    const btn=element('button','term-pill',term);
    btn.type='button';
    btn.onclick=()=>{$('search-query').value=term;setActiveSourceTab('all');search(false);};
    frag.append(btn);
  }
  box.replaceChildren(frag);
  box.hidden=false;
}
function openWarehouse(query){$('warehouse').hidden=false;$('search-query').value=query||$('search-query').value||'开心';setActiveSourceTab('all');$('warehouse').scrollIntoView({behavior:'smooth'});search(false);}
$('open-gallery').onclick=()=>openWarehouse('开心');$('search-related').onclick=()=>openWarehouse($('prompt').value.trim()||'开心');
$('open-saved').onclick=()=>{$('saved-section').hidden=false;renderSaved();$('saved-section').scrollIntoView({behavior:'smooth'});};
$('about').onclick=()=>$('about-dialog').showModal();
function archiveCard(item){
  const origin=item.originUrl||item.source||'';
  const sourceLabel=item.sourceName||'ChineseBQB';
  const data={id:`resource-${item.id}`,text:'',title:item.title,image:item.url,originalUrl:item.url,animated:Boolean(item.animated),source:sourceLabel,sourceUrl:origin,kind:'cat',mood:'happy'};
  const article=element('article','meme-card');const picture=element('button','meme-picture');picture.type='button';picture.setAttribute('aria-label',`使用表情：${item.title}`);
  const img=element('img');img.src=item.url;img.alt=item.title;img.loading='lazy';
  img.onerror=()=>{
    if(!img.dataset.retried){img.dataset.retried='1';setTimeout(()=>{img.src=`${item.url}${item.url.includes('?')?'&':'?'}r=1`;},350);return;}
    picture.replaceChildren(element('span','meme-error','素材暂时加载失败\n点击后重试'));
  };picture.append(img);picture.onclick=()=>openEditor(data);if(item.animated)picture.append(element('span','image-badge','GIF'));else if(item.sourceType==='global')picture.append(element('span','image-badge global-badge',sourceLabel==='justmeme.wtf'?'全球热梗':'Memegen'));article.append(picture);
  const tools=element('div','meme-card-tools');const label=element('span','meme-label',item.title);label.title=item.title;tools.append(label);
  if(origin){const a=element('a','source-link',sourceLabel);a.href=origin;a.target='_blank';a.rel='noopener noreferrer';tools.append(a);}
  article.append(tools);return article;
}
async function search(more=false){
  const q=$('search-query').value.trim();if(!q){toast('写个关键词再找图吧');return;}
  const revision=++searchRevision;const offset=more?searchOffset:0;if(!more){searchQuery=q;searchOffset=0;}
  $('search-status').textContent=more?'正在加载更多表情…':'正在多源图库里翻翻找找…';$('load-more').disabled=true;
  try{
    const response=await fetch(`/api/search?q=${encodeURIComponent(searchQuery)}&offset=${offset}&source=${encodeURIComponent(searchSource)}`,{signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error('图库暂时没接上');
    const data=await response.json();if(revision!==searchRevision)return;
    if(data.catalogCount&&$('archive-size'))$('archive-size').textContent=`${data.catalogCount.toLocaleString()}+ 索引 · 多源实时搜图`;
    updateSourceCounts(data.counts);
    renderExpandedTerms(data.expandedTerms,data.aiExpanded);
    const cards=data.items.map(archiveCard);
    if(more)$('archive-results').append(...cards);else $('archive-results').replaceChildren(...cards);
    searchOffset=offset+data.items.length;searchTotal=data.total;
    const sourceText={all:'全部来源',cn:'中文表情',gif:'动图 GIF',global:'全球梗图'}[searchSource]||'全部来源';
    $('search-status').textContent=data.total?`[${sourceText}] 找到 ${data.total} 张相关表情，已展示 ${searchOffset} 张${data.aiExpanded?'（已启用 AI 双语扩词）':''}。`:`[${sourceText}] 暂时没有匹配的素材。可以切换来源标签，或试试「老板画饼」「无语」「CPU烧了」。`;
    const remaining=Math.max(0,searchTotal-searchOffset);
    $('load-more').textContent=remaining>0?`加载更多（还有 ${remaining} 张）↓`:'加载更多 ↓';
    $('load-more').hidden=!data.hasMore;
  }catch(error){if(revision===searchRevision)$('search-status').textContent='图库暂时没接上，请稍后重试。';}finally{if(revision===searchRevision)$('load-more').disabled=false;}
}
document.querySelectorAll('#source-tabs [data-source]').forEach(btn=>btn.onclick=()=>{
  setActiveSourceTab(btn.dataset.source);
  if($('search-query').value.trim())search(false);
});
$('search-form').onsubmit=e=>{e.preventDefault();search(false);};$('load-more').onclick=()=>search(true);

renderMeme($('hero-panda'),samples[0]);renderMeme($('hero-cat'),samples[1],{bg:'#fff9e8'});renderGrid($('results'),items);updateCount();
