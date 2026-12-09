// Keep the two pond layers aligned; move only their very broad detail mask.
(() => {
  const pond=document.querySelector('.pond-environment');
  const art=document.querySelector('.koi-artwork');
  if(!pond||!art)return;
  let queued=false;
  function update(){queued=false;const r=art.getBoundingClientRect(),p=pond.getBoundingClientRect();pond.style.setProperty('--pond-x',`${r.left-p.left+r.width/2}px`);pond.style.setProperty('--pond-y',`${r.top-p.top+r.height/2}px`);}
  function schedule(){if(queued)return;queued=true;requestAnimationFrame(update);}
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',schedule);
  new ResizeObserver(schedule).observe(art);
  update();
})();
