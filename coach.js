'use strict';
const $ = id => document.getElementById(id);
const alphabet = 'aaaaaaaaabbccddddeeeeeeeeeeeeeffggghhhiiiiiiiiijklllllmmnnnnnnooooooooppqrrrrrrssssssttttttuuuuvvwwxyyz';
const common = new Set(('able about ace acid act add age ago aid aim air ale all and ant any ape apt arc are arm art ash ask ate awe bad bag ban bar bat bay bed bee beg bet bid big bit bow box boy bud bug bun bus but buy cab cad can cap car cat cob cod cog cop cot cow coy cry cub cup cut dab dad dam day den dew did die dig dim dip dog dot dry dub due dug dye ear eat ebb eel egg ego elf elk elm end era err eve eye fan far fat fed fee fen few fib fig fin fir fit fix flu fly foe fog for fox fro fry fun fur gag gap gas gel gem get gig gin god goo got gum gun gut guy had ham has hat hay hem hen her hey hid him hip his hit hob hog hop hot how hub hue hug hum hut ice icy ill imp ink inn ion ire irk jam jar jaw jay jet jig job jog jot joy jug jut keg ken key kid kin kit lab lad lag lap law lax lay lea led lee leg let lid lie lit lob log loo lop lot low lug mad man map mar mat maw may men met mew mid mix mob mod mom moo mop mow mud mug nab nag nap nay net new nib nil nip nit nix nob nod nor not now nub nun nut oak oar oat odd ode off oil old one orb ore our out owe owl own pad pal pan pap par pat paw pay pea peg pen pep per pet pew pie pig pin pip pit ply pod pop pot pow pox pro pry pub pug pun pup pus put rag ram ran rap rat raw ray red ref rep rib rid rig rim rip rob rod roe rot row rub rue rug rum run rut sad sag sap sat saw say sea see set sew she shy sic sin sip sir sis sit six ski sky sly sob sod son sop sow soy spa spy sty sub sue sum sun sup tab tad tag tan tap tar tat tax tea tee ten the thy tic tie tin tip toe ton too top tor tot tow toy try tub tug tun two urn use van vat vet vex via vie vim vow wad wag wan war was wax way web wed wee wet who why wig win wit woe wok won woo wow wry yak yam yap yaw yea yen yes yet yew yin you zap zip zoo').split(' '));
const patterns = [['Suffixes', /(?:ing|ed|er|s)$/], ['Common beginnings', /^(?:re|un|st|tr|ch|sh|th|qu)/], ['Long words', /^.{5,}$/]];
function neighborMap(size) {
  const count = size * size;
  return Array.from({length:count}, (_, i) => Array.from({length:count}, (_, j) => j)
    .filter(j => j !== i && Math.abs(Math.floor(i / size) - Math.floor(j / size)) <= 1
      && Math.abs(i % size - j % size) <= 1));
}
const pick = array => array[Math.floor(Math.random() * array.length)];
function makeBoard(word = '', size = 4, neighbors = neighborMap(size)) {
  const board = Array.from({length:size * size}, () => pick(alphabet));
  const letters = word.match(/qu|[a-z]/g) || [];
  const path = [];
  function place() {
    if (path.length === letters.length) return true;
    const next = (path.length ? neighbors[path.at(-1)] : board.map((_, i) => i))
      .filter(i => !path.includes(i));
    while (next.length) {
      path.push(next.splice(Math.floor(Math.random() * next.length), 1)[0]);
      if (place()) return true;
      path.pop();
    }
    return false;
  }
  place();
  path.forEach((tile, i) => { board[tile] = letters[i]; });
  return board.map(letter => letter === 'q' ? 'qu' : letter);
}
function makeTrie(words) {
  const root = {};
  for (const word of words) {
    let node = root;
    for (const letter of word) node = node[letter] ??= {};
    node.word = word;
  }
  return root;
}
function solve(board, trie, neighbors = neighborMap(Math.sqrt(board.length))) {
  const result = new Map();
  function visit(i, node, used, path) {
    if (used & (1 << i)) return;
    for (const letter of board[i]) {
      node = node[letter];
      if (!node) return;
    }
    const route = [...path, i];
    if (node.word && !result.has(node.word)) result.set(node.word, route);
    for (const next of neighbors[i]) visit(next, node, used | (1 << i), route);
  }
  board.forEach((_, i) => visit(i, trie, 0, []));
  return result;
}
const livePreview=typeof LIVE_COACH_PREVIEW !== 'undefined' && LIVE_COACH_PREVIEW;
const storageKey = livePreview ? 'boggle-live-playtest-v1' : 'boggle-master-coach-v1';
let history = {rounds:[], words:{}};
let storageAvailable = true;
try {
  const saved = localStorage.getItem(storageKey);
  if (saved) history = JSON.parse(saved);
} catch { storageAvailable = false; }
const extensionFamilies = [
  ['bake','bakes','baked','baker'], ['play','plays','played','player'],
  ['read','reads','reader'], ['paint','paints','painted','painter'],
  ['train','trains','trained','trainer'], ['clean','cleans','cleaned','cleaner'],
  ['walk','walks','walked','walker'], ['cook','cooks','cooked','cooker'],
  ['work','works','worked','worker'], ['help','helps','helped','helper'],
  ['wash','washes','washed','washer'], ['jump','jumps','jumped','jumper'],
  ['sail','sails','sailed','sailor'], ['print','prints','printed','printer']
];
let familiar = new Set();
let trie, board, solutions, round, neighbors, selection = [], missed = [], visible = 0, replay = '';
const interval = setInterval(tick, 250);
function settings() {
  return {size:Number($('size').value),duration:Number($('duration').value)};
}
function formatTime(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
function sameFormat(round, {size,duration}) {
  return (round.size ?? 4) === size && (round.duration ?? 180) === duration;
}
function tick() {
  if (!round || round.finished || round.opening || pausedMove || round.tutor?.pauseAt!=null) return;
  const remaining = Math.max(0, Math.ceil((round.ends - Date.now()) / 1000));
  $('clock').textContent = formatTime(remaining);
  if (!remaining) finish(true);
  else if (livePreview) tutorTick();
}
function setStatus(text) { $('status').textContent = text; }
function extensionStats(solution, found) {
  const opportunities = extensionFamilies.flatMap(([base,...extensions]) =>
    found.has(base) ? extensions.filter(word => solution.has(word)) : []);
  return {available:opportunities.length, found:opportunities.filter(word => found.has(word)).length,
    missed:opportunities.filter(word => !found.has(word))};
}
function extensionEvidence() {
  const recent = history.rounds.filter(r => r.timed && r.extensions?.available).slice(-5);
  return {rounds:recent.length, missed:recent.reduce((sum,r) =>
    sum + r.extensions.available - r.extensions.found,0)};
}
function extensionReady() {
  const evidence = extensionEvidence();
  return evidence.rounds >= 3 && evidence.missed >= 3;
}
function dueWords() {
  return Object.keys(history.words).filter(w => history.words[w].hits < 2)
    .sort((a,b) => familiarity(b) - familiarity(a) || history.words[a].last - history.words[b].last);
}
function refreshProgress() {
  const rounds = history.rounds;
  const complete = rounds.filter(r => r.timed && Boolean(r.guided) === $('guided').checked && sameFormat(r,settings()));
  const best = Math.max(0, ...complete.map(r => r.count));
  const last = complete.slice(-3);
  const average = last.length ? (last.reduce((sum,r) => sum+r.count,0)/last.length).toFixed(1) : '—';
  $('progress').textContent = complete.length ? `Best full round: ${best} words. Recent average: ${average} across ${last.length} full rounds.` : 'Finish a full round with these settings to set your baseline.';
  if (livePreview) {
    const profile=recentSkills();
    const recentSessions=(history.sessions || []).filter(s=>s.timed && s.skills && !s.drill && sameFormat(s,settings()) && s.guided===$('guided').checked).slice(-5);
    const independent=recentSessions.reduce((sum,s)=>sum+s.submissions.filter(e=>!e.assisted).length,0);
    const seconds=recentSessions.reduce((sum,s)=>sum+s.duration,0);
    const total=recentSessions.reduce((sum,s)=>sum+s.playable,0);
    const pace=seconds ? (independent*60/seconds).toFixed(1)+' unassisted words/min · '+Math.round(100*independent/total)+'% of playable words across the last '+recentSessions.length+' full rounds.' : 'Finish a round to see your unassisted pace.';
    $('progress').textContent=pace;
    const stats=Object.entries(profile).filter(([,v])=>v.chances).map(([key,v])=>skillLabels[key]+' '+v.hits+'/'+v.chances);
    stats.push(storageAvailable ? 'Saved on this browser' : 'Session only');
    $('queue').textContent=stats.join(' · ');
    return;
  }
  const recent = complete.filter(r => r.extensions?.available).slice(-5);
  if (recent.length) {
    const found = recent.reduce((sum,r) => sum + r.extensions.found,0);
    const total = recent.reduce((sum,r) => sum + r.extensions.available,0);
    $('progress').textContent += ` Extensions found: ${found}/${total} across ${recent.length} eligible rounds.`;
  }
  const due = dueWords().length;
  const mastered = Object.values(history.words).filter(w => w.hits >= 2).length;
  $('queue').textContent = `${due} words to revisit · ${mastered} relearned` + (storageAvailable ? ' · Saved on this browser' : ' · Progress available for this session');
}
function animateFeedback(element, frames, duration, delay = 0) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (typeof globalThis.Motion?.animate === 'function') {
    globalThis.Motion.animate(element, frames, {duration:duration / 1000, delay:delay / 1000});
    return;
  }
  element.animate?.(frames,{duration,delay,easing:'ease-out'});
}
function paint(path = []) {
  updateUndo();
  [...$('grid').children].forEach((tile,i) => {
    const position = path.indexOf(i);
    tile.classList.toggle('active', position >= 0);
    tile.querySelector('small').textContent = position >= 0 ? position + 1 : '';
  });
  const tiles = $('grid').children;
  $('trace').querySelector('polyline').setAttribute('points',path.map(i => {
    const tile = tiles[i];
    return [tile.offsetLeft + tile.offsetWidth / 2,tile.offsetTop + tile.offsetHeight / 2].join(',');
  }).join(' '));
}
function drawBoard() {
  const size = Math.sqrt(board.length);
  $('grid').style.setProperty('--size',size);
  $('grid').replaceChildren(...board.map((letter,i) => {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'tile';
    tile.dataset.index = i;
    tile.textContent = letter === 'qu' ? 'Qu' : letter.toUpperCase();
    tile.append(document.createElement('small'));
    tile.setAttribute('aria-label', `${letter}, row ${1 + Math.floor(i / size)}, column ${1 + i % size}`);
    tile.addEventListener('click', event => {
      if (event.pointerType === 'touch' || event.pointerType === 'pen') return;
      if (livePreview) resumeTutor();
      const wasPaused=Boolean(pausedMove);
      if (!takeRecoveryTile(i) || (wasPaused && i===selection.at(-1))) return;
      if (!round || (round.finished && !extraActive)) return;
      if (i === recoveryTile) clearRecoveryCue();
      clearStrategyCue();
      if (selection.at(-1) === i) selection.pop();
      else if (!selection.includes(i) && (!selection.length || neighbors[selection.at(-1)].includes(i))) selection.push(i);
      else return;
      $('guess').value = selection.map(n => board[n]).join('');
      paint(selection);
      checkDirection();
    });
    return tile;
  }));
}
function selectTile(i) {
  if (pausedMove) return;
  if (i === recoveryTile) clearRecoveryCue();
  const previous = selection.at(-1);
  if (i === previous) return;
  if (!round || (round.finished && !extraActive)) return;
  if (selection.length > 1 && selection.at(-2) === i) selection.pop();
  else if (!selection.includes(i) && (previous === undefined || neighbors[previous].includes(i))) selection.push(i);
  else return;
  $('guess').value = selection.map(n => board[n]).join('');
  paint(selection);
  checkDirection();
}
let swipePointer = null;
const grid = $('grid');
let fingerPoint, centers;
function swipeTile(event) {
  if (activeTrace) tracePoint(event);
  if (pausedMove && !livePreview) return;
  const to={x:event.clientX,y:event.clientY};
  const crossings=crossedCenters(fingerPoint,to,centers);
  fingerPoint=to;
  for (const i of crossings) {
    if (pausedMove && i!==pausedMove.next) continue;
    if (!takeRecoveryTile(i)) continue;
    resumePath=[];
    selectTile(i);
    if (pausedMove) break;
  }
}
grid.addEventListener('pointerdown', event => {
  if (event.pointerType === 'mouse' || swipePointer !== null || !round || (round.finished && !extraActive)) return;
  const first = event.target.closest('.tile');
  if (!first) return;
  if (livePreview && extraActive) hideLesson();
  if (livePreview) resumeTutor();
  const index=Number(first.dataset.index);
  if (!takeRecoveryTile(index)) return;
  fingerPoint={x:event.clientX,y:event.clientY};
  centers=Array.from(grid.children,(tile,i)=>{
    const rect=tile.getBoundingClientRect();
    return {i,x:rect.left+rect.width/2,y:rect.top+rect.height/2,r:Math.min(rect.width,rect.height)*0.37};
  });
  event.preventDefault();
  swipePointer = event.pointerId;
  if (round.traces && !round.finished) beginTrace(event);
  clearTimeout(replayTimer);
  clear();
  if (extraActive && clue && clueLevel && Number(event.target.closest('.tile').dataset.index) === clue.cue.at(-1)) {
    selection = [...clue.cue];
    $('guess').value = selection.map(i => board[i]).join('');
    paint(selection);
  }
  if (resumePath.length && (index===resumePath.at(-1) || index===recoveryTile)) {
    selection=[...resumePath]; $('guess').value=selection.map(i=>board[i]).join(''); paint(selection);
  }
  resumePath=[];
  grid.setPointerCapture(event.pointerId);
  selectTile(index);
});
grid.addEventListener('pointermove', event => {
  if (event.pointerId !== swipePointer) return;
  for (const point of (event.getCoalescedEvents?.() || []).concat(event)) swipeTile(point);
});
grid.addEventListener('pointerup', event => {
  if (event.pointerId !== swipePointer) return;
  swipeTile(event);
  endTrace(event.type);
  swipePointer = null;
  if (pausedMove) return;
  const practicing = extraActive;
  submit(event);
  if (!practicing && selection.length) clear();
});
function cancelSwipe(event) {
  if (event.pointerId !== swipePointer) return;
  endTrace(event.type);
  swipePointer = null;
  if (!pausedMove) clear();
}
grid.addEventListener('pointercancel',cancelSwipe);
grid.addEventListener('lostpointercapture',cancelSwipe);
function controls(active) {
  document.body.classList.toggle('playing',active);
  for (const id of ['finish','guess','submit','clear']) $(id).disabled = !active;
  for (const id of ['size','duration','guided','openingDemo']) $(id).disabled = active;
  for (const button of document.querySelectorAll('.duration-options button')) button.disabled = active;
  $('start').disabled = active;
  $('start').hidden = active;
  $('finish').hidden = !active;
  $('drill').disabled = active || (!dueWords().length && !extensionReady());
}
function start(drill) {
  if (round?.opening && !drill) return beginTimer();
  resetGuide(); stopSecondLook(); $('lessonBox').hidden=true; $('start').hidden=false;
  const {size,duration} = settings();
  const recentMisses = new Set(history.rounds.filter(r => r.timed).slice(-5).flatMap(r => r.extensions?.missed || []));
  const skillDrill = drill && extensionReady();
  const freshExtensions = extensionFamilies.flatMap(([, ...words]) => words).filter(word => !recentMisses.has(word));
  const target = drill ? (skillDrill && freshExtensions.length ? pick(freshExtensions) : dueWords()[0]) : '';
  if (drill && !target) return;
  const recentFamilies = new Set((history.sessions || []).filter(session => !session.drill)
    .slice(-3).map(session => session.family));
  const availableFamilies = extensionFamilies.filter(([base]) => !recentFamilies.has(base));
  const [family,...familyExtensions] = drill ? [] : pick(availableFamilies.length ? availableFamilies : extensionFamilies);
  const boardWord = target || pick(familyExtensions);
  neighbors = neighborMap(size);
  const focus=livePreview && !drill && $('guided').checked ? trainingFocus() : undefined;
  const minimumWords = {3:12,4:32,5:50}[size];
  for (let i = 0; i < 30; i++) {
    board = makeBoard(boardWord,size,neighbors);
    solutions = solve(board,trie,neighbors);
    if (solutions.size >= minimumWords && (!focus || hasPracticePair(focus))) break;
  }
  const strategyCheck = !drill && !$('guided').checked;
  round = {strategyCheck, guided:$('guided').checked, pausedMs:0, target, family, skillDrill, size, duration, startedAt:Date.now(), submissions:[], ends:Date.now() + duration * 1000, found:new Set(), pauses:[], finished:false};
  if (livePreview) { beginTutor(focus); startInsights(); }
  selection = []; missed = []; visible = 0; replay = '';
  $('trace').querySelector('polyline').removeAttribute('points');
  $('score').textContent='0';
  $('found').replaceChildren(); $('misses').replaceChildren(); $('more').hidden = true;
  $('mode').textContent = drill ? 'Targeted drill' : 'Timed round';
  $('reviewTitle').textContent = drill ? 'Your drill' : 'Round in progress';
  $('review').textContent = skillDrill ? 'Try extending a word you already found. Keep your eyes on the tiles next to its last letter.' : drill ? `Find as many words as you can. A ${target.length}-letter word from your review queue is on this board.` : 'Find words of three or more letters. Connect neighboring tiles diagonally or straight, using each tile once per word.';
  drawBoard(); controls(true);
  updateUndo();
  if ($('openingDemo').checked && round.guided && !drill && !strategyCheck && solutions.has(boardWord)) {
    const starter = rankRoutes(board,solutions,size).find(entry =>
      entry.group.length > 1 && familiarity(entry.word));
    const word = starter?.word || family;
    const path = starter?.path || solutions.get(boardWord).slice(0,family.length);
    round.opening = {path,word,steps:1};
    $('openingControls').hidden=false;
    $('openingNext').hidden=false;
    $('openingReveal').hidden=false;
    $('start').disabled=false;
    $('start').hidden=false;
    $('finish').hidden=true;
    $('drill').disabled=true;
    $('finish').disabled=true;
    $('mode').textContent='Opening example';
    $('clock').textContent=formatTime(round.duration);
    updateStartLabel();
    showOpeningStep();
    return;
  }
  beginTimer();
}
function showOpeningStep() {
  const example=round.opening;
  const shown=example.path.slice(0,example.steps);
  paint(shown);
  const full=shown.length===example.path.length;
  $('openingNext').hidden=full;
  $('openingReveal').hidden=full;
  if (full) round.demoWord=example.word;
  setStatus(full ? 'Trace '+example.word.toUpperCase()+' once, then start the timer.' :
    'Start at the numbered '+board[shown[0]].toUpperCase()+'. Try a short word or reveal the next tile.');
}
function beginTimer() {
  round.opening=null;
  $('openingControls').hidden=true;
  $('strategyNext').hidden=true;
  clear();
  round.startedAt=Date.now();
  round.ends=round.startedAt+round.duration*1000;
  $('mode').textContent=round.target ? 'Practice' : round.guided ? 'Coaching on' : 'Playing';
  updateStartLabel(); controls(true); tick();
  if (livePreview) {
    round.tutor.nextCue=round.startedAt+6500;
    showTutorMove();
  }
  else setStatus('Ready. Swipe across tiles and lift to submit, or type a word.');
  if (matchMedia('(pointer:fine)').matches) $('guess').focus();
}
function clear() { clearStrategyCue(); selection = []; $('guess').value = ''; paint(); }
function submit(event) {
  event.preventDefault();
  if (pausedMove) return;
  tick();
  if (round?.finished && extraActive) return submitExtra($('guess').value.trim().toLowerCase());
  if (!round || round.finished) return;
  const word = $('guess').value.trim().toLowerCase();
  if (!word) return;
  if (round.opening) {
    if (word === round.opening.word) {
      round.opening.steps=round.opening.path.length;
      clear(); showOpeningStep();
      setStatus('You found '+word.toUpperCase()+'. Start the timer when ready.');
    } else {
      clear(); showOpeningStep();
      setStatus('Try the opening path, reveal the next tile, or start the timer.');
    }
    return;
  }
  if (word === round.demoWord) {clear();setStatus('Opening example already practiced. Try another word.');return;}
  if (round.found.has(word)) {
    if (livePreview) recordAttempt(word,'repeat');
    clear();
    if (livePreview) showTutorMove(round.submissions.find(entry=>entry.word===word), 'Already found '+word.toUpperCase()+'. ');
    else setStatus(`Already found ${word.toUpperCase()}.`);
    return;
  }
  if (!solutions.has(word)) {
    if (livePreview) {
      recordAttempt(word,'invalid');
      clear();
      showTutorMove(undefined,word.length < 3 ? 'Use at least three letters. ' : word.toUpperCase()+' isn’t playable here. ');
      return;
    }
    if (word.length < 3) setStatus('Word too short. Use at least three letters.');
    else if (selection.length) setStatus('Word unavailable. Try a different ending.');
    else setStatus('Word unavailable on this board. Check the spelling and tile path.');
    return;
  }
  if (livePreview) recordAttempt(word,'found');
  round.found.add(word);
  $('score').textContent=String(round.found.size);
  animateFeedback($('score'),{opacity:[.55,1]},160);
  round.submissions.push({word, elapsedMs:Date.now()-round.startedAt-round.pausedMs,
    path:selection.length && selection.map(i => board[i]).join('') === word ? [...selection] : solutions.get(word),
    input:selection.length ? 'tiles' : 'typed'});
  const tag = document.createElement('span');
  tag.className = 'tag'; tag.textContent = word;
  $('found').prepend(tag);
  animateFeedback(tag,{opacity:[.45,1],transform:['translateY(5px)','translateY(0)']},190);
  clear();
  if (livePreview) {
    showTutorMove(round.submissions.at(-1));
    return;
  }
  setStatus(`${round.found.size} found${word === round.target ? ' · Review word found!' : ''}`);
  offerExtensionNudge(round.submissions.at(-1));
}
function familiarity(word) {
  if (common.has(word) || (word.endsWith('s') && common.has(word.slice(0,-1)))) return 2;
  return familiar.has(word) ? 1 : 0;
}
function priority(word) {
  return familiarity(word) * 15 + (patterns.some(([,pattern]) => pattern.test(word)) ? 3 : 0) - Math.abs(word.length - 4);
}
function renderMisses() {
  $('misses').replaceChildren(...missed.slice(0,visible).map(word => {
    const button = document.createElement('button'); button.textContent = word;
    button.setAttribute('aria-pressed', String(word === replay));
    if (!familiarity(word)) button.title = 'Extended dictionary';
    button.addEventListener('click', () => {
      replay = word;
      const path = solutions.get(word);
      paint(path);
      path.forEach((i, step) => animateFeedback($('grid').children[i],
        {transform:['scale(1)','scale(1.08)','scale(1)']},230,step * 70));
      for (const item of $('misses').children) item.setAttribute('aria-pressed', String(item === button));
      setStatus(`Replay: ${word.toUpperCase()}. Follow the numbered tiles.`);
    });
    return button;
  }));
  $('more').hidden = missed.length <= visible;
}
function showTutorReview() {
  const independent=round.submissions.filter(e=>!e.assisted).length;
  const move=nextLesson();
  const last=round.submissions.at(-1)?.elapsedMs || 0;
  const finishTime=round.duration*1000-Math.max(0,round.ends-Date.now());
  const gap=Math.floor((finishTime-last)/1000);
  const summary=independent+' unassisted · '+(round.found.size-independent)+' helped';
  $('lessonPrompt').textContent=summary+(gap>=6 ? ' · '+gap+'s without a new word at the end.' : '.');
  $('tutorReview').hidden=!move;
  $('practice').hidden=!move;
  $('practice').textContent='Try it now';
  if (!move) return;
  $('lessonPrompt').textContent+=' '+lessonText(move);
  markLesson(move);
  $('tutorReview').onclick=()=>{
    hideLesson();
    paint(move.path);
    $('lessonPrompt').textContent=summary+'. '+(move.base ? move.base.toUpperCase()+' → ' : '')+move.word.toUpperCase()+'. '+({
      extend:'Check the last tile for another ending before moving on.',
      reverse:'Check both directions on a short path.',
      branch:'Keep the first two tiles and try a different ending.',
      start:'Scan the neighbors of the first tile.'
    })[move.kind];
    $('tutorReview').hidden=true;
  };
  $('practice').onclick=()=>{
    hideLesson();
    $('tutorReview').hidden=true;
    beginSecondLook(move);
  };
}
function finish(timed) {
  if (!round || round.finished) return;
  if (livePreview) { endTrace("end"); resumeTutor("end"); }
  resetGuide();
  round.finished = true;
  const now = Date.now();
  const extensions = extensionStats(solutions,round.found);
  const strategySuccess = Boolean(round.strategyCheck && !round.hadPause && foundExtensionUnaided(round.submissions));
  const practiced = new Set((history.sessions || []).flatMap(s => (s.lessons || []).map(l => l.kind)));
  const transferred = new Set();
  if (!round.target && !round.strategyNudge && !round.hadPause && practiced.size) {
    round.submissions.forEach((entry,i) => {
      for (const base of round.submissions.slice(0,i)) {
        if (base.input !== 'tiles' || entry.input !== 'tiles') continue;
        const move = classifyMove(base,entry.word,entry.path,board,neighbors);
        if (move && practiced.has(move.kind) && move.cue.every((tile,j)=>entry.path[j]===tile)) transferred.add(move.kind);
      }
    });
  }
  history.sessions = [...(history.sessions || []), {board:[...board], startedAt:round.startedAt,
    endedAt:now, traces:round.traces, waitTest:round.waitTest, build:livePreview?"insights-1":undefined, activeMs:now-round.startedAt-round.pausedMs, skills:round.tutor?.skills, attempts:round.tutor?.attempts, playable:solutions.size, focus:round.tutor?.focus, guided:round.guided, family:round.family, size:round.size, duration:round.duration, timed, drill:Boolean(round.target), submissions:round.submissions, demoWord:round.demoWord, pauses:round.pauses, extensions, strategyNudge:round.strategyNudge, strategyCheck:round.strategyCheck, strategySuccess, transferred:[...transferred]}].slice(-100);
  missed = [...solutions.keys()].filter(word => word !== round.demoWord && !round.found.has(word)).sort((a,b) => priority(b)-priority(a) || a.localeCompare(b));
  for (const word of round.found) {
    if (history.words[word]) {
      history.words[word].hits += 1;
      history.words[word].last = now;
    }
  }
  if (round.target) {
    if (!round.found.has(round.target) && history.words[round.target]) history.words[round.target].last = now;
  } else {
    history.rounds.push({count:round.found.size,timed,extensions,guided:round.guided,size:round.size,duration:round.duration});
    history.rounds = history.rounds.slice(-100);
    if (timed || round.found.size > 0) {
      const candidates = missed.filter(word => familiarity(word) && (history.words[word]?.hits ?? 0) < 2);
      const slots = Math.max(0, Math.min(5, 30 - dueWords().length));
      for (const word of candidates.filter(word => !history.words[word]).slice(0,slots)) {
        history.words[word] = {hits:0,misses:1,last:now};
      }
    }
  }
  for (const old of history.sessions.slice(0,-10)) delete old.traces;
  try { localStorage.setItem(storageKey,JSON.stringify(history)); } catch { storageAvailable = false; }
  if (livePreview) refreshInsights();
  refreshProgress(); controls(false); clear();
  $('reviewTitle').textContent = `${round.found.size} found · ${missed.length} missed`;
  $('review').textContent = strategySuccess
    ? 'You extended a word on your own on this fresh board.' : '';
  if (transferred.size) $('review').textContent += ' Moves used unaided on this board: '+[...transferred].map(k=>lessonNames[k]).join(', ')+'.';
  prepareSecondLook();
  if (livePreview) {
    $('practice').hidden=true;
    showTutorReview();
  }
  $('lastRound').hidden=false;
  updateUndo();
  setStatus(strategySuccess ? 'You spotted an extension on your own.' :
    timed ? 'Time’s up. Review the board.' : 'Round finished. Review the board.');
}
$('start').onclick = () => start(false);
$('drill').onclick = () => start(true);
$('finish').onclick = () => { tick(); finish(false); };
$('more').onclick = () => { visible += 24; renderMisses(); };
$('clear').onclick = () => {resumePath=[];clearRecoveryCue();clear();};
$('guess').addEventListener('input', () => { if (livePreview) resumeTutor(); selection = []; paint(); });
$('form').addEventListener('submit', submit);
function updateStartLabel() {
  const {duration} = settings();
  $('startText').textContent=(round?.opening ? 'Start timer · ' : 'Play · ')+duration/60+' min';
}
document.querySelectorAll('.duration-options button').forEach(button => {
  button.onclick=()=> {
    $('duration').value=button.dataset.seconds;
    applySettings();
  };
});
$('openingNext').onclick=()=>{round.opening.steps++;showOpeningStep();};
$('openingReveal').onclick=()=>{round.opening.steps=round.opening.path.length;showOpeningStep();};
function updateUndo() {
  $('undoTile').hidden=selection.length < 2 || Boolean(round?.finished && !extraActive);
}
$('undoTile').onclick=()=>{
  if (pausedMove || selection.length < 2) return;
  selection.pop();
  $('guess').value=selection.map(i=>board[i]).join('');
  replay='';
  paint(selection);
};
$('settingsJump').onclick=()=>{
  const settingsPanel=$('playSettings');
  settingsPanel.open=!settingsPanel.open;
  if (settingsPanel.open) settingsPanel.scrollIntoView({block:'nearest'});
};
function applySettings() {
  const {size,duration} = settings();
  try { localStorage.setItem(storageKey + '-settings',JSON.stringify({size,duration,guided:$('guided').checked,openingDemo:$('openingDemo').checked})); } catch {}
  refreshProgress();
  updateStartLabel();
  for (const button of document.querySelectorAll('.duration-options button')) {
    button.setAttribute('aria-pressed',String(Number(button.dataset.seconds)===duration));
  }
  if (round && !round.finished) return;
  if (livePreview && !round) setStatus($('guided').checked ? 'Swipe freely. If you get stuck, the clock pauses for a clue.' : 'Play without hints. Review one move after the round.');
  $('clock').textContent=formatTime(duration);
  if (round) return;
  board = makeBoard('',size);
  $('clock').textContent = formatTime(duration);
  drawBoard();
}
for (const id of ['size','duration','guided','openingDemo']) $(id).addEventListener('change',applySettings);
async function unpack(data) {
  const bytes = Uint8Array.from(atob(data), char => char.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return (await new Response(stream).text()).split(' ');
}
async function init() {
  const [words, familiarWords] = await Promise.all([
    unpack(WORD_DATA),
    typeof FAMILIAR_DATA === 'undefined' ? [] : unpack(FAMILIAR_DATA).catch(() => [])
  ]);
  familiar = new Set(familiarWords);
  trie = makeTrie(new Set([...words,...familiarWords,...common,...extensionFamilies.flat()]));
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey + '-settings'));
    if (typeof saved?.openingDemo === 'boolean') $('openingDemo').checked=saved.openingDemo;
    if (typeof saved?.guided === 'boolean') $('guided').checked=saved.guided;
    if ([3,4,5].includes(saved?.size)) $('size').value = saved.size;
    if ([60,120,180].includes(saved?.duration)) $('duration').value = saved.duration;
  } catch {}
  if (livePreview) { $('openingDemo').checked=false; $('resumeTutor').onclick=resumeTutor; }
  applySettings(); controls(false);
  $('lastRound').hidden=!(history.sessions || []).length;
  if (!livePreview) setStatus('Swipe across neighboring letters, then lift to submit.');
}
window.addEventListener('resize',() => paint(replay ? solutions.get(replay) : selection));
