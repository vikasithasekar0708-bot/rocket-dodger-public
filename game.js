c(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);

  const ui = {
    level:$('levelValue'), score:$('scoreValue'), high:$('highScoreValue'), time:$('timeValue'),
    start:$('startOverlay'), pause:$('pauseOverlay'), level:$('levelOverlay'), over:$('gameOverOverlay'),
    final:$('finalScore'), levelTitle:$('levelTitle'), levelEyebrow:$('levelEyebrow'), levelCopy:$('levelCopy'),
    next:$('nextBtn'), coins:$('coinValue'), diamonds:$('diamondValue')
  };

  let W=960,H=600, level=1, score=0, high=Number(localStorage.getItem('rocketDodgerHigh')||0);
  let running=false, paused=false, ended=false, last=0, elapsed=0, spawnTimer=0, timeLeft=30;
  let keys={left:false,right:false}, obstacles=[], collectibles=[], particles=[], stars=[];
  let coinScore=0,diamondScore=0;
  let audioCtx=null, musicTimer=null, musicMuted=false;

  function updateHighScore(){
    if(score>high){
      high=score;
      localStorage.setItem('rocketDodgerHigh',String(high));
      ui.high.textContent=high;
      ui.high.parentElement.classList.add('new-record');
      setTimeout(()=>ui.high.parentElement.classList.remove('new-record'),650);
    }
  }

  ui.high.textContent=high;

  const rocket={x:W/2,y:H-82,w:52,h:78,vx:0,tilt:0,trail:0};

  function resize(){
    const rect=canvas.getBoundingClientRect();
    const dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.round(rect.width*dpr); canvas.height=Math.round(rect.height*dpr);
    ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
  }
  function initStars(){
    stars=[];
    for(let i=0;i<115;i++) stars.push({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.5+.25,s:Math.random()*30+15,a:Math.random()*.7+.25});
  }
  function initLevel(){
    obstacles=[]; collectibles=[]; particles=[]; elapsed=0; spawnTimer=0; timeLeft=level===1?30:45;
    coinScore=0;diamondScore=0;if(ui.coins)ui.coins.textContent='0';if(ui.diamonds)ui.diamonds.textContent='0';
    rocket.x=W/2; rocket.y=H-82; rocket.vx=0;
    ui.level.textContent=level; ui.score.textContent=score; ui.time.textContent=timeLeft;
  }
  function activateAudio(){
    if(!audioCtx) audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    if(audioCtx.state==='suspended') audioCtx.resume();
  }
  function tone(freq,duration=.08,type='sine',volume=.025,slide=0){
    if(!audioCtx)return;
    const o=audioCtx.createOscillator(),g=audioCtx.createGain();
    o.type=type;o.frequency.setValueAtTime(freq,audioCtx.currentTime); 
    if(slide)o.frequency.exponentialRampToValueAtTime(freq+slide,audioCtx.currentTime+duration);
    g.gain.setValueAtTime(volume,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration);
    o.connect(g).connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+duration);
  }
  function launchSound(){
    tone(130,.16,'square',.028,170);
    setTimeout(()=>tone(260,.24,'triangle',.032,260),70);
  }
  function scoreSound(){ tone(620,.09,'sine',.018,180); }
  function pauseSound(pausedNow){ if(pausedNow)tone(280,.12,'triangle',.026,-140);else tone(420,.12,'triangle',.026,180); }
  function levelSound(){ [440,554,659,880].forEach((freq,i)=>setTimeout(()=>tone(freq,.22,'triangle',.034,120),i*105)); }
  function explosionSound(){ tone(115,.38,'sawtooth',.055,-70);setTimeout(()=>tone(65,.5,'square',.04,-35),45); }
  function startMusic(){
    stopMusic();
    if(musicMuted)return;
    let step=0;
    const melody=[220,261.63,329.63,392,349.23,329.63,261.63,293.66];
    const bass=[110,110,130.81,130.81,98,98,146.83,146.83];
    musicTimer=setInterval(()=>{
      if(running&&!paused){
        tone(melody[step%melody.length],.28,'triangle',.012,20);
        tone(bass[Math.floor(step/2)%bass.length],.38,'sine',.016,5);
        if(step%4===0)tone(melody[(step+3)%melody.length]/2,.18,'square',.004,10);
        step++;
      }
    },260);
  }
  function stopMusic(){ if(musicTimer)clearInterval(musicTimer);musicTimer=null; }
  function toggleMusic(){
    musicMuted=!musicMuted;
    const btn=$('musicBtn');
    if(btn){btn.classList.toggle('muted',musicMuted);btn.textContent=musicMuted?'×':'♪';btn.setAttribute('aria-label',musicMuted?'Unmute music':'Mute music');}
    if(musicMuted)stopMusic();
    else if(running&&!paused){activateAudio();startMusic();tone(440,.12,'triangle',.018,120);}
  }

  function startGame(){
    activateAudio(); level=1; score=0; ended=false; paused=false; running=true;
    initLevel(); ui.start.classList.remove('active'); ui.over.classList.remove('active'); ui.pause.classList.remove('active');
    launchSound(); startMusic(); last=performance.now(); requestAnimationFrame(loop);
  }
  function restart(){ startGame(); tone(220,.1,'square',.03,50); }
  function completeLevel(){
    running=false; stopMusic(); levelSound();
    if(level===1){
      ui.levelEyebrow.textContent='SECTOR CLEARED'; ui.levelTitle.innerHTML='LEVEL 1<br><span>COMPLETE</span>';
      ui.levelCopy.textContent='Training complete. Brace for hard difficulty.'; ui.next.textContent='ENTER LEVEL 2'; ui.level.classList.add('active');
    }else{
      ui.levelEyebrow.textContent='MISSION COMPLETE'; ui.levelTitle.innerHTML='ALL SECTIONS<br><span>CLEARED</span>';
      ui.levelCopy.textContent=`Final score: ${score}. You conquered the asteroid belt!`; ui.next.textContent='FLY AGAIN'; ui.level.classList.add('active');
    }
  }
  function nextLevel(){
    ui.level.classList.remove('active');
    if(level===1){level=2;initLevel();running=true;launchSound();last=performance.now();startMusic();requestAnimationFrame(loop);}
    else restart();
  }
  function gameOver(){
    running=false;ended=true;stopMusic();explosionSound();
    if(score>high){high=score;localStorage.setItem('rocketDodgerHigh',high);ui.high.textContent=high;}
    ui.final.textContent=score;ui.over.classList.add('active');
  }
  function togglePause(){
    if(!running||ended)return;
    paused=!paused;pauseSound(paused);ui.pause.classList.toggle('active',paused);
    if(paused){stopMusic();}
    else{startMusic();last=performance.now();requestAnimationFrame(loop);}
  }

  function spawnObstacle(){
    const hard=level===2, roll=Math.random();
    let type;
    if(level===2){
      type=roll<.18?'asteroid':roll<.32?'meteor':roll<.48?'alien':roll<.62?'astronaut':roll<.86?'brick':'blocker';
    }else{
      type=roll<.34?'asteroid':roll<.50?'meteor':roll<.58?'alien':roll<.66?'astronaut':roll<.90?'brick':'blocker';
    }
    if(type==='blocker'&&!hard)type='brick';
    const r=(type==='blocker'||type==='brick')?26:(type==='alien'||type==='astronaut'?24:(20+Math.random()*18));
    const speed=(hard?175:105)+Math.random()*80+elapsed*(hard?2.4:.8);
    const x=r+Math.random()*(W-r*2);
    const palette=level===2
      ? ['#58d9ff','#ff6da7','#9b7cff','#ffb45c']
      : ['#8390b5','#9aa4c1','#747da9','#9fd8dc'];
    const ob={type,x,y:-60,r,w:r*2.2,h:r*.75,vy:speed,vx:(Math.random()-.5)*(hard?70:18),rotation:Math.random()*6,spin:(Math.random()-.5)*2.2,passed:false,palette,paletteIndex:Math.floor(Math.random()*palette.length),craters:Array.from({length:4},()=>({a:Math.random()*Math.PI*2,d:.18+Math.random()*.42,s:.08+Math.random()*.12}))};
    if(type==='meteor'){ob.r*=.75;ob.vx+=(Math.random()-.5)*45;ob.vy*=1.2;}
    if(type==='alien'||type==='astronaut')ob.vx=(Math.random()<.5?-1:1)*(35+Math.random()*45);
    obstacles.push(ob);
  }
  function spawnCollectible(){
    const diamond=Math.random()<.24;
    collectibles.push({type:diamond?'diamond':'coin',x:45+Math.random()*(W-90),y:-35,r:diamond?15:13,vy:(level===2?155:120)+Math.random()*35,spin:Math.random()*Math.PI*2,spinSpeed:2+Math.random()*2,passed:false});
  }

  function update(dt){
    elapsed+=dt; timeLeft=Math.max(0,level===1?30-elapsed:45-elapsed);
    ui.time.textContent=Math.ceil(timeLeft);
    const speed=380+(level-1)*50;
    let dir=(keys.right?1:0)-(keys.left?1:0); rocket.vx+=(dir*speed-rocket.vx)*Math.min(1,dt*10); 
    rocket.x+=rocket.vx*dt; rocket.tilt+=(dir*.34-rocket.tilt)*Math.min(1,dt*8);
    rocket.x=Math.max(36,Math.min(W-36,rocket.x));

    for(const s of stars){s.y+=s.s*dt*(level===1?1:1.25);if(s.y>H){s.y=-3;s.x=Math.random()*W;}}
    spawnTimer-=dt;
    const interval=level===1?1.05-Math.min(elapsed*.006,.28):.72-Math.min(elapsed*.006,.32);
    if(spawnTimer<=0){spawnObstacle();if(Math.random()<.72)spawnCollectible();spawnTimer=Math.max(hardGap(),interval*(.72+Math.random()*.58));}

    for(let i=obstacles.length-1;i>=0;i--){
      const o=obstacles[i];o.y+=o.vy*dt;o.x+=o.vx*dt;o.rotation+=o.spin*dt;
      if(o.type==='blocker'||o.type==='alien'||o.type==='astronaut'){if(o.x<o.r||o.x>W-o.r)o.vx*=-1;}
      if(o.y>H+70){obstacles.splice(i,1);if(!o.passed){o.passed=true;score+=level===1?1:2;scoreSound();ui.score.textContent=score;updateHighScore();}continue;}
      if(collides(o)){
        explode();gameOver();return;
      }
    }
    for(let i=collectibles.length-1;i>=0;i--){
      const c=collectibles[i];c.y+=c.vy*dt;c.spin+=c.spinSpeed*dt;
      const dx=rocket.x-c.x,dy=rocket.y-c.y;
      if(dx*dx+dy*dy<(c.r+28)*(c.r+28)){
        collectibles.splice(i,1);
        if(c.type==='diamond'){diamondScore+=5;score+=5;if(ui.diamonds)ui.diamonds.textContent=diamondScore;tone(880,.14,'sine',.028,220);}else{coinScore+=2;score+=2;if(ui.coins)ui.coins.textContent=coinScore;tone(660,.1,'triangle',.022,160);}
        ui.score.textContent=score;updateHighScore();
      }else if(c.y>H+40){collectibles.splice(i,1);}
    }
    if(timeLeft<=0){completeLevel();}
  }
  function hardGap(){return level===2?0.18:0;}
  function collides(o){
    const rx=rocket.x,ry=rocket.y;
    if(o.type==='blocker'||o.type==='brick'){
      const halfW=o.type==='brick'?o.r*1.15:o.w/2;
      const halfH=o.type==='brick'?o.r*.55:o.h/2;
      return rx+19>o.x-halfW&&rx-19<o.x+halfW&&ry+30>o.y-halfH&&ry-34<o.y+halfH;
    }
    const dx=rx-o.x,dy=ry-o.y,rr=25+(o.r*.72);
    return dx*dx+dy*dy<rr*rr;
  }
  function explode(){
    for(let i=0;i<45;i++)particles.push({x:rocket.x,y:rocket.y,vx:(Math.random()-0.5)*280,vy:(Math.random()-0.5)*280,r:2+Math.random()*5,a:1,color:Math.random()<.5?'#ff9d43':'#67efff'});
  }

  function draw(){
    const grad=ctx.createLinearGradient(0,0,0,H);grad.addColorStop(0,'#090e32');grad.addColorStop(.58,'#12113a');grad.addColorStop(1,'#19102f');ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
    ctx.save();

    // Central feature planet
    const planetX=W*.72,planetY=H*.24,planetR=54;
    ctx.globalAlpha=.28;ctx.strokeStyle='#8caaff';ctx.lineWidth=14;ctx.beginPath();ctx.ellipse(planetX,planetY,planetR*1.55,planetR*.42,-.22,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;
    ctx.save();ctx.beginPath();ctx.arc(planetX,planetY,planetR,0,Math.PI*2);ctx.clip();
    const pg=ctx.createRadialGradient(planetX-18,planetY-20,4,planetX,planetY,planetR);
    pg.addColorStop(0,'#fff0a8');pg.addColorStop(.22,'#ffad72');pg.addColorStop(.48,'#8a72e8');pg.addColorStop(.72,'#4d55b9');pg.addColorStop(1,'#25245f');ctx.fillStyle=pg;ctx.fillRect(planetX-planetR,planetY-planetR,planetR*2,planetR*2);
    ctx.strokeStyle='rgba(255,220,170,.58)';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(planetX-planetR*.9,planetY-12);ctx.bezierCurveTo(planetX-20,planetY-25,planetX+20,planetY+6,planetX+planetR*.9,planetY-8);ctx.stroke();
    ctx.strokeStyle='rgba(107,213,255,.38)';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(planetX-planetR*.8,planetY+17);ctx.bezierCurveTo(planetX-15,planetY+5,planetX+25,planetY+35,planetX+planetR*.75,planetY+20);ctx.stroke();ctx.restore();
    ctx.shadowColor='#a18cff';ctx.shadowBlur=30;ctx.strokeStyle='rgba(177,189,255,.62)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(planetX,planetY,planetR,0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;

    for(const s of stars){
      const twinkle=.7+Math.sin(performance.now()/700+s.x)*.3;
      ctx.globalAlpha=s.a*twinkle;ctx.fillStyle=s.r>1.25?'#ffe5a3':'#dff4ff';ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.fill();
      if(s.r>1.3){ctx.strokeStyle='rgba(255,230,170,.7)';ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(s.x-4,s.y);ctx.lineTo(s.x+4,s.y);ctx.moveTo(s.x,s.y-4);ctx.lineTo(s.x,s.y+4);ctx.stroke();}
    }
    ctx.globalAlpha=.12;ctx.strokeStyle='#657cc7';ctx.lineWidth=1;
    for(let y=-100;y<H;y+=110){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y+40);ctx.stroke();}
    ctx.restore();

    for(const c of collectibles)drawCollectible(c);
    for(const o of obstacles)drawObstacle(o);
    if(!ended||particles.length>0)drawRocket();
    for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.x+=p.vx*.016;p.y+=p.vy*.016;p.vy+=120*.016;p.a-=.022;if(p.a<=0){particles.splice(i,1);continue;}ctx.globalAlpha=p.a;ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
  }
  function drawRocket(){
    ctx.save();ctx.translate(rocket.x,rocket.y);ctx.rotate(rocket.tilt);

    const pulse=5+Math.sin(performance.now()/55)*3;
    ctx.save();ctx.shadowColor='#ffb44d';ctx.shadowBlur=22;
    ctx.fillStyle='#ff6d45';ctx.beginPath();ctx.moveTo(-11,27);ctx.quadraticCurveTo(-15,44,-3,58+pulse);ctx.quadraticCurveTo(0,66,4,58+pulse);ctx.quadraticCurveTo(16,43,11,27);ctx.closePath();ctx.fill();
    ctx.fillStyle='#ffd45c';ctx.beginPath();ctx.moveTo(-7,28);ctx.quadraticCurveTo(-8,43,0,53+pulse);ctx.quadraticCurveTo(9,42,7,28);ctx.closePath();ctx.fill();
    ctx.fillStyle='#eaffff';ctx.beginPath();ctx.moveTo(-3,30);ctx.quadraticCurveTo(-3,40,0,47+pulse*.35);ctx.quadraticCurveTo(4,39,3,30);ctx.closePath();ctx.fill();ctx.restore();

    ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle='#17204f';ctx.lineWidth=5;

    ctx.fillStyle='#8c65ff';ctx.beginPath();ctx.moveTo(-15,8);ctx.lineTo(-38,34);ctx.quadraticCurveTo(-43,39,-36,43);ctx.lineTo(-10,29);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.moveTo(15,8);ctx.lineTo(38,34);ctx.quadraticCurveTo(43,39,36,43);ctx.lineTo(10,29);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle='#ff9ed1';ctx.beginPath();ctx.moveTo(-25,28);ctx.lineTo(-34,36);ctx.lineTo(-18,31);ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(25,28);ctx.lineTo(34,36);ctx.lineTo(18,31);ctx.closePath();ctx.fill();

    ctx.shadowColor='#74ddff';ctx.shadowBlur=12;
    const body=ctx.createLinearGradient(-20,-42,20,32);body.addColorStop(0,'#fff4b8');body.addColorStop(.18,'#7aeaff');body.addColorStop(.55,'#5b85ff');body.addColorStop(.82,'#7d55e8');body.addColorStop(1,'#4c358e');
    ctx.fillStyle=body;ctx.beginPath();ctx.moveTo(0,-48);ctx.bezierCurveTo(20,-38,25,-11,21,16);ctx.quadraticCurveTo(18,31,10,34);ctx.lineTo(-10,34);ctx.quadraticCurveTo(-18,31,-21,16);ctx.bezierCurveTo(-25,-11,-20,-38,0,-48);ctx.closePath();ctx.fill();ctx.stroke();

    ctx.shadowBlur=8;ctx.fillStyle='#ff5d78';ctx.beginPath();ctx.moveTo(0,-48);ctx.quadraticCurveTo(13,-40,17,-27);ctx.quadraticCurveTo(3,-31,-17,-27);ctx.quadraticCurveTo(-13,-40,0,-48);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle='#ffbe60';ctx.beginPath();ctx.moveTo(-9,-38);ctx.quadraticCurveTo(0,-44,9,-38);ctx.quadraticCurveTo(4,-29,-8,-32);ctx.closePath();ctx.fill();

    ctx.shadowColor='#63efff';ctx.shadowBlur=16;
    ctx.fillStyle='#17245f';ctx.beginPath();ctx.arc(0,-10,12,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle='#63dcff';ctx.beginPath();ctx.arc(0,-10,8.5,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#dffcff';ctx.beginPath();ctx.arc(-3,-13,3.2,0,Math.PI*2);ctx.fill();

    ctx.fillStyle='#17204f';ctx.beginPath();ctx.arc(-3,-11,1.2,0,Math.PI*2);ctx.arc(3,-11,1.2,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#17204f';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(0,-8,3,.15*Math.PI,.85*Math.PI);ctx.stroke();

    ctx.shadowBlur=0;ctx.fillStyle='#ffcc54';ctx.strokeStyle='#17204f';ctx.lineWidth=3;
    ctx.beginPath();ctx.roundRect(-17,12,34,9,5);ctx.fill();ctx.stroke();
    ctx.fillStyle='#ff6b92';ctx.beginPath();ctx.arc(-13,16.5,2.5,0,Math.PI*2);ctx.arc(13,16.5,2.5,0,Math.PI*2);ctx.fill();

    ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-20,-18,2,0,Math.PI*2);ctx.arc(19,-4,1.5,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  function drawCollectible(c){
    ctx.save();ctx.translate(c.x,c.y);ctx.rotate(c.spin*.15);
    if(c.type==='diamond'){
      ctx.shadowColor='#75efff';ctx.shadowBlur=22;
      ctx.fillStyle='#71e8ff';ctx.strokeStyle='#efffff';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(0,-c.r);ctx.lineTo(c.r*.8,-3);ctx.lineTo(0,c.r);ctx.lineTo(-c.r*.8,-3);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle='#b76cff';ctx.beginPath();ctx.moveTo(-c.r*.8,-3);ctx.lineTo(0,-c.r);ctx.lineTo(c.r*.25,-3);ctx.closePath();ctx.fill();
      ctx.fillStyle='#ffffff';ctx.globalAlpha=.8;ctx.beginPath();ctx.arc(-4,-7,3,0,Math.PI*2);ctx.fill();
    }else{
      ctx.shadowColor='#ffc74d';ctx.shadowBlur=18;
      ctx.scale(.35+Math.abs(Math.cos(c.spin))*.65,1);
      ctx.fillStyle='#ffb52e';ctx.strokeStyle='#fff3a0';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,c.r,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.strokeStyle='#d97820';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,c.r*.58,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle='#fff3a0';ctx.font='800 16px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('★',0,1);
    }
    ctx.restore();
  }
  function drawObstacle(o){
    ctx.save();ctx.translate(o.x,o.y);ctx.rotate(o.rotation);
    if(o.type==='brick'){
      const color=o.palette[o.paletteIndex%o.palette.length];
      ctx.shadowColor=color;ctx.shadowBlur=18;
      const bw=o.r*1.15,bh=o.r*.55;
      ctx.fillStyle='#23275f';ctx.strokeStyle='#e4efff';ctx.lineWidth=2;
      ctx.beginPath();ctx.roundRect(-bw,-bh,bw*2,bh*2,7);ctx.fill();ctx.stroke();
      ctx.fillStyle=color;
      for(let row=-1;row<=1;row+=2){
        for(let col=-1;col<=1;col++){
          const bx=col*bw*.62,by=row===-1?-bh*.48:bh*.48;
          ctx.beginPath();ctx.roundRect(bx-bw*.27,by-bh*.38,bw*.54,bh*.72,4);ctx.fill();ctx.stroke();
        }
      }
      ctx.fillStyle='rgba(255,255,255,.72)';ctx.fillRect(-bw*.78,-bh*.7,bw*1.56,3);
    }else if(o.type==='blocker'){
      const color=o.palette[o.paletteIndex%o.palette.length];
      ctx.shadowColor=color;ctx.shadowBlur=18;
      const g=ctx.createLinearGradient(-o.w/2,-o.h/2,o.w/2,o.h/2);
      g.addColorStop(0,'rgba(255,255,255,.9)');g.addColorStop(.12,color);g.addColorStop(.65,'#31316d');g.addColorStop(1,'#17173d');
      ctx.fillStyle=g;ctx.strokeStyle='#dffaff';ctx.lineWidth=2.5;
      ctx.beginPath();ctx.roundRect(-o.w/2,-o.h/2,o.w,o.h,12);ctx.fill();ctx.stroke();
      ctx.strokeStyle=color;ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(-o.w/2+8,0);ctx.lineTo(-o.w/2+18,-o.h/2+7);ctx.moveTo(o.w/2-8,0);ctx.lineTo(o.w/2-18,o.h/2-7);ctx.stroke();
      ctx.fillStyle='#fff';ctx.globalAlpha=.65;
      for(let i=-1;i<=1;i++){ctx.beginPath();ctx.arc(i*o.w*.22,0,2.5,0,Math.PI*2);ctx.fill();}
    }else if(o.type==='meteor'){
      ctx.shadowColor='#ff824c';ctx.shadowBlur=24;
      ctx.save();ctx.rotate(-.55);ctx.globalAlpha=.65;
      const trail=ctx.createLinearGradient(0,-o.r*2.8,0,o.r*.2);
      trail.addColorStop(0,'rgba(255,82,70,0)');trail.addColorStop(.45,'rgba(255,146,74,.75)');trail.addColorStop(1,'rgba(255,224,122,.95)');
      ctx.fillStyle=trail;ctx.beginPath();ctx.moveTo(-o.r*.75,o.r*.15);ctx.lineTo(-o.r*.35,-o.r*3.1);ctx.lineTo(o.r*.12,-o.r*2.4);ctx.lineTo(o.r*.7,o.r*.15);ctx.closePath();ctx.fill();ctx.restore();
      const fire=o.paletteIndex===1?'#ff7961':'#ff9f55';
      ctx.fillStyle=fire;ctx.strokeStyle='#ffe29a';ctx.lineWidth=2.5;
      ctx.beginPath();
      for(let i=0;i<9;i++){const a=i/9*Math.PI*2,rr=o.r*(i%2?.72:.96);const px=Math.cos(a)*rr,py=Math.sin(a)*rr;i?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle='rgba(120,32,43,.58)';ctx.beginPath();ctx.arc(-o.r*.28,-o.r*.12,o.r*.22,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(o.r*.33,o.r*.28,o.r*.13,0,Math.PI*2);ctx.fill();
    }else if(o.type==='alien'){
      const pulse=2+Math.sin(performance.now()/120)*2;
      ctx.shadowColor='#63ffb2';ctx.shadowBlur=20;
      ctx.fillStyle='#67d98a';ctx.strokeStyle='#17204f';ctx.lineWidth=3;
      ctx.beginPath();ctx.ellipse(0,2,o.r*.78,o.r*.68,0,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.fillStyle='#91ffbd';ctx.beginPath();ctx.ellipse(0,-o.r*.45,o.r*.48,o.r*.32,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#17204f';ctx.beginPath();ctx.ellipse(-8,-4,5,8,.25,0,Math.PI*2);ctx.ellipse(8,-4,5,8,-.25,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#17204f';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,6,6,.15*Math.PI,.85*Math.PI);ctx.stroke();
      ctx.fillStyle='#ff79b0';ctx.beginPath();ctx.arc(-o.r*.9,o.r*.15,3+pulse*.2,0,Math.PI*2);ctx.arc(o.r*.9,o.r*.15,3+pulse*.2,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#5ee99f';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-o.r*.5,-o.r*.75);ctx.lineTo(-o.r*.75,-o.r*1.15);ctx.moveTo(o.r*.5,-o.r*.75);ctx.lineTo(o.r*.75,-o.r*1.15);ctx.stroke();
    }else if(o.type==='astronaut'){
      ctx.shadowColor='#70dfff';ctx.shadowBlur=16;
      ctx.fillStyle='#eef8ff';ctx.strokeStyle='#17204f';ctx.lineWidth=3;
      ctx.beginPath();ctx.roundRect(-o.r*.62,-o.r*.2,o.r*1.24,o.r*1.05,8);ctx.fill();ctx.stroke();
      ctx.fillStyle='#8ddfff';ctx.beginPath();ctx.arc(0,-o.r*.48,o.r*.62,0,Math.PI*2);ctx.fill();ctx.stroke();
      const glass=ctx.createLinearGradient(-8,-24,10,-8);glass.addColorStop(0,'#2f376f');glass.addColorStop(.55,'#5e83b8');glass.addColorStop(1,'#9feaff');
      ctx.fillStyle=glass;ctx.beginPath();ctx.arc(0,-o.r*.48,o.r*.42,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#17204f';ctx.stroke();
      ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-5,-16,4,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#ff7a78';ctx.beginPath();ctx.roundRect(-o.r*.42,o.r*.05,o.r*.84,o.r*.28,4);ctx.fill();ctx.stroke();
      ctx.fillStyle='#ffcb55';ctx.beginPath();ctx.arc(-o.r*.55,o.r*.18,4,0,Math.PI*2);ctx.arc(o.r*.55,o.r*.18,4,0,Math.PI*2);ctx.fill();
    }else{
      const color=o.palette[o.paletteIndex%o.palette.length];
      ctx.shadowColor=color;ctx.shadowBlur=14;
      const g=ctx.createRadialGradient(-o.r*.35,-o.r*.4,2,-o.r*.1,-o.r*.1,o.r*1.15);
      g.addColorStop(0,'#d9eff5');g.addColorStop(.28,color);g.addColorStop(.68,'#59658f');g.addColorStop(1,'#25284f');
      ctx.fillStyle=g;ctx.strokeStyle='rgba(205,229,255,.78)';ctx.lineWidth=2.2;
      ctx.beginPath();
      for(let i=0;i<12;i++){const a=i/12*Math.PI*2,rr=o.r*(i%4===0?.82:i%3===0?1.02:.92);const px=Math.cos(a)*rr,py=Math.sin(a)*rr;i?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle='rgba(24,24,70,.38)';
      for(const c of o.craters){const px=Math.cos(c.a)*o.r*c.d,py=Math.sin(c.a)*o.r*c.d;ctx.beginPath();ctx.ellipse(px,py,o.r*c.s,o.r*c.s*.72,.3,0,Math.PI*2);ctx.fill();}
    }
    ctx.restore();
  }

  function loop(now){
    if(!running||paused)return;
    const dt=Math.min((now-last)/1000,.032);last=now;update(dt);draw();
    if(running&&!paused)requestAnimationFrame(loop);
  }

  window.addEventListener('resize',resize);resize();initStars();draw();
  $('startBtn').addEventListener('click',startGame);$('restartBtn').addEventListener('click',restart);$('pauseBtn').addEventListener('click',togglePause);$('musicBtn').addEventListener('click',toggleMusic);
  $('resumeBtn').addEventListener('click',togglePause);$('retryBtn').addEventListener('click',restart);ui.next.addEventListener('click',nextLevel);
  window.addEventListener('keydown',e=>{if(['ArrowLeft','a','A','ArrowRight','d','D',' '].includes(e.key))e.preventDefault();if(e.key==='ArrowLeft'||e.key.toLowerCase()==='a')keys.left=true;if(e.key==='ArrowRight'||e.key.toLowerCase()==='d')keys.right=true;if(e.key===' '||e.key==='Escape')togglePause();});
  window.addEventListener('keyup',e=>{if(e.key==='ArrowLeft'||e.key.toLowerCase()==='a')keys.left=false;if(e.key==='ArrowRight'||e.key.toLowerCase()==='d')keys.right=false;});
  const bind=(id,key)=>{const b=$(id);const on=e=>{e.preventPreventDefault;keys[key]=true;};b.addEventListener('pointerdown',e=>{e.preventDefault();keys[key]=true;b.setPointerCapture(e.pointerId);});b.addEventListener('pointerup',()=>keys[key]=false);b.addEventListener('pointercancel',()=>keys[key]=false);};
  bind('leftBtn','left');bind('rightBtn','right');
})();
