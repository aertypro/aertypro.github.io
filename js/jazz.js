/* Floating jazz player (shared by the blog). Same track as the home page. */
(function(){
  var TRACKS=[{t:"Modern Jazz Samba",src:"https://upload.wikimedia.org/wikipedia/commons/d/d4/Modern_Jazz_Samba_%28ISRC_USUAN1100153%29.mp3"}];
  var box=document.createElement('div'); box.className='jazz'; box.id='jazz';
  box.innerHTML='<button type="button" class="jz-play" aria-label="Play jazz" aria-pressed="false">'+
    '<svg class="i-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7.5-4.5z" fill="currentColor"/></svg>'+
    '<svg class="i-pause" viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="3.5" width="2.6" height="9" rx=".6" fill="currentColor"/><rect x="9.4" y="3.5" width="2.6" height="9" rx=".6" fill="currentColor"/></svg>'+
    '</button><div class="jz-info"><span class="jz-label">Jazz <span class="jz-eq" aria-hidden="true"><i></i><i></i><i></i></span></span>'+
    '<span class="jz-track">Press play</span></div><audio preload="none"></audio>';
  document.body.appendChild(box);
  var a=box.querySelector('audio'), play=box.querySelector('.jz-play'), name=box.querySelector('.jz-track');
  a.volume=0.45; a.loop=true;
  function setUI(on){box.classList.toggle('on',on);play.setAttribute('aria-pressed',on);play.setAttribute('aria-label',on?'Pause jazz':'Play jazz')}
  play.addEventListener('click',function(){ if(!a.src){a.src=TRACKS[0].src;name.textContent=TRACKS[0].t} if(a.paused){a.play().catch(function(){})}else{a.pause()} });
  a.addEventListener('play',function(){setUI(true)}); a.addEventListener('pause',function(){setUI(false)});
  a.addEventListener('error',function(){ if(a.src){name.textContent='Music unavailable';setUI(false)} });
})();
