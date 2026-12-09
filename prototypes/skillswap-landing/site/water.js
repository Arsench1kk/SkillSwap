/* Shared art-directed surface for the pond and submerged koi. No dependencies. */
(() => {
  const pond=document.querySelector('.pond-environment');
  const art=document.querySelector('.koi-artwork');
  const hero=document.querySelector('.hero-screen');
  const control=document.querySelector('#motion-toggle');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const waves=new Float32Array(24);for(let i=0;i<6;i++)waves[i*4+2]=-100;
  const field=`
    uniform float waterTime;
    uniform vec4 ripples[6];
    vec3 waterField(vec2 p){
      float t=waterTime;
      vec2 n=vec2(sin(p.x*.012+p.y*.008+t*.48)+.5*sin(p.y*.022-t*.37),cos(p.y*.014-p.x*.006+t*.39)+.45*cos(p.x*.025+t*.28))*.32;
      float shine=0.0;
      for(int i=0;i<6;i++){
        float age=t-ripples[i].z;
        if(age>=0.0&&age<4.5){
          vec2 delta=p-ripples[i].xy;float d=length(delta);float ring=d-age*85.0;
          float env=exp(-pow(ring/26.0,2.0))*exp(-age*.62)*ripples[i].w;
          n+=delta/max(d,1.0)*sin(ring*.23)*env*2.0;
          shine+=cos(ring*.23)*env;
        }
      }
      float caustic=pow(.5+.5*sin(p.x*.029+p.y*.018+t*.43+sin(p.y*.016-t*.21)),14.0);
      return vec3(n,shine*.45+caustic*.22);
    }
    float surfaceReflection(vec2 p){
      float phase=p.x*.009+p.y*.013+waterTime*.21+sin(p.y*.004-waterTime*.12)*1.3;
      return smoothstep(.30,.96,.5+.5*sin(phase))*.65 + pow(.5+.5*sin(phase*2.1+waterTime*.16),16.0)*.35;
    }`;
  const state=window.skillSwapWater={time:0,waves,field,paused:reduced.matches,setPaused:pause};
  const surface=document.createElement('canvas');surface.className='pond-water';surface.setAttribute('aria-hidden','true');pond.append(surface);
  const overlay=document.createElement('canvas');overlay.className='water-reflections';overlay.setAttribute('aria-hidden','true');hero.append(overlay);
  const ink=overlay.getContext('2d');
  const gl=surface.getContext('webgl',{alpha:true,antialias:false,preserveDrawingBuffer:true});
  let program,buffer,texture,uniforms,loaded=false,width=1,height=1,raf=0,last=0,slot=0,dirty=true;
  let focus=[0,0,560,520],inView=false;
  state.bounds={left:0,top:0,width:1,height:1};state.visible=false;
  function compile(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
  if(gl){
    program=gl.createProgram();
    gl.attachShader(program,compile(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(program,compile(gl.FRAGMENT_SHADER,`precision mediump float;uniform sampler2D pondImage;uniform vec2 viewport;uniform vec2 pixelSize;uniform vec4 focus;${field}
      vec2 imageUV(vec2 pixel){vec2 scale=viewport/max(viewport.x,viewport.y);return (pixel/viewport-.5)*scale+.5;}
      void main(){vec2 cssPixel=gl_FragCoord.xy*pixelSize;vec2 p=vec2(cssPixel.x,viewport.y-cssPixel.y);vec3 water=waterField(p);vec2 uv=imageUV(p+water.xy*2.6);
        float d=length((p-focus.xy)/focus.zw);float blur=4.0*smoothstep(.38,1.,d);vec2 q=vec2(blur/max(viewport.x,viewport.y));
        vec3 col=texture2D(pondImage,uv).rgb*.4;
        col+=(texture2D(pondImage,uv+vec2(q.x,0)).rgb+texture2D(pondImage,uv-vec2(q.x,0)).rgb+texture2D(pondImage,uv+vec2(0,q.y)).rgb+texture2D(pondImage,uv-vec2(0,q.y)).rgb)*.15;
        float gray=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(gray),col,.3);col+=water.z*.065;col=mix(col,vec3(.86,.92,.94),surfaceReflection(p)*.20);
        gl_FragColor=vec4(col,1.);
      }`));
    gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
    buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
    const a=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
    uniforms={size:gl.getUniformLocation(program,'viewport'),pixelSize:gl.getUniformLocation(program,'pixelSize'),focus:gl.getUniformLocation(program,'focus'),time:gl.getUniformLocation(program,'waterTime'),waves:gl.getUniformLocation(program,'ripples[0]')};
    texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    const im=new Image();im.onload=()=>{gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);loaded=true;pond.classList.add('water-ready');resize();start();};im.src='pond-overhead.jpg';
    surface.addEventListener('webglcontextlost',e=>{e.preventDefault();loaded=false;pond.classList.remove('water-ready');});
  }
  function geometry(){const r=art.getBoundingClientRect(),p=pond.getBoundingClientRect();state.bounds={left:p.left,top:p.top,width:p.width,height:p.height};const css=getComputedStyle(pond);focus=[r.left-p.left+r.width/2,r.top-p.top+r.height/2,parseFloat(css.getPropertyValue('--pond-radius-x')),parseFloat(css.getPropertyValue('--pond-radius-y'))];dirty=false;}
  function resize(){const box=pond.getBoundingClientRect();width=Math.max(1,Math.round(box.width));height=Math.max(1,Math.round(box.height));
    // Bound the soft background shader's fill cost while preserving CSS coordinates.
    const scale=Math.min(1,Math.sqrt(620000/(width*height)));
    surface.width=Math.max(1,Math.round(width*scale));surface.height=Math.max(1,Math.round(height*scale));overlay.width=width;overlay.height=height;
    if(gl){gl.viewport(0,0,surface.width,surface.height);gl.uniform2f(uniforms.size,width,height);gl.uniform2f(uniforms.pixelSize,width/surface.width,height/surface.height);}dirty=true;draw();}
  function draw(){if(dirty)geometry();
    if(gl&&loaded){gl.uniform1f(uniforms.time,state.time);gl.uniform4fv(uniforms.waves,waves);gl.uniform4fv(uniforms.focus,focus);gl.drawArrays(gl.TRIANGLES,0,6);surface.dataset.rendered='true';}
    ink.clearRect(0,0,width,height);
    // Surface highlights run above both fish and page, without moving text.
    for(let i=0;i<6;i++){const at=i*4,age=state.time-waves[at+2];if(age<=0||age>4.5)continue;
      const fade=Math.exp(-age*.8)*waves[at+3];
      for(let ring=0;ring<3;ring++){const radius=age*85-ring*13;if(radius<2)continue;
        ink.lineWidth=.85;ink.strokeStyle=`rgba(255,255,255,${.26*fade/(ring+1)})`;ink.beginPath();ink.ellipse(waves[at],waves[at+1],radius,radius*.94,0,0,Math.PI*2);ink.stroke();
        ink.lineWidth=.65;ink.strokeStyle=`rgba(65,102,125,${.10*fade/(ring+1)})`;ink.beginPath();ink.ellipse(waves[at],waves[at+1]+1.5,radius+1,radius*.94,0,0,Math.PI*2);ink.stroke();
      }
    }
  }
  function tick(now){raf=0;if(state.paused||document.hidden||!inView)return;const dt=last?Math.min((now-last)/1000,.05):0;last=now;state.time+=dt;draw();raf=requestAnimationFrame(tick);}
  function start(){if(!state.paused&&!document.hidden&&inView&&!raf){last=0;raf=requestAnimationFrame(tick);}}
  function pause(value){state.paused=value;cancelAnimationFrame(raf);raf=0;draw();start();}
  let px=-100,py=-100,emitted=-100;
  function ripple(e,strong=false){if(state.paused||document.hidden||!inView||reduced.matches)return;if(e.pointerType==='touch'&&!strong)return;
    const box=hero.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)return;
    const x=e.clientX-box.left,y=e.clientY-box.top;
    const distance=Math.hypot(x-px,y-py);if(!strong&&(state.time-emitted<.065||distance<16))return;
    const at=(slot++%6)*4;waves[at]=x;waves[at+1]=y;waves[at+2]=state.time;waves[at+3]=strong?1.4:Math.min(.95,.35+distance/160);px=x;py=y;emitted=state.time;
    overlay.dataset.interactions=String(slot);
  }
  addEventListener('pointermove',e=>ripple(e),{passive:true});addEventListener('pointerdown',e=>ripple(e,true),{passive:true});
  addEventListener('resize',resize);addEventListener('scroll',()=>{dirty=true;},{passive:true});
  new ResizeObserver(resize).observe(hero);
  new IntersectionObserver(entries=>{const entry=entries[0];inView=entry.isIntersecting&&entry.intersectionRect.width>0&&entry.intersectionRect.height>0;state.visible=inView;if(!inView){cancelAnimationFrame(raf);raf=0;last=0;}else{dirty=true;start();}},{threshold:[0,.001]}).observe(hero);
  new MutationObserver(()=>pause(control.getAttribute('aria-pressed')==='true')).observe(control,{attributes:true,attributeFilter:['aria-pressed']});
  reduced.addEventListener('change',()=>pause(reduced.matches));document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;}else start();});
  resize();start();
})();
