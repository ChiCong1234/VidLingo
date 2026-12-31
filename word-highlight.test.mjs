import test from 'node:test';
import assert from 'node:assert/strict';
import {estimatedWordParts,sourceWordParts,createBoundedPlaybackClock,createInterpolatedReader,WORD_LEAD_SECONDS} from './word-highlight.mjs';
test('weighted estimates progress through unchanged source words and clear outside cue',()=>{
 const t='I want to go.',word=(time)=>estimatedWordParts(t,'en',10,14,time).find(x=>x.phase==='active')?.text;
 assert.equal(word(10),'I');assert.equal(word(11),'want');assert.equal(word(13.5),'go');
 assert.equal(word(14),undefined);
 assert.equal(estimatedWordParts(t,'en',10,14,11).map(x=>x.text).join(''),t);
});
test('native Chinese and Japanese segmentation preserves punctuation and speech without spaces',()=>{
 for(const [text,lang] of [['你好，今天学习中文。','zh'],['こんにちは、日本語を勉強します。','ja'],['Guten Tag, wie geht’s?','de']]){
  const p=estimatedWordParts(text,lang,0,4,2);assert.equal(p.map(x=>x.text).join(''),text);
  assert.equal(p.filter(x=>x.phase==='active').length,1);
 }
});
test('grouped source follows true cue boundaries before estimating individual words',()=>{
 const source=[{start:0,end:1,text:'Hallo'},{start:1.5,end:4,text:'und guten Tag'}];
 const row={groupIndex:0,firstIndex:0,lastIndex:1,text:'Hallo und guten Tag'};
 const frame={rowIndex:0,original:row.text};
 assert.equal(sourceWordParts(source,[row],frame,.5,'de').find(p=>p.phase==='active').text,'Hallo');
 assert.equal(sourceWordParts(source,[row],frame,1.2,'de').filter(p=>p.phase==='active').length,0);
 assert.equal(sourceWordParts(source,[row],frame,1.6,'de').find(p=>p.phase==='active').text,'und');
 assert.equal(sourceWordParts(source,[row],frame,2,'de').map(p=>p.text).join(''),frame.original);
});

test('short everyday words survive 30 Hz sampling across a cue with the early correction',()=>{
 const text='I want to go and see if it is OK.',expected=['I','want','to','go','and','see','if','it','is','OK'];
 const seen=[];for(let t=0;t<1.8;t+=.032){const active=estimatedWordParts(text,'en',0,1.8,t,{lead:WORD_LEAD_SECONDS}).find(p=>p.phase==='active')?.text;if(active&&seen.at(-1)!==active)seen.push(active)}
 assert.deepEqual(seen,expected);
 assert.equal(estimatedWordParts(text,'en',0,1.8,-.01,{lead:WORD_LEAD_SECONDS}).some(p=>p.phase==='active'),false);
 assert.equal(estimatedWordParts(text,'en',0,1.8,1.8,{lead:WORD_LEAD_SECONDS}).some(p=>p.phase==='active'),false);
});
test('peer clock interpolates only when advancing, tolerates small correction and resets on seek/pause',()=>{
 let now=0;const clock=createBoundedPlaybackClock({now:()=>now,maxAhead:.24});
 clock.observe(10,'playing');now=100;assert.equal(clock.read(),10);
 clock.observe(10.1,'playing');now=210;const prior=clock.read();assert(prior>10.1&&prior<10.24);
 clock.observe(10.18,'playing');assert(clock.read()>=prior);
 now=1000;assert(clock.read()<=10.42+1e-8);
 clock.observe(10.4,'paused');now=2000;assert.equal(clock.read(),10.4);
 clock.stop(4);assert.equal(clock.read(),4);
 clock.observe(35,'playing');assert.equal(clock.read(),35);
});

test('iframe clock reader smooths coarse time reports and stops on buffering',()=>{
 let now=0,actual=5,playing=true;const read=createInterpolatedReader(()=>actual,()=>playing,()=>1,{now:()=>now});
 assert.equal(read(),5);now=100;assert.equal(read(),5);actual=5.1;assert.equal(read(),5.1);
 now=180;assert(read()>5.1);now=225;assert(read()>5.2);playing=false;assert.equal(read(),5.1);
 now=999;assert.equal(read(),5.1);actual=10;playing=true;assert.equal(read(),10);
});

import {cueWordParts} from './word-highlight.mjs';
import {parseTranscript,normalizeCues} from './core.mjs';
const exactFixture='WEBVTT\n\n00:00:00.200 --> 00:00:02.515\nI<00:00:00.592> <00:00:00.632>really<00:00:01.071> <00:00:01.451>want<00:00:01.919> <00:00:01.934>to<00:00:02.163> <00:00:02.183>go\n';
const active=p=>p.find(x=>x.phase==='active')?.text;
test('WebVTT exact single-word timeline retains deliberate pauses and bypasses estimate lead',()=>{
 const cue=parseTranscript(exactFixture,'en')[0];
 assert.equal(cue.text,'I really want to go');
 assert.deepEqual(cue.wordTimes,[{text:'I',start:.2,end:.592},{text:'really',start:.632,end:1.071},{text:'want',start:1.451,end:1.919},{text:'to',start:1.934,end:2.163},{text:'go',start:2.183,end:2.515}]);
 assert.equal(active(cueWordParts(cue,'en',.25)),'I');
 assert.equal(active(cueWordParts(cue,'en',1.2)),undefined);
 assert.equal(active(cueWordParts(cue,'en',1.449)),undefined);
 assert.equal(active(cueWordParts(cue,'en',1.452)),'want');
 assert.equal(active(cueWordParts(cue,'en',2.515)),undefined);
 assert.equal(cueWordParts(cue,'en',1.2).map(x=>x.text).join(''),cue.text);
});
test('non-monotone, out-of-range and multiword timestamp chunks fall back, never invent words',()=>{
 for(const payload of ['I<00:00:00.900> want<00:00:00.700> to go','I want<00:00:00.800> to go','I<00:00:03.200> want to go','I<00:00:00.200> want to go']){
  const cue=parseTranscript('WEBVTT\n\n00:00:00.200 --> 00:00:02.515\n'+payload,'en')[0];
  assert.equal(cue.text,'I want to go');assert.equal(cue.wordTimes,undefined);
  assert.equal(active(cueWordParts(cue,'en',.3)),active(estimatedWordParts(cue.text,'en',cue.start,cue.end,.3,{lead:WORD_LEAD_SECONDS})));
 }
});
test('persisted timing is preserved only when token identities and non-overlapping times match',()=>{
 const cue=parseTranscript(exactFixture,'en')[0];
 assert.deepEqual(normalizeCues([cue],'en')[0].wordTimes,cue.wordTimes);
 const broken={...cue,wordTimes:cue.wordTimes.map(x=>({...x}))};broken.wordTimes[2].start=.9;
 assert.equal(normalizeCues([broken],'en')[0].wordTimes,undefined);
 broken.wordTimes[2].start=1.451;broken.wordTimes[2].text='invented';
 assert.equal(normalizeCues([broken],'en')[0].wordTimes,undefined);
});
test('multilingual exact word timings can follow source segmentation; grouped cues keep gaps',()=>{
 const cue=parseTranscript('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n你好<00:00:01.700> <00:00:02.000>世界\n','zh')[0];
 assert.deepEqual(cue.wordTimes,[{text:'你好',start:1,end:1.7},{text:'世界',start:2,end:3}]);
 const other={start:4,end:5,text:'学习'};
 const row={groupIndex:0,firstIndex:0,lastIndex:1,text:'你好 世界 学习'},frame={rowIndex:0,original:row.text};
 assert.equal(active(sourceWordParts([cue,other],[row],frame,1.8,'zh')),undefined);
 assert.equal(active(sourceWordParts([cue,other],[row],frame,2.2,'zh')),'世界');
 assert.equal(active(sourceWordParts([cue,other],[row],frame,4.3,'zh')),'学习');
});
test('five-word PCM timing fixture stays within one render sample at 1× and 2×, zero skipped',()=>{
 const cue=parseTranscript(exactFixture,'en')[0];
 for(const rate of [1,2]){
  const seen=new Map();
  for(let t=0;t<2.766;t+=rate/60){let w=active(cueWordParts(cue,'en',t));if(w&&!seen.has(w))seen.set(w,t)}
  for(const w of cue.wordTimes){assert(seen.has(w.text));assert(seen.get(w.text)>=w.start-1e-9);assert(seen.get(w.text)-w.start<=rate/60+1e-9)}
 }
 // Seeking backwards and resuming a paused time cannot retain an old phase.
 assert.equal(active(cueWordParts(cue,'en',2.3)),'go');
 assert.equal(active(cueWordParts(cue,'en',.25)),'I');
 assert.deepEqual(cueWordParts(cue,'en',.25),cueWordParts(cue,'en',.25));
});
