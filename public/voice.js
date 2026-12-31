// Озвучка для ТВ и телефона. На Android отмена фразы срабатывает с задержкой и глушит следующую,
// поэтому после отмены ждём, а если фраза не прозвучала, пробуем ещё раз.
var Voice=(function(){
 var syn=window.speechSynthesis,n=0,cur=null;
 var ok=!!(syn&&window.SpeechSynthesisUtterance);
 function ru(){if(!ok)return null;var v=syn.getVoices().filter(function(x){return/^ru/i.test(x.lang)});return v.filter(function(x){return/google|natural|online/i.test(x.name)})[0]||v[0]||null}
 function stop(){n++;if(ok&&(syn.speaking||syn.pending)){syn.cancel();return true}return false}
 function say(t,done){if(!ok)return;var busy=stop(),id=n,tries=0;
  function again(){if(id!==n||tries>2)return;if(syn.speaking||syn.pending)syn.cancel();setTimeout(go,400)}
  function go(){if(id!==n)return;tries++;var my=tries,t0=0,sp=Date.now(),over=false,v=ru();if(!v&&syn.getVoices().length)return;
   var u=cur=new SpeechSynthesisUtterance(t);if(v)u.voice=v;u.lang='ru-RU';u.rate=1.06;u.pitch=.85;
   u.onstart=function(){t0=Date.now()};
   u.onend=u.onerror=function(){over=true;if(id!==n||my!==tries)return;if(Date.now()-(t0||sp)<t.length*15)again();else if(done)done()};
   syn.speak(u);
   setTimeout(function(){if(id===n&&my===tries&&!t0&&!over&&!syn.speaking)again()},2500)}
  setTimeout(go,busy?350:30)}
 return{ok:ok,say:say,stop:stop,ru:ru}})();
