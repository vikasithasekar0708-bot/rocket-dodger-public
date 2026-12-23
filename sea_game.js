(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);
  let W = 960, H = 600;
  const keys = {};
  let state = 'menu', level = 1, running = false, paused = false;
  let score = 0, elapsed = 0, timeLimit = 55, last = 0;
  let player, targets = [], shoals = [], storms = [], particles = [], ripples = [];
  let mouse = {x: W/2, y: H/2, active:false, down:false};
  let batteryA = 100, batteryB = 100, alignment = 0, targetBearing = 0;
  let dashLocked = false, levelFlash = 0, pointerAngle = 0;
  let compassNeedleAngle = -Math.PI/2, compassCurrentDegrees = 0, compassTargetDegrees = 0;

  const ui = {
    level:$('levelValue'), route:$('routeValue'), score:$('scoreValue'), time:$('timeValue'),
    a:$('batteryA'), b:$('batteryB'), start:$('startOverlay'), pause:$('pauseOverlay'),
    win:$('winOverlay'), lose:$('loseOverlay'), instructions:$('instructionsOverlay'),
    title:$('levelTitle'), copy:$('levelCopy'), final:$('finalScore'),
    aPct:$('batteryAPct'), bPct:$('batteryBPct')
  };

  function resize(){
    const rect = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width*dpr); canvas.height = Math.round(rect.height*dpr);
    ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
  }
  function resetLevel(){
    elapsed = 0; timeLimit = level === 1 ? 55 : 45;
    batteryA = 100; batteryB = 100; alignment = 0; levelFlash = 2;
    Object.keys(keys).forEach(key=>keys[key]=false); mouse.down=false;
    player = {x: level===1?90:90,y:H*.72,r:18,angle:-Math.PI/2,speed:0,inv:0};
    targets = level===1
      ? [{x:820,y:150,r:26,active:true,completed:false,label:'Beacon'}]
      : [{x:470,y:135,r:23,active:true,completed:false,label:'Split A'},{x:830,y:390,r:23,active:false,completed:false,label:'Split B'}];
    shoals = [];
    storms=[]; particles=[]; ripples=[];
    const laneCount = level===1 ? 5 : 8;
    for(let i=0;i<laneCount;i++){
      const y = (i+1)*H/(laneCount+1);
      shoals.push({x:180+i*(level===1?155:105)+Math.random()*55,y,baseY:y,r:level===1?24:28+Math.random()*8,vx:(level===1?18:38)*(i%2?1:-1),amp:level===1?18:42,phase:i*.8});
    }
    if(level===2){
      storms=[{x:330,y:330,r:70,phase:0},{x:680,y:155,r:58,phase:1.4},{x:720,y:490,r:62,phase:2.1}];
    }
    targetBearing=bearingToTarget(currentTarget());
    compassNeedleAngle=player.angle;
    updateCompassHud(0);
    ui.level.textContent=level; ui.score.textContent=score;
    updateRoute(); updateBatteryHud();
  }
  function startGame(){
    level=1; score=0; resetLevel(); hideAll(); running=true; paused=false; state='playing'; last=performance.now(); requestAnimationFrame(loop);
  }
  function hideAll(){document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('active'));}
  function showInstructions(){hideAll();ui.instructions.classList.add('active');}
  function completeLevel(){
    running=false; paused=false; hideAll();
    if(level===1){
      score+=500+Math.ceil((timeLimit-elapsed)*10);
      ui.score.textContent=score;
      ui.title.innerHTML='Chart 1 <em>charted</em>'; ui.copy.textContent='The sextant is calibrated. Enter the split lanes and reach both beacons.';
      $('levelAction').textContent='Enter Level 2'; level=1.5;
      ui.win.classList.add('active');
    }else{
      score+=1000+Math.ceil((timeLimit-elapsed)*20);
      ui.score.textContent=score;
      ui.title.innerHTML='Voyage <em>complete</em>'; ui.copy.textContent=`Final score: ${score}. The strait is safe and the route is complete.`;
      $('levelAction').textContent='Sail Again'; ui.win.classList.add('active');
    }
  }
  function lose(){running=false;paused=false;hideAll();ui.final.textContent=score;ui.lose.classList.add('active');}
  function advance(){
    if(level===1.5){level=2; resetLevel();hideAll();running=true;paused=false;state='playing';last=performance.now();requestAnimationFrame(loop);}
    else startGame();
  }
  function restart(){if(level===1.5)level=1;hideAll();resetLevel();running=true;paused=false;state='playing';last=performance.now();requestAnimationFrame(loop);}
  function togglePause(){if(!running)return;paused=!paused;hideAll();if(paused)ui.pause.classList.add('active');else{last=performance.now();requestAnimationFrame(loop);}}

  function currentTarget(){return targets.find(t=>t.active)||targets[targets.length-1];}
  function bearingToTarget(t){return Math.atan2(t.y-player.y,t.x-player.x);}
  function normalizeAngle(a){while(a>Math.PI)a-=Math.PI*2;while(a<-Math.PI)a+=Math.PI*2;return a;}
  function compassDegrees(angle){return (Math.round(((angle+Math.PI/2)*180/Math.PI)%360)+360)%360;}
  function updateCompassHud(dt){
    if(!player)return;
    compassNeedleAngle+=normalizeAngle(player.angle-compassNeedleAngle)*Math.min(1,dt*6);
    compassCurrentDegrees=compassDegrees(player.angle);
    compassTargetDegrees=compassDegrees(targetBearing);
  }
  function updateRoute(){if(ui.route)ui.route.textContent=`${targets.filter(t=>t.completed).length}/${targets.length}`;}
  function updateBatteryHud(){
    ui.a.style.width=`${batteryA}%`;ui.b.style.width=`${batteryB}%`;
    ui.a.classList.toggle('low',batteryA<25);ui.b.classList.toggle('low',batteryB<25);
    if(ui.aPct)ui.aPct.textContent=`${Math.round(batteryA)}%`;
    if(ui.bPct)ui.bPct.textContent=`${Math.round(batteryB)}%`;
  }

  function update(dt){
    elapsed+=dt;
    const remaining=Math.max(0,timeLimit-elapsed); ui.time.textContent=Math.ceil(remaining);
    ui.time.classList.toggle('warning',remaining<12);
    if(remaining<=0){lose();return;}

    const t=currentTarget(); targetBearing=bearingToTarget(t);
    let dx=0,dy=0;
    if(keys.ArrowLeft||keys.KeyA)dx-=1;if(keys.ArrowRight||keys.KeyD)dx+=1;
    if(keys.ArrowUp||keys.KeyW)dy-=1;if(keys.ArrowDown||keys.KeyS)dy+=1;
    if(dx||dy){const len=Math.hypot(dx,dy);dx/=len;dy/=len;}

    if(mouse.active){
      const desired=Math.atan2(mouse.y-player.y,mouse.x-player.x);
      const diff=normalizeAngle(desired-player.angle);
      player.angle+=diff*Math.min(1,dt*4.5);
    }
    if(mouse.down&&dx===0&&dy===0){
      const mx=mouse.x-player.x,my=mouse.y-player.y,len=Math.hypot(mx,my);
      if(len>8){dx=mx/len;dy=my/len;}
    }
    if((dx||dy)&&!mouse.active){
      player.angle=Math.atan2(dy,dx);
    }
    updateCompassHud(dt);

    const difference=Math.abs(normalizeAngle(player.angle-targetBearing));
    alignment += ((difference<0.22?1:0)-alignment)*Math.min(1,dt*3);
    const wantsDash=(keys.Space||keys.ShiftLeft||keys.ShiftRight)&&!dashLocked;
    const batteryActive=batteryA>=batteryB ? 'A':'B';
    let speed=wantsDash?260:150;
    if(wantsDash){
      if(batteryActive==='A'){batteryA-=42*dt; if(batteryA<0){batteryA=0;dashLocked=true;}}
      else{batteryB-=42*dt; if(batteryB<0){batteryB=0;dashLocked=true;}}
    }else{
      batteryA=Math.min(100,batteryA+(12*dt)); batteryB=Math.min(100,batteryB+(12*dt));
      if(batteryA>25&&batteryB>25)dashLocked=false;
    }

    player.x+=dx*speed*dt; player.y+=dy*speed*dt;
    player.x=Math.max(24,Math.min(W-24,player.x)); player.y=Math.max(24,Math.min(H-24,player.y));
    if(wantsDash&&Math.random()<.7)particles.push({x:player.x-Math.cos(player.angle)*18,y:player.y-Math.sin(player.angle)*18,vx:-Math.cos(player.angle)*30+(Math.random()-0.5)*20,vy:-Math.sin(player.angle)*30+(Math.random()-0.5)*20,a:1,r:2+Math.random()*3});

    shoals.forEach((s,i)=>{
      s.x+=s.vx*dt;
      if(s.x<s.r||s.x>W-s.r)s.vx*=-1;
      s.y=s.baseY+Math.sin(elapsed*(level===1?1.1:1.7)+s.phase)*s.amp;
      const d=Math.hypot(player.x-s.x,player.y-s.y);
      if(d<player.r+s.r&&running){lose();}
    });
    if(!running)return;
    storms.forEach(st=>{
      const dx=player.x-st.x,dy=player.y-st.y,d=Math.hypot(dx,dy),safeRadius=st.r+player.r;
      if(d<safeRadius){
        const n=d||1;player.x=st.x+dx/n*safeRadius;player.y=st.y+dy/n*safeRadius;
        batteryA=Math.max(0,batteryA-18*dt);batteryB=Math.max(0,batteryB-18*dt);score=Math.max(0,score-3*dt);
      }
    });

    targets.forEach(t=>{
      if(!t.active)return;
      const d=Math.hypot(player.x-t.x,player.y-t.y);
      if(d<t.r+player.r && alignment>.85){
        t.active=false;t.completed=true;
        score+=250;
        ui.score.textContent=Math.floor(score);
        updateRoute();
        ripples.push({x:t.x,y:t.y,r:10,a:1});
        if(level===1){score+=500; completeLevel();}
        else{
          const next=targets.find(x=>!x.active && x!==t);
          if(!next){score+=1000;completeLevel();}
          else next.active=true;
        }
      }
    });

    for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.a-=1.8*dt;if(p.a<=0)particles.splice(i,1);}
    for(let i=ripples.length-1;i>=0;i--){ripples[i].r+=35*dt;ripples[i].a-=.8*dt;if(ripples[i].a<=0)ripples.splice(i,1);}
    updateBatteryHud();
  }

  function roundRect(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
  function drawChart(){
    const sea=ctx.createLinearGradient(0,0,W,H);sea.addColorStop(0,'#78b9d1');sea.addColorStop(.52,'#559ab9');sea.addColorStop(1,'#347b9c');ctx.fillStyle=sea;ctx.fillRect(0,0,W,H);
    ctx.globalAlpha=.17;ctx.strokeStyle='#d9f4ed';ctx.lineWidth=1;
    for(let y=0;y<H;y+=32){ctx.beginPath();for(let x=-20;x<=W+20;x+=20){const yy=y+Math.sin((x+y+elapsed*35)*.018)*4;if(x===-20)ctx.moveTo(x,yy);else ctx.lineTo(x,yy);}ctx.stroke();}
    ctx.globalAlpha=.12;ctx.fillStyle='#f2efbd';
    for(let i=0;i<180;i++){const x=(i*137)%W,y=(i*83)%H;ctx.beginPath();ctx.arc(x,y,1+(i%3)*.35,0,Math.PI*2);ctx.fill();}
    ctx.globalAlpha=.28;ctx.strokeStyle='#24546a';ctx.lineWidth=1;
    ctx.setLineDash([4,7]);for(let x=80;x<W;x+=160){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}for(let y=60;y<H;y+=120){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}ctx.setLineDash([]);ctx.globalAlpha=1;
  }
  function drawShoal(s){
    ctx.save();ctx.translate(s.x,s.y);ctx.fillStyle='#506a60';ctx.strokeStyle='#263f3d';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(-s.r*1.15,s.r*.55);ctx.quadraticCurveTo(-s.r*.8,-s.r*.6,-s.r*.15,-s.r*.72);ctx.quadraticCurveTo(s.r*.25,-s.r*.4,s.r*.8,-s.r*.5);ctx.quadraticCurveTo(s.r*1.25,s.r*.15,s.r*1.05,s.r*.75);ctx.quadraticCurveTo(0,s.r*1.1,-s.r*1.15,s.r*.55);ctx.fill();ctx.stroke();
    ctx.fillStyle='#bdc6a3';ctx.beginPath();ctx.arc(-s.r*.25,-s.r*.1,s.r*.18,0,7);ctx.fill();ctx.restore();
  }
  function drawStorm(st){
    ctx.save();ctx.translate(st.x,st.y);ctx.rotate(elapsed*.35+st.phase);ctx.globalAlpha=.18;
    ctx.fillStyle='#1d3545';ctx.beginPath();ctx.arc(0,0,st.r,0,Math.PI*2);ctx.fill();ctx.globalAlpha=.9;ctx.strokeStyle='#f6df9a';ctx.lineWidth=4;
    ctx.beginPath();ctx.arc(0,0,st.r*.72,0,Math.PI*1.5);ctx.stroke();ctx.strokeStyle='#314c55';ctx.beginPath();ctx.arc(0,0,st.r*.48,.2,Math.PI*1.2);ctx.stroke();ctx.restore();
  }
  function drawTarget(t){
    ctx.save();ctx.translate(t.x,t.y);ctx.strokeStyle=t.active?'#f2cd72':'rgba(242,205,114,.35)';ctx.fillStyle=t.active?'rgba(244,216,143,.2)':'rgba(244,216,143,.05)';ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(0,0,t.r+(t.active?5*Math.sin(elapsed*3):0),0,7);ctx.fill();ctx.stroke();ctx.beginPath();ctx.arc(0,0,t.r*.45,0,7);ctx.stroke();
    ctx.fillStyle=t.active?'#f7df9c':'#78968d';ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(7,8);ctx.lineTo(-7,8);ctx.closePath();ctx.fill();
    ctx.fillStyle=t.active?'#f8f2d5':'rgba(220,230,205,.7)';ctx.font='700 11px Arial';ctx.textAlign='center';ctx.textBaseline='bottom';ctx.fillText(t.label,0,-t.r-12);ctx.restore();
  }
  function drawBoat(){
    ctx.save();ctx.translate(player.x,player.y);ctx.rotate(player.angle+Math.PI/2);
    ctx.fillStyle='rgba(5,40,48,.18)';ctx.beginPath();ctx.ellipse(0,8,23,31,0,0,7);ctx.fill();
    ctx.fillStyle='#f4edd0';ctx.strokeStyle='#263d3b';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(0,-25);ctx.quadraticCurveTo(18,-5,14,20);ctx.quadraticCurveTo(0,31,-14,20);ctx.quadraticCurveTo(-18,-5,0,-25);ctx.fill();ctx.stroke();
    ctx.fillStyle='#9d5e45';ctx.fillRect(-10,-4,20,21);ctx.strokeStyle='#f1d68c';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-22);ctx.lineTo(0,15);ctx.stroke();
    ctx.fillStyle='#e6bf68';ctx.beginPath();ctx.moveTo(2,-15);ctx.lineTo(2,8);ctx.lineTo(13,-2);ctx.closePath();ctx.fill();ctx.restore();
  }
  function drawCompassHud(){
    const cx=91,cy=103,r=63;
    const compassScaleY=(canvas.width/W)/(canvas.height/H);
    ctx.save();ctx.translate(cx,cy);ctx.scale(1,compassScaleY);
    ctx.shadowColor='rgba(3,19,25,.5)';ctx.shadowBlur=14;ctx.shadowOffsetY=5;
    const caseFill=ctx.createRadialGradient(-18,-24,5,0,0,r+4);caseFill.addColorStop(0,'rgba(24,73,78,.97)');caseFill.addColorStop(1,'rgba(5,30,39,.97)');
    ctx.fillStyle=caseFill;ctx.beginPath();ctx.arc(0,0,r+5,0,Math.PI*2);ctx.fill();ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    const metal=ctx.createLinearGradient(-r,-r,r,r);metal.addColorStop(0,'#fff0b4');metal.addColorStop(.35,'#c99c4e');metal.addColorStop(.68,'#f8dfa0');metal.addColorStop(1,'#886333');
    ctx.strokeStyle=metal;ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(0,0,r+3,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='rgba(255,239,188,.62)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,r-4,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle='rgba(225,237,211,.08)';ctx.beginPath();ctx.arc(0,0,r-7,0,Math.PI*2);ctx.fill();

    for(let degree=0;degree<360;degree+=5){
      const a=(degree-90)*Math.PI/180,major=degree%30===0,medium=degree%10===0;
      const inner=r-(major?15:medium?11:7),outer=r-5;
      ctx.strokeStyle=major?'rgba(255,231,165,.95)':medium?'rgba(226,233,206,.7)':'rgba(226,233,206,.38)';
      ctx.lineWidth=major?1.5:1;ctx.beginPath();ctx.moveTo(Math.cos(a)*inner,Math.sin(a)*inner);ctx.lineTo(Math.cos(a)*outer,Math.sin(a)*outer);ctx.stroke();
      if(major){ctx.fillStyle='rgba(246,227,177,.76)';ctx.font='600 6px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(degree).padStart(3,'0'),Math.cos(a)*(r-21),Math.sin(a)*(r-21));}
    }
    ctx.strokeStyle='rgba(244,215,145,.24)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,r-27,0,Math.PI*2);ctx.stroke();
    const directions=[['N',0],['NE',45],['E',90],['SE',135],['S',180],['SW',225],['W',270],['NW',315]];
    directions.forEach(([label,degree])=>{
      const a=(degree-90)*Math.PI/180;
      ctx.fillStyle=degree===0?'#ffe39a':'#d9e3ce';ctx.font=`${degree%90===0?'700':'600'} ${degree%90===0?9:6}px Arial`;
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,Math.cos(a)*(r-33),Math.sin(a)*(r-33));
    });

    const needleAngle=compassNeedleAngle+Math.PI/2;
    ctx.save();ctx.rotate(needleAngle);
    ctx.shadowColor='rgba(255,199,82,.85)';ctx.shadowBlur=13;
    ctx.fillStyle='#f7d477';ctx.strokeStyle='#fff0b5';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(0,-34);ctx.lineTo(5,-3);ctx.lineTo(0,1);ctx.lineTo(-5,-3);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.shadowBlur=0;ctx.fillStyle='#a86c2f';ctx.strokeStyle='#f0c66c';
    ctx.beginPath();ctx.moveTo(0,31);ctx.lineTo(3,3);ctx.lineTo(0,0);ctx.lineTo(-3,3);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
    const pivot=ctx.createRadialGradient(-1,-2,1,0,0,6);pivot.addColorStop(0,'#fff2bf');pivot.addColorStop(.48,'#d7a747');pivot.addColorStop(1,'#684927');
    ctx.fillStyle=pivot;ctx.strokeStyle='#fff0bd';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,5,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.restore();

    const panelY=cy+r+8,panelW=174,panelH=31;
    ctx.save();ctx.fillStyle='rgba(5,30,39,.88)';ctx.strokeStyle='rgba(228,196,124,.65)';ctx.lineWidth=1;
    roundRect(cx-panelW/2,panelY,panelW,panelH,5);ctx.fill();ctx.stroke();
    ctx.textBaseline='middle';ctx.textAlign='left';ctx.font='700 7px Arial';ctx.fillStyle='#b9cec0';ctx.fillText('CURRENT',cx-panelW/2+9,panelY+10);
    ctx.fillStyle='#ffe19a';ctx.font='700 11px Arial';ctx.fillText(`${String(compassCurrentDegrees).padStart(3,'0')}°`,cx-panelW/2+9,panelY+22);
    ctx.strokeStyle='rgba(224,239,216,.2)';ctx.beginPath();ctx.moveTo(cx,panelY+5);ctx.lineTo(cx,panelY+panelH-5);ctx.stroke();
    ctx.textAlign='left';ctx.font='700 7px Arial';ctx.fillStyle='#b9cec0';ctx.fillText('TARGET',cx+9,panelY+10);
    ctx.fillStyle='#f5cb6c';ctx.font='700 11px Arial';ctx.fillText(`${String(compassTargetDegrees).padStart(3,'0')}°`,cx+9,panelY+22);
    ctx.restore();
  }
  function draw(){
    drawChart();
    storms.forEach(drawStorm);targets.forEach(drawTarget);shoals.forEach(drawShoal);
    ripples.forEach(r=>{ctx.save();ctx.strokeStyle=`rgba(244,216,143,${r.a})`;ctx.lineWidth=3;ctx.beginPath();ctx.arc(r.x,r.y,r.r,0,7);ctx.stroke();ctx.restore();});
    particles.forEach(p=>{ctx.save();ctx.globalAlpha=p.a;ctx.fillStyle='#f6edbd';ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill();ctx.restore();});
    drawBoat();drawCompassHud();
    ctx.save();ctx.fillStyle='rgba(7,43,50,.78)';ctx.fillRect(W-210,16,194,68);ctx.strokeStyle='rgba(224,239,216,.35)';ctx.strokeRect(W-210,16,194,68);ctx.fillStyle='#dbe8d2';ctx.font='700 10px Arial';ctx.fillText('AZIMUTH ALIGNMENT',W-194,37);ctx.fillStyle='#e98974';ctx.fillRect(W-194,48,162*(1-alignment),8);ctx.fillStyle='#72d5a4';ctx.fillRect(W-194,48,162*alignment,8);ctx.fillStyle='#e8e6c8';ctx.fillText(alignment>.85?'MIRRORS ALIGNED':'ALIGN HORIZON MIRRORS',W-194,72);ctx.restore();
  }
  function loop(now){
    if(!running||paused)return;
    const dt=Math.min((now-last)/1000,.033);last=now;update(dt);draw();
    if(running&&!paused)requestAnimationFrame(loop);
  }

  window.addEventListener('resize',resize);resize();
  window.addEventListener('keydown',e=>{keys[e.code]=true;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();if(e.code==='Escape'&&!e.repeat)togglePause();});
  window.addEventListener('keyup',e=>{keys[e.code]=false;});
  function updatePointer(e){const r=canvas.getBoundingClientRect();mouse.x=(e.clientX-r.left)*W/r.width;mouse.y=(e.clientY-r.top)*H/r.height;mouse.active=true;}
  canvas.addEventListener('mousemove',updatePointer);
  canvas.addEventListener('mouseleave',()=>mouse.active=false);
  canvas.addEventListener('pointerdown',e=>{e.preventDefault();updatePointer(e);mouse.down=true;});
  canvas.addEventListener('pointermove',e=>{if(mouse.down)updatePointer(e);});
  window.addEventListener('pointerup',()=>mouse.down=false);
  window.addEventListener('pointercancel',()=>mouse.down=false);

  function touchMove(id,code){const b=$(id);if(!b)return;b.addEventListener('pointerdown',e=>{e.preventDefault();keys[code]=true;b.setPointerCapture(e.pointerId);});b.addEventListener('pointerup',()=>keys[code]=false);b.addEventListener('pointercancel',()=>keys[code]=false);}
  touchMove('touchUp','ArrowUp');touchMove('touchDown','ArrowDown');touchMove('touchLeft','ArrowLeft');touchMove('touchRight','ArrowRight');touchMove('touchDash','Space');
  $('startBtn').addEventListener('click',startGame);$('instructionsBtn').addEventListener('click',showInstructions);$('instructionBack').addEventListener('click',()=>{hideAll();ui.start.classList.add('active');});
  $('pauseBtn').addEventListener('click',togglePause);$('resumeBtn').addEventListener('click',togglePause);$('restartBtn').addEventListener('click',restart);$('retryBtn').addEventListener('click',restart);$('levelAction').addEventListener('click',advance);
  resetLevel();draw();
})();
