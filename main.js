const $=id=>document.getElementById(id);
let items=[];
let activeCropId=null;
let nextId=1;

const layoutGrid=$('layoutGrid');
const controls=['columns','gap','radius','bg','tileSize'];
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

function positionTileMenu(menu){
  const trigger=menu.querySelector('.menu-trigger');
  const panel=menu.querySelector('.tile-menu-items');
  if(!trigger||!panel)return;
  const triggerRect=trigger.getBoundingClientRect();
  const panelRect=panel.getBoundingClientRect();
  const left=clamp(triggerRect.left,8,Math.max(8,window.innerWidth-panelRect.width-8));
  let top=triggerRect.bottom+4;
  if(top+panelRect.height>window.innerHeight-8){
    top=Math.max(8,triggerRect.top-panelRect.height-4);
  }
  panel.style.left=left+'px';
  panel.style.top=top+'px';
}

function computeCropRect(naturalWidth,naturalHeight,destSize,xPercent,yPercent,zoom){
  const baseScale=Math.max(destSize/naturalWidth,destSize/naturalHeight);
  const baseW=naturalWidth*baseScale;
  const baseH=naturalHeight*baseScale;
  const drawW=baseW*zoom;
  const drawH=baseH*zoom;
  const maxOffsetX=Math.max(0,drawW-destSize);
  const maxOffsetY=Math.max(0,drawH-destSize);
  const offsetX=-maxOffsetX*(clamp(xPercent,0,100)/100);
  const offsetY=-maxOffsetY*(clamp(yPercent,0,100)/100);
  const scale=drawW/naturalWidth;
  const sx=clamp(-offsetX/scale,0,Math.max(0,naturalWidth-destSize/scale));
  const sy=clamp(-offsetY/scale,0,Math.max(0,naturalHeight-destSize/scale));
  const sw=Math.min(naturalWidth,destSize/scale);
  const sh=Math.min(naturalHeight,destSize/scale);
  return {sx,sy,sw,sh,drawW,drawH,offsetX,offsetY};
}

function applyTileMediaTransform(item,mediaEl,tileEl){
  if(!item.naturalWidth||!item.naturalHeight)return;
  const size=tileEl.clientWidth||300;
  const {drawW,drawH,offsetX,offsetY}=computeCropRect(
    item.naturalWidth,item.naturalHeight,size,item.x,item.y,item.zoom
  );
  mediaEl.style.width=drawW+'px';
  mediaEl.style.height=drawH+'px';
  mediaEl.style.transform=`translate3d(${offsetX}px,${offsetY}px,0)`;
}

function moveItem(from,to){
  if(to<0||to>=items.length||from===to)return;
  const [moved]=items.splice(from,1);
  items.splice(to,0,moved);
  render();
}

function removeItem(index){
  const target=items[index];
  if(!target)return;
  URL.revokeObjectURL(target.url);
  if(activeCropId===target.id)activeCropId=null;
  items.splice(index,1);
  render();
}

function attachDragCrop(tileEl,item,syncSliders){
  let dragging=false;
  let startX=0,startY=0,startItemX=50,startItemY=50;

  tileEl.addEventListener('pointerdown',e=>{
    if(e.target.closest('button'))return;
    if(activeCropId!==item.id)return;
    if(e.pointerType==='mouse'&&e.button!==0)return;
    dragging=true;
    startX=e.clientX;
    startY=e.clientY;
    startItemX=item.x;
    startItemY=item.y;
    tileEl.classList.add('dragging');
    tileEl.setPointerCapture(e.pointerId);
    e.preventDefault();
  });

  tileEl.addEventListener('pointermove',e=>{
    if(!dragging)return;
    const size=tileEl.clientWidth||1;
    const {drawW,drawH}=computeCropRect(
      item.naturalWidth||size,item.naturalHeight||size,size,item.x,item.y,item.zoom
    );
    const maxOffsetX=Math.max(0,drawW-size);
    const maxOffsetY=Math.max(0,drawH-size);
    const dx=e.clientX-startX;
    const dy=e.clientY-startY;
    if(maxOffsetX>0){
      item.x=clamp(startItemX-(dx/maxOffsetX)*100,0,100);
    }
    if(maxOffsetY>0){
      item.y=clamp(startItemY-(dy/maxOffsetY)*100,0,100);
    }
    syncSliders();
    const mediaEl=tileEl.querySelector('.tile-media');
    if(mediaEl)applyTileMediaTransform(item,mediaEl,tileEl);
  });

  const endDrag=e=>{
    if(!dragging)return;
    dragging=false;
    tileEl.classList.remove('dragging');
    if(tileEl.hasPointerCapture(e.pointerId))tileEl.releasePointerCapture(e.pointerId);
  };
  tileEl.addEventListener('pointerup',endDrag);
  tileEl.addEventListener('pointercancel',endDrag);
}

function render(){
  const cols=Number($('columns').value);
  const gap=clamp(Number($('gap').value)||0,0,100);
  const radius=clamp(Number($('radius').value)||0,0,100);

  layoutGrid.innerHTML='';
  layoutGrid.style.gridTemplateColumns='1fr';
  layoutGrid.style.gap=gap+'px';
  layoutGrid.style.background=$('bg').value;
  layoutGrid.style.padding=gap+'px';

  if(!items.length){
    layoutGrid.innerHTML='<div class="empty">ここに画像が並びます</div>';
    $('status').textContent='画像を選択してください';
    $('openExportModal').disabled=true;
    $('clear').disabled=true;
    return;
  }

  const mediaRefs=[];
  const rows=[];
  let activeCropPanel=null;

  items.forEach((item,index)=>{
    const isCropOpen=activeCropId===item.id;
    const rowIndex=Math.floor(index/cols);
    if(!rows[rowIndex]){
      rows[rowIndex]=document.createElement('div');
      rows[rowIndex].className='tile-row';
      rows[rowIndex].style.gridTemplateColumns=`repeat(${cols},minmax(0,1fr))`;
      rows[rowIndex].style.gap=gap+'px';
    }
    const card=document.createElement('div');
    card.className='tile-card';

    const tile=document.createElement('div');
    tile.className='tile'+(isCropOpen?' crop-active':'');
    tile.style.borderRadius=radius+'px';

    const num=document.createElement('span');
    num.className='num';
    num.textContent=index+1;

    const overlay=document.createElement('div');
    overlay.className='tile-overlay';

    const menu=document.createElement('details');
    menu.className='tile-menu';
    menu.addEventListener('toggle',()=>{
      card.classList.toggle('menu-open',menu.open);
      if(menu.open)positionTileMenu(menu);
    });

    const menuTrigger=document.createElement('summary');
    menuTrigger.className='icon-btn menu-trigger';
    menuTrigger.textContent='⋯';
    menuTrigger.setAttribute('aria-label',`${item.name}の操作`);
    menu.append(menuTrigger);

    const menuItems=document.createElement('div');
    menuItems.className='tile-menu-items';

    const addMenuButton=(label,onClick,options={})=>{
      const button=document.createElement('button');
      button.type='button';
      button.className='menu-item'+(options.className?' '+options.className:'');
      button.textContent=label;
      if(options.disabled)button.disabled=true;
      button.addEventListener('click',e=>{
        e.stopPropagation();
        menu.open=false;
        onClick();
      });
      menuItems.append(button);
    };

    addMenuButton('上へ',()=>moveItem(index,index-1),{disabled:index===0});
    addMenuButton('下へ',()=>moveItem(index,index+1),{disabled:index===items.length-1});
    addMenuButton(isCropOpen?'トリミング調整を閉じる':'トリミング調整',()=>{
      activeCropId=isCropOpen?null:item.id;
      render();
    });
    addMenuButton('削除',()=>removeItem(index),{className:'danger'});
    menu.append(menuItems);
    overlay.append(menu);

    const media=document.createElement('img');
    media.className='tile-media';
    media.src=item.url;
    media.alt=item.name;
    media.draggable=false;
    media.addEventListener('load',()=>{
      item.naturalWidth=media.naturalWidth;
      item.naturalHeight=media.naturalHeight;
      applyTileMediaTransform(item,media,tile);
    });

    tile.append(media,num);
    card.append(tile,overlay);

    const cropPanel=document.createElement('div');
    cropPanel.className='crop-panel';
    cropPanel.hidden=!isCropOpen;

    const cropHead=document.createElement('div');
    cropHead.className='crop-header';
    cropHead.innerHTML='<span>トリミング調整</span>';

    const cropActions=document.createElement('div');
    cropActions.className='crop-actions';

    const resetBtn=document.createElement('button');
    resetBtn.type='button';
    resetBtn.className='crop-mini-btn';
    resetBtn.textContent='リセット';
    resetBtn.addEventListener('click',()=>{
      item.x=50;item.y=50;item.zoom=1;
      syncSliders();
      applyTileMediaTransform(item,media,tile);
    });

    const closeCropBtn=document.createElement('button');
    closeCropBtn.type='button';
    closeCropBtn.className='crop-mini-btn';
    closeCropBtn.textContent='閉じる';
    closeCropBtn.addEventListener('click',()=>{
      activeCropId=null;
      render();
    });

    cropActions.append(resetBtn,closeCropBtn);
    cropHead.append(cropActions);
    cropPanel.append(cropHead);

    const sliderUpdaters=[];
    const addSlider=(labelText,key,min,max,step,unit,formatter)=>{
      const row=document.createElement('div');
      row.className='crop-row';
      const lbl=document.createElement('label');
      const val=document.createElement('span');
      val.className='crop-value';
      lbl.append(labelText,val);
      const input=document.createElement('input');
      input.type='range';
      input.min=min;input.max=max;input.step=step;input.value=item[key];
      const sync=()=>{
        input.value=item[key];
        val.textContent=formatter?formatter(item[key]):Math.round(item[key])+unit;
      };
      sync();
      sliderUpdaters.push(sync);
      input.addEventListener('input',()=>{
        item[key]=Number(input.value);
        sync();
        applyTileMediaTransform(item,media,tile);
      });
      row.append(lbl,input);
      cropPanel.append(row);
    };

    addSlider('拡大縮小','zoom',1,3,0.05,'x',v=>v.toFixed(2)+'x');
    addSlider('左右位置','x',0,100,1,'%');
    addSlider('上下位置','y',0,100,1,'%');

    const syncSliders=()=>sliderUpdaters.forEach(fn=>fn());
    attachDragCrop(tile,item,syncSliders);

    if(isCropOpen)activeCropPanel=cropPanel;
    rows[rowIndex].append(card);
    mediaRefs.push({item,media,tile});
  });

  if(activeCropPanel){
    const activeCropRow=Math.floor(items.findIndex(item=>item.id===activeCropId)/cols);
    rows[activeCropRow].append(activeCropPanel);
  }
  rows.forEach(row=>layoutGrid.append(row));

  requestAnimationFrame(()=>{
    mediaRefs.forEach(({item,media,tile})=>applyTileMediaTransform(item,media,tile));
  });

  $('status').textContent=`${items.length}枚の画像`;
  $('openExportModal').disabled=false;
  $('clear').disabled=false;
}

window.addEventListener('resize',()=>{
  document.querySelectorAll('.tile-menu[open]').forEach(positionTileMenu);
  if(!items.length)return;
  const tiles=layoutGrid.querySelectorAll('.tile');
  tiles.forEach((tile,i)=>{
    const media=tile.querySelector('.tile-media');
    if(media&&items[i])applyTileMediaTransform(items[i],media,tile);
  });
});

$('files').addEventListener('change',e=>{
  [...e.target.files].filter(f=>f.type.startsWith('image/')).forEach(file=>{
    items.push({
      id:nextId++,
      name:file.name,
      url:URL.createObjectURL(file),
      x:50,
      y:50,
      zoom:1,
      naturalWidth:0,
      naturalHeight:0
    });
  });
  e.target.value='';
  render();
});

controls.forEach(id=>$(id).addEventListener('input',render));

$('clear').addEventListener('click',()=>{
  items.forEach(x=>URL.revokeObjectURL(x.url));
  items=[];
  activeCropId=null;
  render();
});

async function drawExportCanvas(){
  const cols=Number($('columns').value);
  const gap=clamp(Number($('gap').value)||0,0,100);
  const radius=clamp(Number($('radius').value)||0,0,100);
  const size=Number($('tileSize').value);
  const rows=Math.ceil(items.length/cols);
  const width=cols*size+(cols+1)*gap;
  const height=rows*size+(rows+1)*gap;

  const canvas=$('exportCanvas');
  canvas.width=width;
  canvas.height=height;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=$('bg').value;
  ctx.fillRect(0,0,width,height);

  for(let i=0;i<items.length;i++){
    const item=items[i];
    const img=new Image();
    img.src=item.url;
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;});
    item.naturalWidth=img.naturalWidth;
    item.naturalHeight=img.naturalHeight;

    const x=gap+(i%cols)*(size+gap);
    const y=gap+Math.floor(i/cols)*(size+gap);
    const {sx,sy,sw,sh}=computeCropRect(img.naturalWidth,img.naturalHeight,size,item.x,item.y,item.zoom);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x,y,size,size,Math.min(radius,size/2));
    ctx.clip();
    ctx.drawImage(img,sx,sy,sw,sh,x,y,size,size);
    ctx.restore();
  }
}

const modal=$('modal');
function closeModal(){modal.classList.remove('open');}

$('openExportModal').addEventListener('click',async()=>{
  if(!items.length)return;
  $('openExportModal').disabled=true;
  try{
    await drawExportCanvas();
    modal.classList.add('open');
    $('fileName').focus();
  }catch{
    alert('プレビュー画像の生成に失敗しました。');
  }finally{
    $('openExportModal').disabled=false;
  }
});

$('closeModal').addEventListener('click',closeModal);
$('cancelModal').addEventListener('click',closeModal);
modal.addEventListener('click',e=>{if(e.target===modal)closeModal();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal.classList.contains('open'))closeModal();});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')document.querySelectorAll('.tile-menu[open]').forEach(menu=>{menu.open=false;});
});
document.addEventListener('pointerdown',e=>{
  document.querySelectorAll('.tile-menu[open]').forEach(menu=>{
    if(!menu.contains(e.target))menu.open=false;
  });
});

$('savePng').addEventListener('click',()=>{
  const canvas=$('exportCanvas');
  const rawName=($('fileName').value||'image-tiles').trim();
  const safeName=(rawName.replace(/\.png$/i,'')||'image-tiles').replace(/[\\/:*?"<>|]/g,'_');
  canvas.toBlob(blob=>{
    if(!blob){alert('画像の書き出しに失敗しました。');return;}
    const a=document.createElement('a');
    const url=URL.createObjectURL(blob);
    a.href=url;
    a.download=safeName+'.png';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  },'image/png');
});

render();
