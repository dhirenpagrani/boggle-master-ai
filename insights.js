// Only sample the playing surface. Keep traces bounded, even during long swipes.
let activeTrace=null;
function startInsights(){
  if ($('tracing').checked) round.traces=[];
  if ($('experiment').checked && round.guided && !round.target)
    round.waitTest=Math.random()<.5?5500:10000;
}
function beginTrace(e){
  if (round.traces.length>=100) return;
  activeTrace={rect:grid.getBoundingClientRect(),points:[],start:e.timeStamp};
  tracePoint(e);
}
function tracePoint(e){
  const {rect,points,start}=activeTrace;
  const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height;
  if (x<0||y<0||x>1||y>1||points.length>=64) return;
  const t=Math.round(e.timeStamp-start);
  if (points.length && t-points.at(-1)[2]<16 && e.type!=='pointerup') return;
  points.push([Math.round(x*1000),Math.round(y*1000),t]);
}
function endTrace(exit){
  if (!activeTrace) return;
  round.traces.push({exit,points:activeTrace.points,path:selection.slice(),elapsedMs:Date.now()-round.startedAt-round.pausedMs});
  activeTrace=null;
}
function pace(rounds){
  const n=rounds.reduce((a,s)=>a+s.submissions.filter(e=>!e.assisted).length,0);
  return (60*n/rounds.reduce((a,s)=>a+s.duration,0)).toFixed(1);
}
function refreshInsights(){
  const sessions=history.sessions||[], s=sessions.at(-1);
  $('exportOne').disabled=$('exportTen').disabled=!s;
  if (!s) { $('stats').textContent='Play a round to start your private report.';return; }
  const attempts=s.attempts||[], pauses=s.pauses||[];
  const invalid=attempts.filter(e=>e.outcome==='invalid');
  const repeats=attempts.filter(e=>e.outcome==='repeat');
  const times=[0,...s.submissions.map(e=>e.elapsedMs),s.timed?s.duration*1000:s.activeMs??s.submissions.at(-1)?.elapsedMs??0];
  const maxGap=Math.max(...times.slice(1).map((v,i)=>v-times[i]));
  $('stats').textContent='Last round · '+s.submissions.length+' found · '+(maxGap/1000).toFixed(1)+'s longest gap between finds or round boundaries. '+(s.attempts?invalid.length+' rejected · '+repeats.length+' repeated. ':'')+pauses.length+' coaching pauses.'+(s.build?' '+pauses.filter(p=>p.revealed).length+' paths shown.':'');
  const retries=attempts.filter((e,i)=>{
    const next=attempts[i+1];
    return e.outcome==='invalid' && next?.outcome==='found' && next.elapsedMs-e.elapsedMs<3000 &&
      e.path.length>=2 && e.path.slice(0,2).every((tile,j)=>next.path[j]===tile);
  });
  const matched=sessions.filter(r=>r.timed&&!r.drill&&r.guided===s.guided&&r.size===s.size&&r.duration===s.duration&&r.skills);
  $('diagnosis').textContent=retries.length?'Review '+retries[0].word.toUpperCase()+' in Replay last round. A quick correction started on the same two tiles. Check for a swipe issue.':
    matched.length?pace(matched.slice(-5))+' unassisted words/min in the last '+Math.min(5,matched.length)+' complete rounds with these settings.':'Complete a timed round to measure your pace.';
  $('results').textContent=[5500,10000].map(ms=>{
    const group=matched.filter(r=>r.waitTest===ms);
    return ms/1000+'s wait · '+(group.length?pace(group)+' unassisted words/min ('+group.length+' rounds)':'no rounds');
  }).join('  /  ')+' · Last round’s settings. Board difficulty varies.';
}
function setupTimeline(s){
  const events=[...(s.attempts||s.submissions.map(e=>({...e,outcome:'found'}))),...(s.pauses||[]).map(p=>({...p,path:p.attempt} ))];
  for (const trace of s.traces||[]){
    const e=events.find(e=>e.outcome && !e.trace && trace.exit==='pointerup' && e.elapsedMs>=trace.elapsedMs && e.elapsedMs-trace.elapsedMs<100 && String(e.path)===String(trace.path));
    if(e) e.trace=trace;
    else events.push({...trace,trace,outcome:'unfinished swipe'});
  }
  events.sort((a,b)=>a.elapsedMs-b.elapsedMs);
  $('timeline').hidden=!events.length;
  if(!events.length) return;
  const slider=$('scrub');
  slider.max=events.length-1;
  function show(i){
    slider.value=i;
    const e=events[i];
    drawReviewPath(e.path||[],undefined,e.next);
    if(e.trace?.points.length){
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 1000 1000');
      const line=document.createElementNS(svg.namespaceURI,'polyline');
      line.setAttribute('points',e.trace.points.map(([x,y])=>x+','+y).join(' '));
      line.setAttribute('style','fill:none;stroke:#cd491b;stroke-width:12;stroke-linecap:round;opacity:.75');
      svg.append(line); $('planBoard').append(svg);
    }
    $('moment').textContent=(i+1)+' / '+events.length+' · '+(e.elapsedMs/1000).toFixed(1)+'s';
    const found=s.submissions.find(f=>f.word===e.word);
    $('planPath').textContent=e.message?e.message+(e.waitMs!=null?' · '+(e.waitMs/1000).toFixed(1)+'s paused · '+(e.revealed?'path shown':'clue only'):''):
      (e.word||'').toUpperCase()+' · '+e.outcome+(e.outcome==='found'&&found?.help?' · '+(found.help==='none'?'independent':found.help):'');
    $('backStep').disabled=i===0;
    $('advance').disabled=i===events.length-1;
  }
  slider.oninput=()=>show(+slider.value);
  $('advance').onclick=()=>show(+slider.value+1);
  $('backStep').onclick=()=>show(+slider.value-1);
  show(0);
}
function exportGames(n){
  const rounds=history.sessions.slice(-n).map(({startedAt,endedAt,...rest})=>rest);
  const blob=new Blob([JSON.stringify({schema:1,rounds})],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download='game-review-'+rounds.length+'.json';
  document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  $('saveNotice').textContent='Attach the downloaded JSON file in chat for a review. Nothing is sent automatically.';
}
if(livePreview){
  $("lastRound").textContent="Replay last round";
  for(const id of ['tracing','experiment']){
    try { $(id).checked=localStorage.getItem(storageKey+id)==='on'; } catch {}
    $(id).onchange=()=>{
      try {localStorage.setItem(storageKey+id,$(id).checked?'on':'off');}
      catch {$('saveNotice').textContent='Settings apply to this visit only.';}
    };
  }
  $('exportOne').onclick=()=>exportGames(1);
  $('exportTen').onclick=()=>exportGames(10);
  $('purge').onclick=()=>{
    if(!confirm('Permanently erase all live coach rounds, progress and swipe traces from this browser?'))return;
    try {
      for(const suffix of ['tracing','experiment',''])localStorage.removeItem(storageKey+suffix);
      location.reload();
    } catch {$('saveNotice').textContent='Could not erase browser data.';}
  };
  refreshInsights();
}
