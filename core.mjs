export const VIDEO_ID=/^[A-Za-z0-9_-]{11}$/;
export const PLAYLIST_ID=/^[A-Za-z0-9_-]{10,128}$/;
export function youtubeInput(input) {
  const raw=String(input??'').trim();
  if(VIDEO_ID.test(raw))return {videoId:raw,playlistId:null};
  let u;try{u=new URL(raw.includes('://')?raw:'https://'+raw)}catch{throw Error('Đường dẫn YouTube không hợp lệ.')}
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port)throw Error('Chỉ nhận đường dẫn YouTube chính thức.');
  const h=u.hostname.toLowerCase();
  if(!['youtube.com','www.youtube.com','m.youtube.com','youtu.be','www.youtube-nocookie.com','youtube-nocookie.com'].includes(h))throw Error('Chỉ nhận đường dẫn YouTube chính thức.');
  const p=u.pathname.split('/').filter(Boolean);
  let v=h==='youtu.be'?p[0]:u.searchParams.get('v')||(['embed','live','shorts'].includes(p[0])?p[1]:null);
  let l=u.searchParams.get('list');
  v=VIDEO_ID.test(v||'')?v:null;l=PLAYLIST_ID.test(l||'')?l:null;
  if(!v&&!l)throw Error('Không tìm thấy mã video hoặc danh sách phát.');
  return {videoId:v,playlistId:l};
}
export const STAMP='(?:\\d{1,3}:)?\\d{1,2}:\\d{2}(?:[.,]\\d{1,3})?';
export function seconds(input){const p=String(input).replace(',','.').split(':').map(Number);if(p.length<2||p.length>3||p.some(x=>!Number.isFinite(x)||x<0)||p.at(-1)>=60||p.length===3&&p[1]>=60)return NaN;return p.reduce((s,x)=>s*60+x,0)}
export function clock(t){t=Math.floor(Math.max(0,Number(t)||0));let h=Math.floor(t/3600),m=Math.floor(t/60)%60,s=t%60;return (h?h+':'+String(m).padStart(2,'0'):String(m))+':'+String(s).padStart(2,'0')}
export function stripMarkup(s){return String(s??'').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim()}
// Internal WebVTT timestamps are authored display boundaries. Keep them only
// when their chunks match exactly one source word each. Empty chunks can mark
// an actual pause; do not manufacture a word boundary from a multiword chunk.
export function validateWordTimes(times,text,lang,start,end){
 if(!Array.isArray(times)||!times.length||times.length>1000)return null;
 const expected=words(text,lang).filter(p=>p.word).map(p=>p.text);
 if(expected.length!==times.length)return null;
 let previous=start;
 const result=[];
 for(let i=0;i<times.length;i++){
  const w=times[i];
  if(!w||w.text!==expected[i]||!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<previous||w.start<start||w.end<=w.start||w.end>end)return null;
  result.push({text:w.text,start:w.start,end:w.end});previous=w.end;
 }
 return result;
}
export function inlineWordTimes(raw,text,lang,start,end){
 const tag=/<((?:\d{2,3}:)?\d{2}:\d{2}\.\d{3})>/g, chunks=[];
 let at=0,previous=start,seen=false;
 for(const match of String(raw??'').matchAll(tag)){
  const next=seconds(match[1]);
  // WebVTT cue-internal timestamps must strictly increase inside the cue.
  if(!Number.isFinite(next)||next<=previous||next>=end||chunks.length>=1000)return null;
  chunks.push({text:stripMarkup(raw.slice(at,match.index)),start:previous,end:next});
  previous=next;at=match.index+match[0].length;seen=true;
 }
 if(!seen)return null;
 chunks.push({text:stripMarkup(raw.slice(at)),start:previous,end});
 const times=[];
 for(const chunk of chunks){
  const ws=words(chunk.text,lang).filter(p=>p.word);
  if(ws.length>1)return null;
  if(ws.length===1)times.push({text:ws[0].text,start:chunk.start,end:chunk.end});
 }
 return validateWordTimes(times,text,lang,start,end);
}
export function normalizeCues(cues,lang){
 const good=cues.map(x=>{
  const c={start:+x.start,end:+x.end,text:stripMarkup(x.text),translations:{...(x.translations||{})},source:lang};
  const timed=validateWordTimes(x.wordTimes,c.text,lang,c.start,c.end)||inlineWordTimes(String(x.text??''),c.text,lang,c.start,c.end);
  if(timed)c.wordTimes=timed;
  return c;
 }).filter(x=>Number.isFinite(x.start)&&Number.isFinite(x.end)&&x.start>=0&&x.end>x.start&&x.text).sort((a,b)=>a.start-b.start||a.end-b.end);
 return good.slice(0,12000);
}
export function parseTranscript(raw,lang='en'){const s=String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');if(s.length>2_500_000)throw Error('Phụ đề quá lớn.');let out=[];let lines=s.split('\n');const timing=new RegExp('^\\s*('+STAMP+')\\s*-->\\s*('+STAMP+')');for(let i=0;i<lines.length;i++){let m=lines[i].match(timing);if(!m)continue;let text=[];while(i+1<lines.length&&lines[i+1].trim()&&!timing.test(lines[i+1]))text.push(lines[++i]);out.push({start:seconds(m[1]),end:seconds(m[2]),text:text.join(' ')})}
 if(!out.length){let pending=null;const re=new RegExp('^\\s*\\[?('+STAMP+')\\]?\\s*(.*)$');for(let line of lines){let m=line.match(re);if(m){if(pending)out.push(pending);pending={start:seconds(m[1]),text:m[2]||''}}else if(pending&&line.trim())pending.text+=' '+line.trim()}if(pending)out.push(pending);out=out.map((c,i)=>({...c,end:out[i+1]?.start??c.start+4}))}
 const result=normalizeCues(out,lang);if(!result.length)throw Error('Không tìm thấy câu có mốc thời gian. Hãy dùng SRT, VTT hoặc bản chép lời kèm thời gian.');return result;
}
export function fromLibrary(rows){return normalizeCues(rows.map(r=>({start:r[0],end:r[0]+r[1],text:r[2],translations:r[3]?{vi:r[3]}:{}})),'en')}
export function cueIndex(cues,time){let lo=0,hi=cues.length-1,hit=-1;while(lo<=hi){const m=(lo+hi)>>1;if(cues[m].start<=time){hit=m;lo=m+1}else hi=m-1}if(hit>=0&&time<=cues[hit].end+.15)return hit;return -1}
export function alignTranslation(base,translated,target){let count=0;let j=0;for(const c of base){while(j+1<translated.length&&translated[j].end<=c.start)j++;let best=null,score=0;for(let k=j;k<translated.length&&translated[k].start<c.end+.35;k++){const r=translated[k];let overlap=Math.max(0,Math.min(c.end,r.end)-Math.max(c.start,r.start));let q=overlap/Math.max(c.end-c.start,r.end-r.start);if(q>score){best=r;score=q}}if(best&&score>=.55){c.translations[target]=best.text;count++}}return count}
export function words(text,lang){try{return [...new Intl.Segmenter(lang,{granularity:'word'}).segment(text)].map(x=>({text:x.segment,word:x.isWordLike}))}catch{return String(text).split(/(\s+)/).map(x=>({text:x,word:/\p{L}|\p{N}/u.test(x)}))}}
export function accuracy(expected,observed,lang){const w=s=>words(String(s).normalize('NFKC').toLocaleLowerCase(),lang).filter(x=>x.word).map(x=>x.text);const a=w(expected),b=w(observed);let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let row=[i];for(let j=1;j<=b.length;j++)row[j]=Math.min(prev[j]+1,row[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=row}return a.length?Math.max(0,Math.round(100*(1-prev[b.length]/a.length))):0}
export function distinctLanguages(source,t1,t2){return [...new Set([source,t1,t2].filter(x=>x&&x!=='none'))].slice(0,3)}
export const LANGS=('aa ab ae af ak am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh-Hans zh-Hant zu').split(' ');
const LANGUAGE_NAMES={"aa":"Tiếng Afar","ab":"Tiếng Abkhazia","ae":"Tiếng Avestan","af":"Tiếng Hà Lan (Nam Phi)","ak":"Tiếng Akan","am":"Tiếng Amharic","an":"Tiếng Aragon","ar":"Tiếng Ả Rập","as":"Tiếng Assam","av":"Tiếng Avaric","ay":"Tiếng Aymara","az":"Tiếng Azerbaijan","ba":"Tiếng Bashkir","be":"Tiếng Belarus","bg":"Tiếng Bulgaria","bh":"Tiếng Bhojpuri","bi":"Tiếng Bislama","bm":"Tiếng Bambara","bn":"Tiếng Bangla","bo":"Tiếng Tây Tạng","br":"Tiếng Breton","bs":"Tiếng Bosnia","ca":"Tiếng Catalan","ce":"Tiếng Chechen","ch":"Tiếng Chamorro","co":"Tiếng Corsica","cr":"Tiếng Cree","cs":"Tiếng Séc","cu":"Tiếng Slavơ Nhà thờ","cv":"Tiếng Chuvash","cy":"Tiếng Wales","da":"Tiếng Đan Mạch","de":"Tiếng Đức","dv":"Tiếng Divehi","dz":"Tiếng Dzongkha","ee":"Tiếng Ewe","el":"Tiếng Hy Lạp","en":"Tiếng Anh","eo":"Tiếng Quốc Tế Ngữ","es":"Tiếng Tây Ban Nha","et":"Tiếng Estonia","eu":"Tiếng Basque","fa":"Tiếng Ba Tư","ff":"Tiếng Fulah","fi":"Tiếng Phần Lan","fj":"Tiếng Fiji","fo":"Tiếng Faroe","fr":"Tiếng Pháp","fy":"Tiếng Frisia","ga":"Tiếng Ireland","gd":"Tiếng Gael Scotland","gl":"Tiếng Galician","gn":"Tiếng Guarani","gu":"Tiếng Gujarati","gv":"Tiếng Manx","ha":"Tiếng Hausa","he":"Tiếng Do Thái","hi":"Tiếng Hindi","ho":"Tiếng Hiri Motu","hr":"Tiếng Croatia","ht":"Tiếng Haiti","hu":"Tiếng Hungary","hy":"Tiếng Armenia","hz":"Tiếng Herero","ia":"Tiếng Khoa Học Quốc Tế","id":"Tiếng Indonesia","ie":"Tiếng Interlingue","ig":"Tiếng Igbo","ii":"Tiếng Di Tứ Xuyên","ik":"Tiếng Inupiaq","io":"Tiếng Ido","is":"Tiếng Iceland","it":"Tiếng Italy","iu":"Tiếng Inuktitut","ja":"Tiếng Nhật","jv":"Tiếng Java","ka":"Tiếng Georgia","kg":"Tiếng Kongo","ki":"Tiếng Kikuyu","kj":"Tiếng Kuanyama","kk":"Tiếng Kazakh","kl":"Tiếng Kalaallisut","km":"Tiếng Khmer","kn":"Tiếng Kannada","ko":"Tiếng Hàn","kr":"Tiếng Kanuri","ks":"Tiếng Kashmir","ku":"Tiếng Kurd","kv":"Tiếng Komi","kw":"Tiếng Cornwall","ky":"Tiếng Kyrgyz","la":"Tiếng La-tinh","lb":"Tiếng Luxembourg","lg":"Tiếng Ganda","li":"Tiếng Limburg","ln":"Tiếng Lingala","lo":"Tiếng Lào","lt":"Tiếng Litva","lu":"Tiếng Luba-Katanga","lv":"Tiếng Latvia","mg":"Tiếng Malagasy","mh":"Tiếng Marshall","mi":"Tiếng Māori","mk":"Tiếng Macedonia","ml":"Tiếng Malayalam","mn":"Tiếng Mông Cổ","mr":"Tiếng Marathi","ms":"Tiếng Mã Lai","mt":"Tiếng Malta","my":"Tiếng Miến Điện","na":"Tiếng Nauru","nb":"Tiếng Na Uy (Bokmål)","nd":"Tiếng Ndebele Miền Bắc","ne":"Tiếng Nepal","ng":"Tiếng Ndonga","nl":"Tiếng Hà Lan","nn":"Tiếng Na Uy (Nynorsk)","no":"Tiếng Na Uy","nr":"Tiếng Ndebele Miền Nam","nv":"Tiếng Navajo","ny":"Tiếng Nyanja","oc":"Tiếng Occitan","oj":"Tiếng Ojibwa","om":"Tiếng Oromo","or":"Tiếng Odia","os":"Tiếng Ossetic","pa":"Tiếng Punjab","pi":"Tiếng Pali","pl":"Tiếng Ba Lan","ps":"Tiếng Pashto","pt":"Tiếng Bồ Đào Nha","qu":"Tiếng Quechua","rm":"Tiếng Romansh","rn":"Tiếng Rundi","ro":"Tiếng Romania","ru":"Tiếng Nga","rw":"Tiếng Kinyarwanda","sa":"Tiếng Phạn","sc":"Tiếng Sardinia","sd":"Tiếng Sindhi","se":"Tiếng Sami Miền Bắc","sg":"Tiếng Sango","si":"Tiếng Sinhala","sk":"Tiếng Slovak","sl":"Tiếng Slovenia","sm":"Tiếng Samoa","sn":"Tiếng Shona","so":"Tiếng Somali","sq":"Tiếng Albania","sr":"Tiếng Serbia","ss":"Tiếng Swati","st":"Tiếng Nam Sotho","su":"Tiếng Sunda","sv":"Tiếng Thụy Điển","sw":"Tiếng Swahili","ta":"Tiếng Tamil","te":"Tiếng Telugu","tg":"Tiếng Tajik","th":"Tiếng Thái","ti":"Tiếng Tigrinya","tk":"Tiếng Turkmen","tl":"Tiếng Philippines","tn":"Tiếng Tswana","to":"Tiếng Tonga","tr":"Tiếng Thổ Nhĩ Kỳ","ts":"Tiếng Tsonga","tt":"Tiếng Tatar","tw":"Tiếng Akan","ty":"Tiếng Tahiti","ug":"Tiếng Uyghur","uk":"Tiếng Ukraina","ur":"Tiếng Urdu","uz":"Tiếng Uzbek","ve":"Tiếng Venda","vi":"Tiếng Việt","vo":"Tiếng Volapük","wa":"Tiếng Walloon","wo":"Tiếng Wolof","xh":"Tiếng Xhosa","yi":"Tiếng Yiddish","yo":"Tiếng Yoruba","za":"Tiếng Choang","zh":"Tiếng Trung","zh-Hans":"Tiếng Trung giản thể (中文简体)","zh-Hant":"Tiếng Trung phồn thể (中文繁體)","zu":"Tiếng Zulu","fil":"Tiếng Philippines"};
export function languageLabel(code){if(LANGUAGE_NAMES[code])return LANGUAGE_NAMES[code];if(/^zh(?:-|$)/i.test(String(code))){if(/(?:^|-)hans(?:-|$)/i.test(code))return LANGUAGE_NAMES["zh-Hans"];if(/(?:^|-)hant(?:-|$)/i.test(code))return LANGUAGE_NAMES["zh-Hant"];return "Tiếng Trung"}try{for(const locale of ['vi','en']){const name=new Intl.DisplayNames([locale],{type:'language',fallback:'none'}).of(code);if(name&&name!==code)return name}}catch{}return 'Ngôn ngữ '+code}
