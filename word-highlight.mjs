// Subtitle timestamps describe cue spans, not the exact acoustic timing of each
// word. This estimator preserves every character; it does not fabricate words.
export const WORD_TIMING_NOTICE='Tô sáng theo mốc từng từ nếu nguồn có; các phụ đề chỉ có mốc câu dùng ước lượng.';
const tokenCache=new Map();
function tokens(text,lang){
 text=String(text??'');let key=lang+'\0'+text;
 if(tokenCache.has(key))return tokenCache.get(key);
 let parts;
 try{parts=[...new Intl.Segmenter(lang||undefined,{granularity:'word'}).segment(text)].map(x=>({text:x.segment,word:!!x.isWordLike}));}
 catch{parts=(text.match(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*|[^\p{L}\p{M}\p{N}]+/gu)||[]).map(t=>({text:t,word:/[\p{L}\p{N}]/u.test(t)}));}
 if(tokenCache.size>=512)tokenCache.delete(tokenCache.keys().next().value);
 tokenCache.set(key,parts);return parts;
}
// Give short words a minimum share before distributing the rest by the
// square root of their character count. This avoids a one-character word
// disappearing between frames just because it is followed by a long word.
export const WORD_LEAD_SECONDS=.10;
const weight=part=>part.word?Math.sqrt(Math.min(12,Math.max(1,[...part.text].filter(x=>/\p{L}|\p{N}/u.test(x)).length))):0;
export function estimatedWordParts(text,lang,start,end,time,{outside='neutral',lead=0}={}){
 const parts=tokens(text,lang),weights=parts.map(weight),count=weights.filter(Boolean).length,total=weights.reduce((a,b)=>a+b,0);
 const span=end-start,valid=Number.isFinite(start)&&Number.isFinite(end)&&span>0&&Number.isFinite(time)&&total>0;
 const elapsed=time-start;
 // Gradually apply a tiny lead only within the actual cue. Never jump over
 // the beginning of a cue or bleed into the following cue during a gap.
 const position=valid&&elapsed>=0&&elapsed<span?Math.min(span-1e-7,elapsed+Math.min(Math.max(0,Number(lead)||0),elapsed*.28)):elapsed;
 const minimum=valid?Math.min(.105,span/count*.62):0,remainder=valid?Math.max(0,span-count*minimum):0;
 let offset=0;
 return parts.map((p,i)=>{
   let phase='neutral';const w=weights[i]?minimum+remainder*weights[i]/total:0;
   if(valid&&p.word){
    if(elapsed<0)phase=outside==='progress'?'future':'neutral';
    else if(elapsed>=span)phase=outside==='progress'?'spoken':'neutral';
    else phase=position>=offset+w-1e-7?'spoken':position>=offset?'active':'future';
   }
   offset+=w;return {...p,phase};
 });
}
// A source may supply complete single-word timings. Keep explicit pauses
// neutral and never apply the estimate lead to source-provided timings.
export function cueWordParts(cue,lang,time,{outside='neutral',lead=WORD_LEAD_SECONDS}={}){
 if(!cue)return[];
 const parts=tokens(cue.text,lang),wordParts=parts.filter(p=>p.word),times=cue.wordTimes;
 let previous=cue.start;
 const valid=Array.isArray(times)&&times.length===wordParts.length&&times.length>0&&Number.isFinite(cue.start)&&Number.isFinite(cue.end)&&cue.end>cue.start&&times.every((w,i)=>{
  if(!w||w.text!==wordParts[i].text||!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<previous||w.start<cue.start||w.end<=w.start||w.end>cue.end)return false;
  previous=w.end;return true;
 });
 if(!valid)return estimatedWordParts(cue.text,lang,cue.start,cue.end,time,{outside,lead});
 const inside=Number.isFinite(time)&&time>=cue.start&&time<cue.end;
 let i=0;
 return parts.map(p=>{
  let phase='neutral';
  if(p.word){
   const w=times[i++];
   if(inside||Number.isFinite(time)&&outside==='progress')phase=time>=w.end?'spoken':time>=w.start?'active':'future';
  }
  return {...p,phase};
 });
}
// A bilingual grouped caption may span multiple original source cues. Use
// each original cue's real boundaries instead of distributing across the
// whole translation group; only timing inside an individual cue is estimated.
export function sourceWordParts(source,rows,frame,time,lang,mode='both',lead=WORD_LEAD_SECONDS){
 const row=frame?.rowIndex>=0?rows[frame.rowIndex]:null,original=frame?.original||'';
 if(!original)return[];
 if(mode==='both'&&row&&row.groupIndex>=0&&row.text===original&&Number.isInteger(row.firstIndex)&&Number.isInteger(row.lastIndex)){
  const cues=source.slice(row.firstIndex,row.lastIndex+1);
  if(cues.map(c=>c.text).join(' ')===original){
   return cues.flatMap((cue,i)=>[...(i?[{text:' ',word:false,phase:'neutral'}]:[]),...cueWordParts(cue,lang,time,{outside:'progress',lead})]);
  }
 }
 let lo=0,hi=source.length-1,idx=-1;while(lo<=hi){const mid=(lo+hi)>>1;if(source[mid].start<=time){idx=mid;lo=mid+1}else hi=mid-1}
 const c=source[idx];const cue=c?.text===original&&time<=c.end+.15?c:null;
 return cue?cueWordParts(cue,lang,time,{lead}):tokens(original,lang).map(p=>({...p,phase:'neutral'}));
}
const painted=new WeakMap();
export function renderWordParts(node,parts){
 if(!node)return;
 const key=parts.map(p=>(p.word?'w:':'p:')+p.text).join('\0');let entry=painted.get(node);
 if(!entry||entry.key!==key){
  const doc=node.ownerDocument,frag=doc.createDocumentFragment(),nodes=[];
  for(const p of parts){const element=p.word?doc.createElement('span'):doc.createTextNode(p.text);if(p.word){element.textContent=p.text;element.className='vid-karaoke-word'}nodes.push(element);frag.append(element)}
  node.replaceChildren(frag);entry={key,nodes};painted.set(node,entry);
 }
 parts.forEach((p,i)=>{if(p.word&&entry.nodes[i].dataset.phase!==p.phase)entry.nodes[i].dataset.phase=p.phase});
}
// Already-rendered clickable word controls (e.g. the paste-link current cue).
export function markWordButtons(node,parts){
 if(!node)return;const wordParts=parts.filter(p=>p.word),buttons=Array.from(node.querySelectorAll('.word'));
 buttons.forEach((b,i)=>{if(!b.classList.contains('vid-karaoke-word'))b.classList.add('vid-karaoke-word');const phase=wordParts[i]?.text===b.textContent?wordParts[i].phase:'neutral';if(b.dataset.phase!==phase)b.dataset.phase=phase});
}


// Visual updates run independently of transcript rendering or statistics.
// Read the media clock directly whenever it changes, not an assumed timer.
export function startWordPulse(read,paint,{interval=16}={}){
 let raf=0,at=-Infinity,last=NaN,closed=false;
 const tick=now=>{if(closed)return;raf=requestAnimationFrame(tick);if(document.hidden||now-at<interval)return;at=now;
  let time;try{time=read()}catch{return}if(!Number.isFinite(time)||Math.abs(time-last)<.003)return;
  last=time;paint(time);
 };
 raf=requestAnimationFrame(tick);return()=>{closed=true;cancelAnimationFrame(raf)};
}
// The PeerTube iframe has its own clock. Predict only a short distance after
// a confirmed advancing sample and stop immediately on pause/seek/buffering.
export function createBoundedPlaybackClock({now=()=>performance.now(),maxAhead=.24}={}){
 let value=0,stamp=now(),playing=false,advancing=false,rate=1,known=false,display=0;
 function observe(position,state,playRate=1){
  if(!Number.isFinite(position))return;
  const current=now(),delta=position-value;
  const continuous=known&&delta>=-.12&&delta<Math.max(1.0,(current-stamp)/1000*4+.3);
  const forward=continuous&&delta>.008;
  value=Math.max(0,position);stamp=current;known=true;playing=state==='playing';advancing=playing&&forward;if(!playing||!continuous)display=value;
  rate=Number.isFinite(playRate)&&playRate>0?Math.min(4,playRate):1;
 }
 function stop(position=value){value=Math.max(0,Number(position)||0);stamp=now();playing=false;advancing=false;known=true;display=value}
 function read(){if(!playing)return value;const predicted=value+(advancing?Math.min(maxAhead,Math.max(0,(now()-stamp)/1000))*rate:0);display=Math.min(value+maxAhead*rate,Math.max(display,predicted));return display}
 return{observe,stop,read};
}

// For iframe players whose currentTime reports arrive in coarse steps, read
// the official playback state and correct frequently. Never keep advancing
// during a pause, buffering state, hidden tab or missing player.
export function createInterpolatedReader(readTime,readPlaying,readRate=()=>1,{now=()=>performance.now(),maxAhead=.24}={}){
 const clock=createBoundedPlaybackClock({now,maxAhead});let previous=NaN,wasPlaying=false;
 return()=>{
  let actual,playing,rate;try{actual=readTime();playing=readPlaying()===true;rate=readRate()}catch{return NaN}
  if(!Number.isFinite(actual))return NaN;
  if(!playing){clock.stop(actual);previous=actual;wasPlaying=false;return actual}
  if(!wasPlaying||!Number.isFinite(previous)||Math.abs(actual-previous)>.003){
   clock.observe(actual,'playing',rate);previous=actual;
  }
  wasPlaying=true;return clock.read();
 };
}
