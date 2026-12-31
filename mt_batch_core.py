"""Batched, source-aligned subtitle translation helpers.

Inference is supplied by the caller, allowing offline validation without model download.
No catalog writes or network access. Each result remains tied to its original video.
"""
import html,re
from mt_quality import decoding_issue
TIMING=re.compile(r'^\s*(\d{1,2}:)?\d{2}:\d{2}[.,]\d{3}\s+-->\s+(\d{1,2}:)?\d{2}:\d{2}[.,]\d{3}.*$')
def seconds(s):
    return sum(float(x)*60**i for i,x in enumerate(reversed(s.split()[0].replace(',','.').split(':'))))
def timed(stamp):
    left,right=stamp.split('-->',1);return left.strip(),right.strip().split()[0]
def group_cues(cues):
    groups=[];pending=[]
    for stamp,txt in cues:
        start,end=timed(stamp)
        if pending:
            first=timed(pending[0][0])[0];prev_end=timed(pending[-1][0])[1]
            if seconds(start)-seconds(prev_end)>.8 or seconds(end)-seconds(first)>12 or len(pending)>=4 or sum(len(t) for _,t in pending)+len(txt)>300:
                groups.append(pending);pending=[]
        pending.append((stamp,txt))
        if re.search(r'[.!?。！？][”’\"\)]?$',txt):groups.append(pending);pending=[]
    if pending:groups.append(pending)
    return [(timed(g[0][0])[0]+' --> '+timed(g[-1][0])[1], ' '.join(t for _,t in g)) if len(g)>1 else g[0] for g in groups]
def parse_cues(vtt,group=False):
    cues=[]
    for block in re.split(r'\n\s*\n',vtt.replace('\r','').strip()):
        lines=block.splitlines();i=next((n for n,l in enumerate(lines) if TIMING.match(l)),None)
        if i is None:continue
        txt=html.unescape(re.sub(r'<[^>]+>','', ' '.join(lines[i+1:]))).strip()
        if not txt:continue
        stamp=lines[i].strip();start,end=timed(stamp)
        if seconds(end)>seconds(start):cues.append((stamp,txt))
    if not cues:raise ValueError('no timed cues')
    return group_cues(cues) if group else cues

def assert_complete_group_alignment(source_vtt,target_vtt):
    """Reject missing, duplicate, shuffled, or truncated translated timed groups.

    Boundary membership alone cannot distinguish a partial track from a complete one.
    Ignore cue display settings, but preserve the full sequence of source spans.
    """
    expected=[timed(stamp) for stamp,_ in parse_cues(source_vtt,True)]
    actual=[timed(stamp) for stamp,_ in parse_cues(target_vtt)]
    if expected!=actual:
        raise ValueError(f'incomplete grouped track: expected {len(expected)} spans, got {len(actual)} (sequence mismatch)')
    return len(expected)


def translate_many(cue_lists,translator,sp,lang,*,chunk_size=96):
    """Translate multiple parsed source tracks with common model settings.
    Returns per-video (VTT, group_count, error). One degenerate translation never
    corrupts another video; failed videos are returned pending, not partially saved.
    """
    outputs=[[] for _ in cue_lists];errors=[None]*len(cue_lists)
    flat=[(i,stamp,text) for i,cues in enumerate(cue_lists) for stamp,text in cues]
    def tokens(t):return ['__'+lang+'__']+sp.encode(t,out_type=str)+['</s>']
    def decode(result):return sp.decode([x for x in result.hypotheses[0] if x not in ('__vi__','</s>','<pad>','<unk>')]).strip()
    for offset in range(0,len(flat),chunk_size):
        part=flat[offset:offset+chunk_size]
        results=translator.translate_batch([tokens(text) for _,_,text in part],target_prefix=[['__vi__']]*len(part),beam_size=2,max_batch_size=1500,batch_type='tokens',max_decoding_length=160)
        if len(results)!=len(part):raise ValueError('translation result count mismatch')
        for (i,stamp,orig),res in zip(part,results):
            if errors[i]:continue
            vi=decode(res)
            if decoding_issue(vi,orig):
                retry=translator.translate_batch([tokens(orig)],target_prefix=[['__vi__']],beam_size=3,repetition_penalty=1.15,no_repeat_ngram_size=3,max_decoding_length=160)[0];vi=decode(retry)
                if decoding_issue(vi,orig):errors[i]='degenerate translation after retry; leave video pending for review';continue
            if not vi:errors[i]='empty translation';continue
            outputs[i].append(stamp+'\n'+vi.replace('-->','→'))
    out=[]
    for rows,err,src in zip(outputs,errors,cue_lists):
        if not err and len(rows)!=len(src):err='incomplete translation'
        out.append((None,0,err) if err else ('WEBVTT\n\n'+'\n\n'.join(rows)+'\n',len(rows),None))
    return out
