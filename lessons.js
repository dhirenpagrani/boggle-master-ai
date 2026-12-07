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
let lessons = [], lessonIndex = -1, lessonHints = 0, repeatWord = false;
function currentLesson() { return lessons[lessonIndex]; }
function prepareLessons() {
  const seenKinds = new Set(), seenWords = new Set();
  const options = [];
  for (const word of missed.filter(w => familiarity(w))) {
    for (const base of round.submissions) {
      const move = classifyMove(base,word,solutions.get(word),board,neighbors);
      if (move) options.push({...move,word,base:base.word});
    }
  }
  const practiceCounts = {};
  for (const session of history.sessions || []) {
    for (const entry of session.lessons || []) {
      if (entry.outcome !== 'independent') practiceCounts[entry.kind] = (practiceCounts[entry.kind] || 0) + 1;
    }
  }
  const quality = m => priority(m.word) - (m.path.length-m.cue.length);
  options.sort((a,b) => quality(b)-quality(a));
  lessons = [];
  while (lessons.length < 3) {
    const candidates = options.filter(m => !seenWords.has(m.word) && !seenKinds.has(m.kind));
    if (lessons.length) candidates.sort((a,b) => (practiceCounts[b.kind] || 0)-(practiceCounts[a.kind] || 0));
    const next = candidates.find(m => lessons.length === 0 && m.kind === 'ending') || candidates[0];
    if (!next) break;
    lessons.push(next); seenWords.add(next.word); seenKinds.add(next.kind);
  }
  lessonIndex = -1;
  $('lessonBox').hidden = !lessons.length;
  $('practice').hidden = false;
  $('practice').textContent = 'Practice '+lessons.length+' '+(lessons.length===1?'miss':'misses');
  $('lessonPrompt').textContent = '';
  $('hint').hidden = true;
}
function showLesson() {
  clear(); replay = '';
  lessonIndex++;
  lessonHints = 0; repeatWord = false;
  const m = currentLesson();
  $('practice').hidden = true;
  $('hint').hidden = !m;
  $('submit').disabled = !m;
  $('clear').disabled = !m;
  if (!m) {
    $('lessonPrompt').textContent = 'Review complete. Start a fresh round to try these moves again.';
    return;
  }
  const directions = {
    ending:'Follow the highlighted path and extend '+m.base.toUpperCase()+'.',
    route:'Extend '+m.base.toUpperCase()+' using a different route from the marked tile.',
    branch:'Follow the two marked tiles from '+m.base.toUpperCase()+' and branch into another word.'
  };
  $('lessonPrompt').textContent = (lessonIndex+1)+'/'+lessons.length+' · '+lessonNames[m.kind]+'. '+directions[m.kind]+' Trace the full '+m.word.length+'-letter word.';
  $('hint').textContent='Hint'; paint(m.cue);
}
function hintLesson() {
  const m = currentLesson(); if (!m) return;
  clear(); lessonHints++;
  if (lessonHints === 1) {
    paint(m.path.slice(0,m.cue.length+1));
    $('hint').textContent='Show path';
  } else {
    paint(m.path); $('hint').hidden=true;
    $('lessonPrompt').textContent='Follow the numbered tiles for '+m.word.toUpperCase()+', then try it from memory.';
  }
}
function tryLesson(word) {
  const m=currentLesson();
  const fits = word === m.word && (repeatWord || m.cue.every((v,i)=>selection[i]===v));
  if (!fits) {setStatus('Try another path. Use Hint for the next tile.');clear();return;}
  clear();
  if (!repeatWord) {
    repeatWord=true; $('hint').hidden=true;
    $('lessonPrompt').textContent='Now trace '+word.toUpperCase()+' again from memory.';
    setStatus('Correct. The highlighted path is cleared.');return;
  }
  const session=history.sessions.at(-1);
  (session.lessons ||= []).push({kind:m.kind,word,base:m.base,outcome:['independent','hinted','replayed'][Math.min(2,lessonHints)]});
  try {localStorage.setItem(storageKey,JSON.stringify(history));} catch {storageAvailable=false;}
  setStatus('Completed '+word.toUpperCase()+'.');showLesson();
}
$('practice').onclick=showLesson;
$('hint').onclick=hintLesson;
