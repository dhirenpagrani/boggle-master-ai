'use strict';

// A route can contain several playable prefixes. Submit each prefix separately.
function rankRoutes(letters, allWords, size) {
  const bundles = [...allWords.values()].map(path => {
    const words = [];
    for (let length = 1; length <= path.length; length++) {
      // Use the letters on the actual path, including Qu tiles.
      const spelled = path.slice(0, length).map(tile => letters[tile]).join('');
      if (allWords.has(spelled)) words.push({word:spelled,path:path.slice(0,length)});
    }
    return {path,words};
  });
  const scheduled = new Set(), result = [];
  let previous;
  while (result.length < allWords.size) {
    let best, bestScore = -Infinity;
    for (const bundle of bundles) {
      const fresh = bundle.words.filter(entry => !scheduled.has(entry.word));
      if (!fresh.length) continue;
      const first = bundle.path[0];
      const distance = previous === undefined ? 0 :
        Math.max(Math.abs(first % size - previous % size),
          Math.abs(Math.floor(first / size) - Math.floor(previous / size)));
      const travel = fresh.reduce((total, entry) => total + entry.path.length,0);
      const value = fresh.reduce((total, entry) => total + (familiarity(entry.word) ? 1 : .45),0);
      const score = (value + .25 * (fresh.length - 1)) / (travel + .65 * distance + 1);
      if (score > bestScore) {bestScore=score;best=fresh;}
    }
    if (!best) break;
    for (const entry of best) {
      scheduled.add(entry.word);
      result.push({...entry,group:best.map(item=>item.word)});
    }
    previous=best.at(-1).path.at(-1);
  }
  return result;
}

let planEntries=[], planSession, planIndex=0;
function drawReviewPath(path=[], wrong, suggested) {
  $('planBoard').style.setProperty('--size',planSession.size);
  $('planBoard').replaceChildren(...planSession.board.map((letter,index)=>{
    const tile=document.createElement('span');
    tile.className='tile plan-tile';
    tile.textContent=letter==='qu'?'Qu':letter.toUpperCase();
    const step=path.indexOf(index);
    if (step>=0) {
      tile.classList.add('active');
      const number=document.createElement('small');
      number.textContent=step+1;
      tile.append(number);
    }
    if(index===wrong)tile.classList.add('dead-end');
    if(index===suggested)tile.classList.add('suggested');
    return tile;
  }));
}
function showPlanWord(index) {
  planIndex=index;
  const entry=planEntries[index];
  if (!entry) return;
  drawReviewPath(entry.path);
  const family=entry.group.length>1 ? ' Path group: '+entry.group.map(word=>word.toUpperCase()).join(' → ')+'.' : '';
  $('planPath').textContent=(index+1)+'. '+entry.word.toUpperCase()+' · '+entry.path.map(i=>planSession.board[i].toUpperCase()).join(' → ')+'.'+family;
  $('planNext').disabled=index>=planEntries.length-1;
}
function showPlanList() {
  const filter=$('planFilter').value.trim().toLowerCase();
  $('planWords').replaceChildren(...planEntries.flatMap((entry,i)=>{
    if (!entry.word.includes(filter)) return [];
    const button=document.createElement('button');
    button.textContent=(i+1)+'. '+entry.word.toUpperCase();
    if (planSession.submissions.some(found=>found.word===entry.word)) {
      button.classList.add('plan-found');
      button.setAttribute('aria-label',button.textContent+' · Found');
    }
    button.onclick=()=>showPlanWord(i);
    return [button];
  }));
}
function openRoundPlan(){
  const session=(history.sessions || []).at(-1);
  if (!session || !trie) return;
  const allWords=solve(session.board,trie,neighborMap(session.size));
  planSession=session;
  planEntries=rankRoutes(session.board,allWords,session.size);
  const previous=(history.sessions || []).filter(entry=>entry.timed && !entry.drill &&
    entry.size===session.size && entry.duration===session.duration && Boolean(entry.guided)===Boolean(session.guided)).slice(-5);
  const estimate=previous.length
    ? Math.round(previous.reduce((sum,entry)=>sum+entry.submissions.length,0)/previous.length)
    : Math.max(session.submissions.length,Math.floor(session.duration/4));
  $('planSummary').textContent=session.size+' × '+session.size+' · '+session.duration+' seconds · '+session.submissions.length+' found / '+allWords.size+' playable.'
    +(session.demoWord && allWords.has(session.demoWord) ? ' One practice word was shown before the timer.' : '');
  const target=Math.min(allWords.size,Math.max(1,estimate));
  $('planAdvice').textContent='In '+session.duration+' seconds, aim for the first '+target+
    ' words as a practice target. '+(previous.length ? 'Based on your recent pace. ' : 'Initial estimate at four seconds per word. ')+
    'Submit familiar words first, reuse the route for extensions, then move to a nearby start.';
  $('planFilter').value='';
  $('planNext').disabled=!planEntries.length;
  $('planPauses').replaceChildren(...(session.pauses || []).map((pause,i)=>{
    const button=document.createElement('button');
    button.textContent='Pause '+(i+1)+' · '+formatTime(Math.floor(pause.elapsedMs/1000));
    button.onclick=()=>{
      drawReviewPath(pause.attempt,pause.attempt.at(-1),pause.next);
      $('planPath').textContent=pause.message;
    };
    return button;
  }));
  $('planPauseNote').textContent=(session.pauses || []).length
    ? 'Select a pause to see your attempted path and the suggested tile.'
    : 'This round has no recorded coaching pauses.';
  drawReviewPath();
  $('planPath').textContent='';
  if (planEntries.length) showPlanWord(0);
  showPlanList();
  if (livePreview) setupTimeline(session);
  $('planDialog').showModal();
}
$('lastRound').onclick=openRoundPlan;
$('planClose').onclick=()=>$('planDialog').close();
$('planNext').onclick=()=>showPlanWord(planIndex+1);
$('planFilter').addEventListener('input',showPlanList);
