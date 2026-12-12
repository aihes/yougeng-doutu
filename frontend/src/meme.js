const imageCache=new Map();
export function loadImage(url){
  if(imageCache.has(url))return imageCache.get(url);
  const promise=new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>{imageCache.delete(url);reject(new Error('IMAGE_LOAD_FAILED'));};img.src=url;});
  imageCache.set(url,promise);return promise;
}
function path(ctx,points,fill,stroke='#252720',width=7){ctx.beginPath();points(ctx);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}}
function ellipse(ctx,x,y,rx,ry,fill,stroke=null,width=6){path(ctx,c=>c.ellipse(x,y,rx,ry,0,0,Math.PI*2),fill,stroke,width);}
function line(ctx,x1,y1,x2,y2,width=7,color='#252720'){path(ctx,c=>{c.moveTo(x1,y1);c.lineTo(x2,y2);},null,color,width);}
export function drawCharacter(ctx,kind='panda',mood='smug'){
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  const ink='#252720',cat=kind==='cat',fur=cat?'#ffd8a4':'#fff';
  // Original reaction characters, drawn as editable vector artwork.
  ellipse(ctx,257,441,132,18,'#e8e8df');
  ellipse(ctx,252,361,96,83,cat?'#f9c981':ink,ink,6);
  ellipse(ctx,207,376,28,61,cat?fur:ink,ink,6);ellipse(ctx,306,376,28,61,cat?fur:ink,ink,6);
  if(cat){
    path(ctx,c=>{c.moveTo(117,167);c.lineTo(121,66);c.quadraticCurveTo(125,50,142,63);c.lineTo(201,108);},fur,ink,7);
    path(ctx,c=>{c.moveTo(314,108);c.lineTo(371,62);c.quadraticCurveTo(391,49,393,71);c.lineTo(397,172);},fur,ink,7);
    path(ctx,c=>{c.moveTo(134,126);c.lineTo(136,80);c.lineTo(175,112);},'#e9a496',null);
    path(ctx,c=>{c.moveTo(337,113);c.lineTo(376,79);c.lineTo(378,133);},'#e9a496',null);
  }else{ellipse(ctx,148,113,49,48,ink);ellipse(ctx,361,110,49,48,ink);}
  path(ctx,c=>{c.moveTo(111,215);c.bezierCurveTo(108,129,172,89,254,94);c.bezierCurveTo(342,88,399,136,402,215);c.bezierCurveTo(419,310,349,358,256,360);c.bezierCurveTo(156,364,94,311,111,215);},fur,ink,7);
  if(cat){
    path(ctx,c=>{c.moveTo(238,99);c.lineTo(242,144);c.moveTo(260,98);c.lineTo(262,138);c.moveTo(282,103);c.lineTo(281,146);},null,'#d89d62',9);
    for(const side of [-1,1]){line(ctx,256+side*113,254,256+side*154,242,4);line(ctx,256+side*116,270,256+side*160,275,4);}
  }else{
    ctx.save();ctx.translate(191,218);ctx.rotate(-.27);ellipse(ctx,0,0,40,47,ink);ctx.restore();
    ctx.save();ctx.translate(319,218);ctx.rotate(.27);ellipse(ctx,0,0,40,47,ink);ctx.restore();
  }
  const eyeColor=cat?ink:'#fff';
  if(mood==='happy'){
    path(ctx,c=>{c.moveTo(169,221);c.quadraticCurveTo(190,195,212,219);c.moveTo(297,220);c.quadraticCurveTo(319,195,341,218);},null,eyeColor,8);
    path(ctx,c=>{c.moveTo(207,270);c.quadraticCurveTo(253,330,303,267);c.quadraticCurveTo(252,279,207,270);},ink,ink,4);
    path(ctx,c=>{c.moveTo(232,302);c.quadraticCurveTo(256,281,278,301);c.quadraticCurveTo(256,313,232,302);},'#f49a8e',null);
  }else if(mood==='tired'){
    line(ctx,169,226,211,230,7,eyeColor);line(ctx,299,229,340,225,7,eyeColor);
    line(ctx,172,242,209,245,3,cat?'#b38152':'#a1a298');line(ctx,301,245,337,241,3,cat?'#b38152':'#a1a298');
    path(ctx,c=>{c.moveTo(227,285);c.quadraticCurveTo(244,276,255,284);c.quadraticCurveTo(267,291,281,281);},null,ink,6);
    ctx.fillStyle='#839070';ctx.font='italic 32px Georgia';ctx.fillText('z',389,111);ctx.font='italic 24px Georgia';ctx.fillText('z',415,81);
  }else if(mood==='shocked'){
    ellipse(ctx,191,217,cat?19:17,24,cat?'#fff':eyeColor,cat?ink:null,4);ellipse(ctx,318,217,cat?19:17,24,cat?'#fff':eyeColor,cat?ink:null,4);
    ellipse(ctx,194,217,8,12,ink);ellipse(ctx,315,217,8,12,ink);ellipse(ctx,257,289,20,26,ink);
    line(ctx,170,165,207,157,6);line(ctx,301,156,337,164,6);
    for(const s of [-1,1]){line(ctx,256+s*175,179,256+s*190,160,5);line(ctx,256+s*185,205,256+s*209,199,5);}
  }else if(mood==='angry'){
    line(ctx,168,201,211,222,9,eyeColor);line(ctx,299,221,342,201,9,eyeColor);
    path(ctx,c=>{c.moveTo(220,290);c.quadraticCurveTo(251,269,286,291);},null,ink,7);
    path(ctx,c=>{c.moveTo(354,118);c.lineTo(355,137);c.lineTo(373,136);c.moveTo(365,113);c.lineTo(368,126);c.lineTo(384,126);},null,'#d8644e',5);
    line(ctx,151,282,170,287,3,'#d5765f');line(ctx,147,294,167,298,3,'#d5765f');
  }else if(mood==='sad'){
    path(ctx,c=>{c.moveTo(168,214);c.quadraticCurveTo(191,230,212,211);c.moveTo(299,211);c.quadraticCurveTo(320,229,340,214);},null,eyeColor,7);
    path(ctx,c=>{c.moveTo(229,298);c.quadraticCurveTo(255,274,282,298);},null,ink,6);
    for(const x of [185,325]){path(ctx,c=>{c.moveTo(x,244);c.quadraticCurveTo(x-21,279,x,286);c.quadraticCurveTo(x+21,278,x,244);},'#a6d8ee',null);}
  }else{
    ellipse(ctx,192,218,9,13,eyeColor);line(ctx,299,220,337,213,7,eyeColor);
    path(ctx,c=>{c.moveTo(217,282);c.quadraticCurveTo(263,308,302,271);},null,ink,7);
    line(ctx,165,170,207,165,6);line(ctx,301,164,341,177,6);
  }
  if(!['shocked','sad'].includes(mood)){ellipse(ctx,150,272,19,8,'#f1a89466');ellipse(ctx,360,272,19,8,'#f1a89466');}
  if(cat&&mood!=='shocked')path(ctx,c=>{c.moveTo(248,255);c.lineTo(260,255);c.lineTo(254,263);c.closePath();},'#b67c68',null);
  // Paws create a distinct silhouette for each reaction.
  if(mood==='shocked'){ellipse(ctx,128,312,31,43,fur,ink,6);ellipse(ctx,382,312,31,43,fur,ink,6);}
  else if(mood==='smug'){ctx.save();ctx.translate(347,347);ctx.rotate(-.7);ellipse(ctx,0,0,24,42,fur,ink,6);ctx.restore();line(ctx,341,306,343,278,7);}
  else{ellipse(ctx,207,400,38,23,fur,ink,6);ellipse(ctx,307,400,38,23,fur,ink,6);}
  ctx.restore();
}

function wrapText(ctx,text,maxWidth){
  const lines=[];for(const paragraph of text.split('\n')){let line='';for(const char of Array.from(paragraph)){if(ctx.measureText(line+char).width>maxWidth&&line){lines.push(line);line=char;}else line+=char;}lines.push(line);}return lines;
}

export async function renderMeme(canvas,item,options={}){
  const {fontSize=48,bg='#ffffff',layout='bottom'}=options;
  const ctx=canvas.getContext('2d');const size=canvas.width;ctx.save();ctx.setTransform(size/512,0,0,size/512,0,0);ctx.clearRect(0,0,512,512);ctx.fillStyle=bg;ctx.fillRect(0,0,512,512);
  let font=fontSize*2/3;ctx.font=`800 ${font}px 'PingFang SC','Microsoft YaHei',sans-serif`;
  let lines=wrapText(ctx,item.text||'',456);
  while(lines.length>3&&font>16){font-=2;ctx.font=`800 ${font}px 'PingFang SC','Microsoft YaHei',sans-serif`;lines=wrapText(ctx,item.text||'',456);}
  const lineHeight=font*1.34;const textHeight=lines.length?Math.max(92,lines.length*lineHeight+36):0;
  const imageHeight=layout==='overlay'?512:512-textHeight;const imageTop=layout==='top'?textHeight:0;
  if(item.image){
    let img;try{img=await loadImage(item.image);}catch(error){ctx.restore();throw error;}
    const ratio=Math.min(492/img.width,(imageHeight-16)/img.height);const w=img.width*ratio,h=img.height*ratio;
    ctx.drawImage(img,(512-w)/2,imageTop+(imageHeight-h)/2,w,h);
  }else{
    ctx.save();const scale=Math.min(1,imageHeight/460);ctx.translate((512-512*scale)/2,imageTop+Math.max(0,(imageHeight-460*scale)/2));ctx.scale(scale,scale);drawCharacter(ctx,item.kind,item.mood);ctx.restore();
  }
  ctx.font=`800 ${font}px 'PingFang SC','Microsoft YaHei',sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#191c17';ctx.lineJoin='round';
  const firstY=layout==='top'?textHeight/2-(lines.length-1)*lineHeight/2:512-textHeight/2-(lines.length-1)*lineHeight/2;
  lines.forEach((text,i)=>{if(layout==='overlay'){ctx.strokeStyle='#fff';ctx.lineWidth=8;ctx.strokeText(text,256,firstY+i*lineHeight);}ctx.fillText(text,256,firstY+i*lineHeight);});
  ctx.restore();return canvas;
}

export function blobFromCanvas(canvas){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('IMAGE_EXPORT_FAILED')),'image/png'));}
export async function downloadCanvas(canvas,name='yougeng-meme'){const blob=await blobFromCanvas(canvas);const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`${name}.png`;a.hidden=true;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
