'use strict';
let pausedMove = null;
let resumePath = [];
let recoveryTile;
function clearRecoveryCue() {
  if (recoveryTile !== undefined) grid.children[recoveryTile]?.classList.remove('suggested');
  recoveryTile=undefined;
}
function tileName(i) {
  return board[i].toUpperCase()+' in row '+(Math.floor(i/round.size)+1)+', column '+(i%round.size+1);
}
function possibleMove(path, familiarExtension = false) {
  const prefix = path.map(i => board[i]).join('');
  // A word may have several routes. Check continuation from the actual tiles.
  for (const word of solutions.keys()) {
    if (familiarExtension && (word === prefix || !familiarity(word))) continue;
    if (word === round.demoWord || round.found.has(word) || !word.startsWith(prefix)) continue;
    const route = continueFrom(word,path,board,neighbors);
    if (route) return {word,route};
  }
  return null;
}
function checkDirection() {
  if (livePreview || !round.guided || round.finished || round.opening || selection.length < 2 || possibleMove(selection)) return;
  tick();
  if (round.finished) return;
  const bad = selection.at(-1);
  const prefix = selection.slice(0,-1);
  const alternative = possibleMove(prefix);
  clearRecoveryCue();
  const restart = !alternative && [...solutions.entries()].find(([word]) =>
    word !== round.demoWord && !round.found.has(word));
  const next = alternative ? alternative.route[prefix.length] : restart?.[1][0];
  const advice = next === undefined ? 'That path ends here. Tap Keep word to bank '+alternative.word.toUpperCase()+'.' :
    'Lift, then touch the gold '+board[next].toUpperCase()+'.';
  if (round.found.has(selection.map(i=>board[i]).join(''))) return;
  round.hadPause = true;
  pausedMove = {at:Date.now(),prefix:alternative ? prefix : [],next};
  paint(pausedMove.prefix);
  grid.children[bad].classList.add('dead-end');
  if (next !== undefined) grid.children[next].classList.add('suggested');
  $('guidance').hidden=false;
  setStatus('');
  $('guidanceText').textContent=advice;
  $('resumeGuide').textContent=next===undefined && alternative ? 'Keep word' : 'Skip';
  (round.pauses ||= []).push({
    attempt:[...selection], next, message:'Stopped at '+board[bad].toUpperCase()+'. '+advice,
    elapsedMs:Math.max(0,Date.now()-round.startedAt-round.pausedMs)
  });
  for (const id of ['guess','clear','submit']) $(id).disabled=true;
}

const skillLabels = {extend:'Extensions', reverse:'Reversals', branch:'New endings'};
function recentSkills() {
  const profile = {};
  for (const kind of Object.keys(skillLabels)) {
    const samples = (history.sessions || []).filter(s => s.timed && !s.drill && s.skills?.[kind]?.chances).slice(-8);
    const chances = samples.reduce((sum,s) => sum+s.skills[kind].chances,0);
    const hits = samples.reduce((sum,s) => sum+s.skills[kind].hits,0);
    profile[kind] = {hits,chances,rate:(hits+1)/(chances+2)};
  }
  return profile;
}
function trainingFocus() {
  const profile = recentSkills();
  return Object.keys(profile).filter(k=>profile[k].chances>=3 && profile[k].rate<.7)
    .sort((a,b)=>profile[a].rate-profile[b].rate)[0];
}
function hasPracticePair(kind) {
  if (!kind) return true;
  const starts = new Set();
  for (const [word,path] of solutions) {
    if (!familiarity(word) || path.length>5) continue;
    const reverse = [...path].reverse().map(i=>board[i]).join('');
    if (kind==='reverse' && word!==reverse && solutions.has(reverse) && familiarity(reverse)) return true;
    const base = path.slice(0,-1).map(i=>board[i]).join('');
    if (kind==='extend' && solutions.has(base) && familiarity(base)) return true;
    const start = path.slice(0,2).join(',');
    if (kind==='branch' && path.length===3 && starts.has(start)) return true;
    if (path.length===3) starts.add(start);
  }
  return false;
}
function relatedMoves(entry) {
  const moves = [];
  const reverse = [...entry.path].reverse();
  const backwards = reverse.map(i=>board[i]).join('');
  const start = entry.path.slice(0,2);
  const stem = start.map(i=>board[i]).join('');
  for (const word of solutions.keys()) {
    if (word===entry.word || !familiarity(word) || word.length>8) continue;
    let kind, path;
    if (word===backwards) {
      kind='reverse';
      path=reverse;
    } else if (word.startsWith(entry.word)) {
      kind='extend';
      path=continueFrom(word,entry.path,board,neighbors);
      if (path && path.length>entry.path.length+2) continue;
    } else if (word.startsWith(stem) && word.length<=5 && !entry.word.startsWith(word)) {
      kind='branch';
      path=continueFrom(word,start,board,neighbors);
    }
    if (path) moves.push({kind,word,path,base:entry.word,origin:entry.path});
  }
  return moves;
}
function recordAttempt(word, outcome) {
  const tutor=round.tutor;
  if (!tutor) return;
  tutor.attempts.push({word:word.slice(0,32),outcome,path:[...selection],
    elapsedMs:Date.now()-round.startedAt-round.pausedMs});
  if (outcome!=='found') tutor.errors++;
}
function skillResult(entry) {
  const tutor=round.tutor;
  const hit=tutor.moves.find(m=>m.word===entry.word && m.path.join()===entry.path.join());
  const prompt=round.pauses.slice().reverse().find(p=>p.target===entry.word);
  entry.help=prompt?.revealed?'path shown':prompt?'clue offered':tutor.assisted.has(entry.word)?'related clue':'none';
  entry.assisted=entry.help!=='none';
  if (hit) {
    entry.skill=hit.kind;
    if (!entry.assisted) tutor.skills[hit.kind].hits++;
  }
  const fresh=relatedMoves(entry).filter(m=>!round.found.has(m.word));
  for (const m of fresh) {
    if (tutor.moves.some(other=>other.word===m.word)) continue;
    tutor.moves.push(m);
    tutor.skills[m.kind].chances++;
  }
  tutor.errors=0;
  tutor.lastFind=Date.now();
  tutor.nextCue=tutor.lastFind+(round.waitTest || 5500);
  const shown=entry.word.toUpperCase();
  if (!hit) return shown+'  +1';
  const action={extend:'Extended',reverse:'Reversed',branch:'Reused the start of'};
  return action[hit.kind]+' '+hit.base.toUpperCase()+' → '+shown+'  +1';
}
function nextLesson(preferred) {
  const t=round.tutor;
  const score=m=> (m.base===preferred?15:0)+(m.kind===t.focus?3:0)
    + (m.kind==='reverse'?4:m.kind==='extend'?3:0)
    + familiarity(m.word)*2 - m.path.length - (t.assisted.has(m.word)?10:0);
  const best=t.moves.filter(m=>!round.found.has(m.word)).sort((a,b)=>score(b)-score(a))[0];
  if (best) return best;
  return t.starts.find(move=>!round.found.has(move.word) && !t.assisted.has(move.word))
    || t.starts.find(move=>!round.found.has(move.word));
}
function lessonText(move) {
  const base=move.base?.toUpperCase();
  switch (move.kind) {
    case 'reverse': return 'Read '+base+' backwards. Can you swipe it from the other end?';
    case 'extend': return 'Try '+base+' again. What can you add at the end?';
    case 'branch': return 'Keep '+move.origin.slice(0,2).map(i=>board[i]).join('').toUpperCase()+' from '+base+'. Change the ending.';
    default: return 'Look for a '+move.word.length+'-letter word starting on the marked tile.';
  }
}
function markLesson(move) {
  const cue=move.kind==='branch' ? move.origin.slice(0,2) : move.origin || [move.path[0]];
  for (const i of cue) grid.children[i].classList.add('strategy-cue');
}
function hideLesson() {
  for (const tile of grid.querySelectorAll('.strategy-cue')) tile.classList.remove('strategy-cue');
  $('resumeTutor').hidden=true;
  $('strategyNext').hidden=true;
}
function resumeTutor(reason) {
  const t=round?.tutor;
  if (!t || round.finished) return;
  if (t.pauseAt!=null) {
    const wait=Date.now()-t.pauseAt;
    Object.assign(round.pauses.at(-1),{waitMs:wait,exit:reason==='end'?'end':reason?.target===$('resumeTutor')?'keep playing':'input'});
    round.ends+=wait;
    round.pausedMs+=wait;
    t.pauseAt=null;
    $('mode').textContent='Coaching on';
    t.nextCue=Date.now()+8000;
    t.errors=0;
    setStatus('Keep playing anywhere.');
  }
  hideLesson();
  if (t.reveal) paint();
  t.reveal=null;
}
function offerLesson(preferred,trigger='idle') {
  const t=round.tutor;
  if (!round.guided || t.pauseAt!=null || selection.length || $('guess').value || swipePointer!==null) return;
  const move=nextLesson(preferred);
  if (!move) return;
  t.pauseAt=Date.now();
  t.reveal=move;
  t.assisted.add(move.word);
  for (const other of t.moves) {
    if (move.base && move.base===other.base && move.kind===other.kind) t.assisted.add(other.word);
  }
  round.pauses.push({trigger,kind:move.kind,target:move.word,revealed:false,attempt:move.origin || [],next:move.path[0],message:lessonText(move),
    elapsedMs:t.pauseAt-round.startedAt-round.pausedMs});
  $('mode').textContent='Time paused';
  markLesson(move);
  setStatus(lessonText(move));
  $('strategyNext').textContent='Show path';
  $('strategyNext').hidden=false;
  $('resumeTutor').hidden=false;
}
function tutorTick() {
  const t=round.tutor;
  if (t && round.guided && Date.now()>=t.nextCue && round.ends-Date.now()>1500) offerLesson();
}
function showTutorMove(entry, feedback='') {
  const t=round.tutor;
  const message=feedback || (entry ? skillResult(entry) : 'Swipe any word. Lift to score.');
  setStatus(message);
  if (!round.guided) return;
  if (feedback && t.errors>=2) {
    offerLesson(entry?.word,'errors');
    if (t.pauseAt!=null) return;
  }
  $('strategyNext').textContent='Hint';
  $('strategyNext').hidden=!nextLesson();
}
function tutorHint() {
  if (!round?.tutor || round.finished || !round.guided || selection.length || $('guess').value) return;
  const t=round.tutor;
  if (!t.reveal) return offerLesson(undefined,'requested');
  hideLesson();
  round.pauses.at(-1).revealed=true;
  paint(t.reveal.path);
  setStatus(t.reveal.word.toUpperCase()+' · Trace it, or start anywhere.');
  $('resumeTutor').hidden=false;
}
function beginTutor(focus) {
  const starts=[...solutions].filter(([word])=>familiarity(word))
    .map(([word,path])=>({word,path,kind:'start'}));
  const counts=new Map();
  for (const {path} of starts) counts.set(path[0],(counts.get(path[0])||0)+1);
  starts.sort((a,b)=>counts.get(b.path[0])-counts.get(a.path[0]) || a.path.length-b.path.length);
  round.tutor={focus,starts,assisted:new Set(),attempts:[],errors:0,moves:[],
    skills:Object.fromEntries(Object.keys(skillLabels).map(k=>[k,{hits:0,chances:0}]))};
  $('resumeTutor').hidden=true;
  $('tutorReview').hidden=true;
  $('playSettings').open=false;
  $('progressDetails').open=false;
}

function resetGuide() {
  clearRecoveryCue(); pausedMove=null; resumePath=[]; $('guidance').hidden=true;
  for (const tile of grid.children) tile.classList.remove('dead-end','suggested');
}
function resumeGuide(skip = false) {
  if (!pausedMove) return;
  const wait=Date.now()-pausedMove.at;
  const prefix=skip ? [] : pausedMove.prefix;
  const next=skip ? undefined : pausedMove.next;
  round.ends+=wait;
  round.pausedMs+=wait;
  if (livePreview) round.pauses.at(-1).outcome=skip ? 'skipped' : 'followed';
  resetGuide();
  recoveryTile=next;
  if (next !== undefined) grid.children[next].classList.add('suggested');
  resumePath=prefix;
  selection=[...prefix];
  $('guess').value=prefix.map(i=>board[i]).join('');
  paint(selection);
  for (const id of ['guess','clear','submit']) $(id).disabled=false;
  setStatus(next !== undefined ? 'Keep swiping, then lift to submit.' : 'Swipe to find a word.');
}
function takeRecoveryTile(index) {
  if (!pausedMove) return true;
  if (index !== pausedMove.next && (livePreview || index !== pausedMove.prefix.at(-1))) return false;
  resumeGuide();
  return true;
}
$('resumeGuide').onclick=()=>{
  if (!pausedMove) return;
  const keep=pausedMove.next===undefined && pausedMove.prefix.length;
  resumeGuide(!keep);
  if (keep) submit({preventDefault(){}});
};

// Intersect each sampled finger segment with inner circles around the letters.
// Sort crossings in travel order so a fast swipe can include intermediate tiles.
function crossedCenters(from,to,centers) {
  const dx=to.x-from.x, dy=to.y-from.y;
  const length=dx*dx+dy*dy;
  if (!length) return [];
  const hits=[];
  for (const {x,y,r,i} of centers) {
    const ox=from.x-x, oy=from.y-y;
    const projection=-(ox*dx+oy*dy)/length;
    const closest=Math.max(0,Math.min(1,projection));
    if ((ox+closest*dx)**2+(oy+closest*dy)**2 > r*r) continue;
    const perp=(ox*dy-oy*dx)**2/length;
    hits.push({i,t:Math.max(0,projection-Math.sqrt(Math.max(0,r*r-perp)/length))});
  }
  return hits.sort((a,b)=>a.t-b.t).map(hit=>hit.i);
}

function clearStrategyCue() {
  grid.querySelector('.strategy-cue')?.classList.remove('strategy-cue');
  $('strategyNext').hidden=true;
}

function offerExtensionNudge(entry) {
  if (livePreview || !round.guided || round.target || round.strategyCheck || round.strategyNudge || entry.input !== 'tiles') return;
  for (const word of solutions.keys()) {
    if (word === entry.word || round.found.has(word) || !word.startsWith(entry.word) || !familiarity(word)) continue;
    const route=continueFrom(word,entry.path,board,neighbors);
    if (!route) continue;
    round.strategyNudge = {base:entry.word, path:entry.path, next:route[entry.path.length]};
    $('strategyNext').hidden=false;
    const lastTile = grid.children[entry.path.at(-1)];
    lastTile.classList.add('strategy-cue');
    animateFeedback(lastTile,{opacity:[1,.7,1]},480);
    setStatus('You found '+entry.word.toUpperCase()+'. Check the tiles touching its last letter for a longer word.');
    break;
  }
}

function foundExtensionUnaided(entries) {
  return entries.some((entry,index) => entry.input === 'tiles' &&
    entries.slice(0,index).some(base => base.input === 'tiles' && base.path.length < entry.path.length &&
      base.path.every((tile,i) => entry.path[i] === tile)));
}

$('strategyNext').onclick=()=>{
  if (livePreview) return tutorHint();
  const nudge=round?.strategyNudge;
  if (!nudge || pausedMove || round.finished) return;
  clearRecoveryCue();
  recoveryTile=nudge.next;
  grid.children[recoveryTile].classList.add('suggested');
  resumePath=[...nudge.path];
  selection=[...nudge.path];
  $('guess').value=nudge.base;
  paint(selection);
  $('strategyNext').hidden=true;
  setStatus('Touch '+tileName(nudge.path.at(-1))+' and slide to '+tileName(recoveryTile)+'.');
};
