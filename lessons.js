'use strict';
const lessonNames = {ending:'Extend a word',route:'Find another route',branch:'Change the ending'};
function continueFrom(word, prefix, letters, adjacent) {
  const spelling = prefix.map(i => letters[i]).join('');
  if (!word.startsWith(spelling)) return null;
  if (spelling === word) return prefix;
  for (const i of adjacent[prefix.at(-1)]) {
    if (prefix.includes(i) || !word.startsWith(letters[i],spelling.length)) continue;
    const full = continueFrom(word,[...prefix,i],letters,adjacent);
    if (full) return full;
  }
  return null;
}
function classifyMove(base, word, canonical, letters, adjacent) {
  if (word === base.word || base.path.length < 2) return;
  if (word.startsWith(base.word)) {
    const same = continueFrom(word,base.path,letters,adjacent);
    return {kind:same ? 'ending' : 'route', path:same || canonical,
      cue:same ? base.path : canonical.slice(0,1)};
  }
  const prefix = base.path.slice(0,2);
  const path = continueFrom(word,prefix,letters,adjacent);
  if (path) return {kind:'branch',path,cue:prefix};
}
let extraActive = false, clue, clueLevel = 0, replayTimer;
function stopSecondLook() {
  clearTimeout(replayTimer);
  extraActive = false;
  clue = null;
  clueLevel = 0;
}
function saveSecondLook() {
  try { localStorage.setItem(storageKey,JSON.stringify(history)); }
  catch { storageAvailable=false; }
}
function sessionRecord() { return history.sessions.at(-1); }
function prepareSecondLook() {
  stopSecondLook();
  const session = sessionRecord();
  session.extraFinds = [];
  $('lessonBox').hidden=false;
  $('start').hidden=true;
  $('practice').hidden=!missed.length;
  $('practice').textContent='Practice one move';
  $('hint').hidden=true;
  $('lessonPrompt').textContent=round.found.size+' words found. Try one useful move on this board.';
}
function bestClue() {
  let best, highest = -Infinity;
  const already = new Set(sessionRecord().extraFinds.map(e=>e.word));
  for (const word of missed) {
    if (!familiarity(word) || already.has(word)) continue;
    for (const base of round.submissions) {
      if (base.input !== 'tiles') continue;
      const move = classifyMove(base,word,solutions.get(word),board,neighbors);
      if (!move) continue;
      const score = familiarity(word)*4 + (move.kind==='ending'?5:0) - (move.path.length-move.cue.length);
      if (score > highest) {highest=score;best={...move,word,base};}
    }
  }
  return best;
}
function beginSecondLook(move) {
  stopSecondLook(); clear(); replay='';
  extraActive=true;
  const chosen=livePreview && move?.word;
  clue=chosen ? null : bestClue();
  const session=sessionRecord();
  session.extraAttempts=(session.extraAttempts || 0)+1;
  saveSecondLook();
  $('mode').textContent='Untimed practice';
  $('clock').textContent='∞';
  $('practice').hidden=true;
  $('hint').hidden=!clue;
  $('hint').textContent='Give me a clue';
  for (const id of ['guess','submit','clear']) $(id).disabled=false;
  if (chosen) {
    $('lessonPrompt').textContent=lessonText(move);
    markLesson(move);
    $('tutorReview').hidden=false;
    $('tutorReview').onclick=()=>{
      hideLesson();
      clueLevel=1;
      paint(move.path);
      $('lessonPrompt').textContent='Swipe '+move.word.toUpperCase()+' from the start.';
      $('tutorReview').hidden=true;
    };
  } else if (clue) {
    showClue();
  } else {
    const word=missed.find(w=>!session.extraFinds.some(found=>found.word===w));
    if (word) {
      const first=solutions.get(word)[0];
      paint([first]);
      $('lessonPrompt').textContent='Start on the marked '+board[first].toUpperCase()+' and try one more word.';
    }
  }
  setStatus('');
}
function showClue() {
  if (!clue || !extraActive) return;
  clearTimeout(replayTimer); clear(); clueLevel++;
  const base=clue.base.word.toUpperCase();
  if (clueLevel===1) {
    const messages={ending:'You found '+base+'. Can you extend that path?',route:'You found '+base+'. Try a different route to extend it.',branch:'You found '+base+'. Keep the first two tiles and change the ending.'};
    $('lessonPrompt').textContent=messages[clue.kind];
    paint(clue.base.path);
    replayTimer=setTimeout(()=>{if (!selection.length) paint(clue.cue);},650);
    $('hint').textContent='Show next tile';
  } else {
    paint(clue.path.slice(0,clue.cue.length+1)); $('hint').hidden=true;
  }
}
function submitExtra(word) {
  if (!word) return;
  const session=sessionRecord();
  if (round.found.has(word) || session.extraFinds.some(e=>e.word===word)) {
    clear();setStatus('Already found. Try another word.');return;
  }
  if (!solutions.has(word)) {clear();setStatus('Try another word using neighboring tiles.');return;}
  if (livePreview) {
    hideLesson();
    $('tutorReview').hidden=true;
    $('practice').onclick=()=>beginSecondLook();
  }
  const path=selection.length ? [...selection] : solutions.get(word);
  const example=round.submissions.filter(e=>e.input==='tiles').map(base=>({
    base,move:classifyMove(base,word,path,board,neighbors)
  })).find(({move})=>move && move.cue.every((tile,i)=>tile===path[i]));
  session.extraFinds.push({word,path,afterClue:clueLevel>0,clueLevel});
  if (example) (session.lessons ||= []).push({base:example.base.word,word,kind:example.move.kind,outcome:clueLevel?'hinted':'independent'});
  saveSecondLook();stopSecondLook();clear();
  for (const id of ['guess','submit','clear']) $(id).disabled=true;
  $('hint').hidden=true;$('practice').textContent='Try another';
  $('practice').hidden=session.extraFinds.length>=missed.length;
  const shown=word.toUpperCase();
  $('lessonPrompt').textContent=example ? example.base.word.toUpperCase()+' → '+shown+' · '+lessonNames[example.move.kind] : 'You found '+shown+'.';
  if (example) {paint(example.base.path);replayTimer=setTimeout(()=>paint(path),650);} else paint(path);
  const guided=session.extraFinds.filter(e=>e.afterClue).length;
  setStatus(round.found.size+' during the round · '+(session.extraFinds.length-guided)+' with extra time · '+guided+' after a clue');
}
$('practice').onclick=beginSecondLook;
$('hint').onclick=showClue;
$('nextRound').onclick=()=>start(false);
