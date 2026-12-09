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

function showTutorMove(entry, feedback = '') {
  const extension = entry && entry.input === 'tiles' && possibleMove(entry.path,true);
  const suggested = extension || round.tutorPlan.find(move => !round.found.has(move.word));
  const banked = feedback || (entry ? entry.word.toUpperCase()+' counts. ' : '');
  if (!suggested) {
    setStatus(banked+'You found every word on this board.');
    return;
  }
  const path=extension?.route || suggested.path;
  round.tutorHint={path, focus:extension ? entry.path.at(-1) : path[0], word:suggested.word, revealed:false};
  $('strategyNext').textContent='Hint';
  $('strategyNext').hidden=false;
  const extra = extension && suggested.word.length - entry.word.length;
  const prompt=extension
    ? 'Can you add '+extra+' '+(extra === 1 ? 'letter' : 'letters')+' after the last '+board[entry.path.at(-1)].toUpperCase()+'?'
    : 'Try finding a '+suggested.word.length+'-letter word from '+tileName(path[0])+'.';
  setStatus(banked+prompt);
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
  if (livePreview) {
    const hint=round?.tutorHint;
    if (!hint || round.finished || selection.length || $('guess').value) return;
    if (hint.revealed) {
      clearStrategyCue();
      paint(hint.path);
      setStatus(hint.word.toUpperCase()+' follows the numbered path. Try it or keep exploring.');
    } else {
      grid.children[hint.focus].classList.add('strategy-cue');
      hint.revealed=true;
      $('strategyNext').textContent='Show path';
      setStatus('Check the tiles around the outlined '+board[hint.focus].toUpperCase()+'.');
    }
    return;
  }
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
