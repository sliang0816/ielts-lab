'use strict';

const wordPageSize=20;
let wordPage=0;
function dueWords(){
 return Object.entries(state.words).filter(([,word])=>!word.due||Date.parse(word.due)<=Date.now());
}

function showWords(){
 const query=norm($('wordSearch').value),filter=$('wordFilter').value;
 const due=new Set(dueWords().map(([id])=>id));
 const weekAgo=Date.now()-7*86400000;
 const words=Object.entries(state.words)
  .filter(([id,w])=>(filter!=='due'||due.has(id))&&(filter!=='recent'||Date.parse(w.date)>=weekAgo))
  .filter(([,w])=>[w.word,w.meaning,...(w.observedForms||[])].some(value=>norm(value||'').includes(query)))
  .sort(([,a],[,b])=>(b.date||'').localeCompare(a.date||''));
 const pages=Math.max(1,Math.ceil(words.length/wordPageSize));
 wordPage=Math.min(wordPage,pages-1);
 const list=$('wordList'),start=wordPage*wordPageSize;
 list.replaceChildren();
 for(const [,word] of words.slice(start,start+wordPageSize)){
  const row=el('li',undefined,'wordEntry'),heading=el('div',undefined,'wordEntryHeading');
  if(word.source)row.dataset.passageId=word.source;
  heading.append(el('strong',syllableLabel(word)),renderPronunciations(word,true));
  row.append(heading);
  if(word.meaning)row.append(el('p',[word.pos,word.meaning].filter(Boolean).join(' '),'wordEntryMeaning'));
  const details=el('details');
  details.append(el('summary','Examples and context'));
  for(const value of [word.example,word.translation,word.collocation,word.synonym,word.context].filter(Boolean)){
   details.append(el('p',value));
  }
  if(word.source)details.append(el('p','Cambridge '+word.source,'muted'));
  if(details.children.length>1)row.append(details);
  list.append(row);
 }
 if(!words.length)list.append(el('li',query||filter!=='all'?'No matching words.':'Save a word from a passage to start your list.','muted'));
 $('wordPages').hidden=pages===1;
 $('wordPageStatus').textContent=(start+1)+'–'+Math.min(start+wordPageSize,words.length)+' of '+words.length;
 $('wordsPrevious').disabled=wordPage===0;
 $('wordsNext').disabled=wordPage===pages-1;
 $('reviewCount').textContent=due.size+' due';
 $('reviewStart').disabled=!Object.keys(state.words).length;
 $('reviewStart').textContent=due.size?'Start review':'Practice words';
}
$('wordSearch').oninput=$('wordFilter').onchange=()=>{wordPage=0;showWords()};
$('wordsPrevious').onclick=()=>{wordPage--;showWords()};
$('wordsNext').onclick=()=>{wordPage++;showWords()};

const reviewBatchSize=10;
let reviewRound=null,reviewId=null;
const reviewDelays=[0,1,3,7,14,30];

function maskReviewText(text,word){
 const forms=[word.word,...(word.observedForms||[])].sort((a,b)=>b.length-a.length);
 if(!text||!forms[0])return text||'';
 const pattern=forms.map(form=>form.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&').replace(/['’]/g,"['’]")).join('|');
 return text.replace(new RegExp('(?<![A-Za-z])(?:'+pattern+')(?![A-Za-z])','gi'),'____');
}
function spellingPrompt(word){
 const masked=maskReviewText(word.meaning,word).trim();
 const meaning=masked.replace(/____/g,'').trim()?masked:'';
 for(const value of [word.example,word.context]){
  const example=maskReviewText(value,word);
  if(example!==value&&example.includes('____'))return {meaning,example};
 }
 return {meaning,example:''};
}
function showReviewProgress(){
 $('reviewPosition').textContent=reviewRound.completed+' / '+reviewRound.total+' complete'+(reviewRound.retrying?' · Retry':'');
 $('reviewMeter').max=reviewRound.total;
 $('reviewMeter').value=reviewRound.completed;
}
function nextReview(){
 const turn=reviewRound.queue.shift();
 if(!turn){finishReview();return}
 reviewId=turn.id;reviewRound.retrying=turn.retrying;
 const word=state.words[reviewId];
 const {meaning,example}=spellingPrompt(word);
 const listen=pronunciationButton(word.word,'Listen');
 reviewRound.spelling=$('reviewMode').value==='spelling'&&!!(meaning||example||listen);
 const spelling=reviewRound.spelling;
 const card=$('reviewCard');
 card.replaceChildren(el('p',spelling?(meaning||example||'Listen and spell.'):syllableLabel(word),'reviewCue'));
 card.hidden=false;
 if(word.source)card.dataset.passageId=word.source;else delete card.dataset.passageId;
 if(spelling){
  if(listen)card.append(listen);
  if(meaning&&example){
   const hint=el('details',undefined,'reviewHint');
   hint.append(el('summary','Example hint'),el('p',example));card.append(hint);
  }
 }
 showReviewProgress();
 $('spellingForm').hidden=!spelling;
 $('spellingAnswer').value='';
 $('reveal').hidden=false;
 $('forgot').hidden=$('remember').hidden=$('reviewNext').hidden=true;
 (spelling?$('spellingAnswer'):$('reveal')).focus();
}
$('reviewStart').onclick=()=>{
 const due=dueWords();
 const pool=due.length?due:Object.entries(state.words).sort(([,a],[,b])=>(a.level||0)-(b.level||0)||(a.due||'').localeCompare(b.due||''));
 const queue=pool.slice(0,reviewBatchSize).map(([id])=>({id,retrying:false}));
 if(!queue.length)return;
 reviewRound={queue,total:queue.length,completed:0,firstTry:0,missed:new Set(),scheduled:!!due.length};
 $('reviewSetup').hidden=true;$('reviewProgress').hidden=false;
 nextReview();
};
$('reviewMode').onchange=()=>{
 $('reviewModeHelp').textContent=$('reviewMode').value==='spelling'?'Read the clue and type the English word.':'Recall the meaning before turning the card over.';
};
function finishReview(){
 const {completed,total,firstTry,missed}=reviewRound;
 const card=$('reviewCard');
 card.replaceChildren(el('h3',completed===total?'Round complete':'Round ended'),el('p',completed+' of '+total+' completed · '+firstTry+' right first time'));
 if(missed.size)card.append(el('p','Review again: '+[...missed].map(id=>state.words[id].word).join(', '),'reviewMisses'));
 delete card.dataset.passageId;
 reviewId=null;reviewRound=null;
 $('reviewProgress').hidden=$('spellingForm').hidden=true;
 $('reveal').hidden=$('forgot').hidden=$('remember').hidden=$('reviewNext').hidden=true;
 $('reviewSetup').hidden=false;
 $('reviewStart').focus();
}
$('reviewEnd').onclick=finishReview;
function showReviewAnswer(word){
 const card=$('reviewCard');
 if(reviewRound.spelling)card.append(el('strong',syllableLabel(word),'reviewHeadword'));
 card.append(renderPronunciations(word,true));
 for(const value of [reviewRound.spelling?'':word.meaning,word.example,word.translation].filter(Boolean))card.append(el('p',value));
}
$('reveal').onclick=()=>{
 const word=state.words[reviewId];
 if(!word||$('reveal').hidden)return;
 if(reviewRound.spelling){showSpellingResult(word,'');return}
 showReviewAnswer(word);
 $('forgot').hidden=$('remember').hidden=false;
 $('reveal').hidden=true;
 $('remember').focus();
};
function recordReview(correct){
 const {retrying,scheduled}=reviewRound;
 const word=state.words[reviewId];
 if(!retrying&&scheduled){
  word.level=correct?Math.min(5,(word.level||0)+1):0;
  const delay=correct?reviewDelays[word.level]*86400000:600000;
  word.due=new Date(Date.now()+delay).toISOString();
  word.updated=now();save();showWords();
 }
 if(correct&&!retrying)reviewRound.firstTry++;
 if(!correct)reviewRound.missed.add(reviewId);
 if(!correct&&!retrying)reviewRound.queue.push({id:reviewId,retrying:true});
 else reviewRound.completed++;
 showReviewProgress();
}
$('forgot').onclick=()=>{recordReview(false);nextReview()};
$('remember').onclick=()=>{recordReview(true);nextReview()};

function markSpelling(value,reference){
 const line=el('span'),a=norm(value),b=norm(reference);
 let start=0,end=0;
 while(start<Math.min(a.length,b.length)&&a[start]===b[start])start++;
 while(end<Math.min(a.length,b.length)-start&&a.at(-1-end)===b.at(-1-end))end++;
 line.append(a.slice(0,start),el('mark',a.slice(start,a.length-end)||'∅'),a.slice(a.length-end));
 return line;
}
function showSpellingResult(word,value){
 const correct=norm(value)===norm(word.word);
 recordReview(correct);
 const card=$('reviewCard'),feedback=el('div',undefined,correct?'reviewFeedback ok':'reviewFeedback bad');
 card.querySelectorAll(':scope > button, .reviewHint').forEach(node=>node.remove());
 feedback.append(el('strong',correct?'Correct':value?'Check the spelling':'Answer revealed'));
 if(value&&!correct){
  const typed=el('p','Your spelling: '),expected=el('p','Expected: ');
  typed.append(markSpelling(value,word.word));
  expected.append(markSpelling(word.word,value));
  feedback.append(typed,expected);
 }
 if(!correct)feedback.append(el('p',reviewRound.retrying?'Keep practising this word.':'You’ll see this word again this round.'));
 card.append(feedback);
 showReviewAnswer(word);
 $('spellingForm').hidden=$('reveal').hidden=true;
 $('reviewNext').hidden=false;$('reviewNext').focus();
}
$('spellingForm').onsubmit=event=>{
 event.preventDefault();
 const word=state.words[reviewId],value=$('spellingAnswer').value;
 if(word&&!$('spellingForm').hidden&&norm(value))showSpellingResult(word,value);
};
$('reviewNext').onclick=nextReview;
