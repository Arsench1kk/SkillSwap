/* Original textured-koi rig. Concepts: chained spine and smooth contour studies,
 * https://www.youtube.com/watch?v=qlfh_rv6khY and https://raybb.dev/blog/hello-koi
 * No source code copied. Sprite artwork generated specifically for this preview. */
(() => {
  const canvas=document.querySelector('#koi'), button=document.querySelector('#motion-toggle');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const state=window.skillSwapKoi={ready:false,time:2.5,paused:reduce.matches,error:null};
  const container=canvas.parentElement;
  function fallback(reason){canvas.hidden=true;container.classList.remove('koi-ready');canvas.dataset.rendered='false';state.ready=false;state.error=reason;}
  try {
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
  if(!gl){fallback('unavailable');return;}
  const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
  const program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,`attribute vec2 position;attribute vec2 uv;varying vec2 texcoord;uniform vec2 resolution;uniform vec2 passOffset;void main(){vec2 p=(position+passOffset)/resolution*2.0-1.0;gl_Position=vec4(p.x,-p.y,0.0,1.0);texcoord=uv;}`));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`precision mediump float;
    varying vec2 texcoord;uniform sampler2D art;uniform sampler2D pondBed;
    uniform vec2 canvasSize;uniform vec2 canvasOffset;uniform vec2 viewportSize;uniform float canvasDPR;uniform float shadowPass;
    ${window.skillSwapWater?.field||''}
    vec4 skin(vec2 uv){vec4 c=texture2D(art,uv);return vec4(c.rgb*c.a,c.a);}
    void main(){
      vec2 p=vec2(gl_FragCoord.x,canvasSize.y-gl_FragCoord.y)/canvasDPR+canvasOffset;
      vec3 w=waterField(p);vec2 uv=texcoord+w.xy*.0035;
      if(shadowPass>.5){
        // Project the animated silhouette onto the nearby shallow bed.
        // Broad alpha sampling preserves transparent fin shadows and soft edges.
        vec2 r=vec2(.006,.009);
        float a=texture2D(art,uv).a*.20;
        a+=(texture2D(art,uv+vec2(r.x,0.)).a+texture2D(art,uv-vec2(r.x,0.)).a+texture2D(art,uv+vec2(0.,r.y)).a+texture2D(art,uv-vec2(0.,r.y)).a)*.12;
        a+=(texture2D(art,uv+r).a+texture2D(art,uv-r).a+texture2D(art,uv+vec2(r.x,-r.y)).a+texture2D(art,uv+vec2(-r.x,r.y)).a)*.08;
        a*=.19*(1.-surfaceReflection(p)*.15);
        gl_FragColor=vec4(vec3(.20,.28,.30)*a,a);return;
      }
      // Premultiplied sampling softens the submerged edge without dark halos.
      vec2 soften=vec2(.00046,.00065);
      vec4 c=skin(uv)*.52;
      c+=(skin(uv+vec2(soften.x,0.))+skin(uv-vec2(soften.x,0.))+skin(uv+vec2(0.,soften.y))+skin(uv-vec2(0.,soften.y)))*.12;
      c.rgb/=max(c.a,.001);
      vec2 bedUV=(p/viewportSize-.5)*(viewportSize/max(viewportSize.x,viewportSize.y))+.5;
      vec3 bed=texture2D(pondBed,bedUV+w.xy/max(viewportSize.x,viewportSize.y)*2.6).rgb;
      float gray=dot(bed,vec3(.2126,.7152,.0722));bed=mix(vec3(gray),bed,.3);
      vec3 waterColor=mix(vec3(.72,.82,.85),bed,.35);
      c.rgb=mix(c.rgb,waterColor,.16);
      // The very same broad surface reflections cross both bottom and fish.
      c.rgb=mix(c.rgb,vec3(.86,.92,.94),surfaceReflection(p)*.29);
      c.rgb+=w.z*.10;c.a*=.94;
      gl_FragColor=vec4(c.rgb*c.a,c.a);
    }`));
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const cols=20,rows=100,vertices=new Float32Array((cols+1)*(rows+1)*4),indices=[];
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+cols+1;indices.push(a,b,a+1,b,b+1,a+1);}
  const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  const vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,vertices.byteLength,gl.DYNAMIC_DRAW);
  for(const [name,offset]of[['position',0],['uv',8]]){const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,16,offset);}
  const resolution=gl.getUniformLocation(program,'resolution');
  const shadowMode=gl.getUniformLocation(program,'shadowPass'),passOffset=gl.getUniformLocation(program,'passOffset');
  const waterUniforms={time:gl.getUniformLocation(program,'waterTime'),waves:gl.getUniformLocation(program,'ripples[0]'),size:gl.getUniformLocation(program,'canvasSize'),offset:gl.getUniformLocation(program,'canvasOffset'),dpr:gl.getUniformLocation(program,'canvasDPR'),viewport:gl.getUniformLocation(program,'viewportSize')};
  let screenOffset=[0,0];
  function locate(){const r=canvas.getBoundingClientRect(),p=document.querySelector('.pond-environment').getBoundingClientRect();screenOffset=[r.left-p.left,r.top-p.top];}
  addEventListener('scroll',locate,{passive:true});

  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  let width=1,height=1,t=2.5,last=0,raf=0,paused=button.getAttribute('aria-pressed')==='true'||reduce.matches,inView=true,ready=false,scroll=0,targetScroll=0;
  const bedTexture=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,bedTexture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([204,219,223,255]));
  for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.uniform1i(gl.getUniformLocation(program,'pondBed'),1);gl.uniform1i(gl.getUniformLocation(program,'art'),0);
  const bedImage=new Image();bedImage.onload=()=>{gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,bedTexture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bedImage);gl.activeTexture(gl.TEXTURE0);draw();};bedImage.src='pond-overhead.jpg';gl.activeTexture(gl.TEXTURE0);
  let artRatio=.5; // Half an atlas's width divided by full height; set from loaded image.
  function resize(){const box=canvas.getBoundingClientRect();width=box.width;height=box.height;const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);gl.viewport(0,0,canvas.width,canvas.height);gl.uniform2f(resolution,width,height);locate();draw();}
  function drawFish(phase,half,shadow=false){
    const scale=Math.min(width,height)/680;
    gl.uniform1f(shadowMode,shadow?1:0);gl.uniform2f(passOffset,shadow?5*scale:0,shadow?9*scale:0);
    const radius=174+Math.sin(scroll*Math.PI)*14;
    // Periodic speed modulation adds a gentle stroke/glide cadence, never a stop.
    const orbit=t*.115+.024*Math.sin(t*.72)+phase+scroll*.32;
    const bodyLength=370;
    const centerX=width/2,centerY=height/2;
    const path=[];
    let x=400+radius*Math.cos(orbit),y=400+radius*Math.sin(orbit);
    for(let r=0;r<=rows;r++){
      const v=r/rows;
      // The skull is stable. Flexion grows progressively toward the tail stock.
      const envelope=Math.pow(Math.max(0,(v-.2)/.8),1.65);
      const stroke=Math.sin(t*2.25-v*6.6+phase*.35);
      const bend=orbit+Math.PI/2-v*bodyLength/radius + envelope*.20*stroke;
      const nx=-Math.sin(bend),ny=Math.cos(bend);
      path.push({x,y,nx,ny,bend});
      x-=Math.cos(bend)*bodyLength/rows;y-=Math.sin(bend)*bodyLength/rows;
    }
    let k=0;
    for(let r=0;r<=rows;r++){
      const v=r/rows,p=path[r];
      for(let c=0;c<=cols;c++){
        const u=c/cols,side=u-.5;
        const pectoral=Math.exp(-Math.pow((v-.37)/.14,2));
        const sideStroke=Math.sin(t*1.65+phase*.23+(side>0?.55:0));
        // Fin edges lag the body; the center of the body is almost unaffected.
        const edgeWeight=Math.pow(Math.abs(side)*2,2.2);
        const flutter=(pectoral*sideStroke*.10+Math.pow(v,5)*Math.sin(t*2.25-v*7.5+.65)*.16)*edgeWeight;
        const lateral=side*bodyLength*artRatio*(1+flutter);
        const drag=pectoral*edgeWeight*sideStroke*2.8;
        vertices[k++]=centerX+(p.x-400+p.nx*lateral+Math.cos(p.bend)*drag)*scale;
        vertices[k++]=centerY+(p.y-400+p.ny*lateral+Math.sin(p.bend)*drag)*scale;
        vertices[k++]=half*.5+u*.5;vertices[k++]=v;
      }
    }
    gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
  }
  function draw(){if(!ready)return;state.time=t;
    const water=window.skillSwapWater;gl.uniform1f(waterUniforms.time,water?.time||0);if(water)gl.uniform4fv(waterUniforms.waves,water.waves);gl.uniform2f(waterUniforms.size,canvas.width,canvas.height);gl.uniform2f(waterUniforms.offset,...screenOffset);gl.uniform1f(waterUniforms.dpr,canvas.width/width);const pondBounds=document.querySelector('.pond-environment').getBoundingClientRect();gl.uniform2f(waterUniforms.viewport,pondBounds.width,pondBounds.height);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);drawFish(.72,0,true);drawFish(Math.PI+.72,1,true);drawFish(.72,0);drawFish(Math.PI+.72,1);canvas.dataset.shadows="true";canvas.dataset.rendered='true';}
  function tick(now){raf=0;if(paused||!inView||document.hidden||!ready)return;const dt=last?Math.min((now-last)/1000,.05):0;last=now;t+=dt;scroll+=(targetScroll-scroll)*(1-Math.exp(-3*dt));draw();raf=requestAnimationFrame(tick);}
  function start(){if(!paused&&inView&&!document.hidden&&ready&&!raf){last=0;raf=requestAnimationFrame(tick);}}
  function pause(value){paused=Boolean(value);state.paused=paused;cancelAnimationFrame(raf);raf=0;last=0;draw();start();}
  state.setPaused=pause;
  state.capturePoster=()=>{draw();return ready?canvas.toDataURL('image/png'):null;};
  new MutationObserver(()=>pause(button.getAttribute('aria-pressed')==='true')).observe(button,{attributes:true,attributeFilter:['aria-pressed']});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;}else start();});
  new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;if(!inView){cancelAnimationFrame(raf);raf=0;}else start();}).observe(canvas);
  let scheduled=false;addEventListener('scroll',()=>{if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;targetScroll=Math.min(1,scrollY/innerHeight);});},{passive:true});
  new ResizeObserver(resize).observe(canvas);
  const image=new Image();image.onload=()=>{artRatio=image.naturalWidth/2/image.naturalHeight;gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);ready=true;state.ready=true;state.error=null;canvas.hidden=false;container.classList.add('koi-ready');resize();pause(button.getAttribute('aria-pressed')==='true');};image.onerror=()=>fallback('image-unavailable');image.src='koi-atlas.png';
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();cancelAnimationFrame(raf);raf=0;ready=false;fallback('context-lost');});
  canvas.addEventListener('webglcontextrestored',()=>location.reload());
  } catch(error){fallback(String(error));}
})();
