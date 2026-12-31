"""Detect obvious repetitive decoding; this is a quality heuristic, not language accuracy."""
import re
from technical_term_audit import technical_term_issue
def repeat_loop(text, minimum=5):
    words=re.findall(r'[\wÀ-ỹ]+',text.casefold())
    for n in (1,2,3,4):
        if len(words)<n*minimum:continue
        for i in range(len(words)-n*minimum+1):
            phrase=words[i:i+n]
            if all(phrase==words[i+j*n:i+(j+1)*n] for j in range(1,minimum)):
                return ' '.join(phrase)
    return None


def symbol_repeat_loop(text):
    # Token-only repetition misses hallucinated runs such as "+ + + + ...".
    # Preserve actual short mathematical expressions and literal source runs.
    compact=re.sub(r'\s+','',text)
    m=re.search(r'([+*/=×÷?!.…−-])\1{7,}',compact)
    return m.group(1) if m else None

def decoding_issue(translation, source):
    """Flag obvious loops and spurious lyric-caption boilerplate in speech MT."""
    terminology=technical_term_issue(translation,source)
    if terminology:return terminology
    symbol=symbol_repeat_loop(translation)
    if symbol and symbol_repeat_loop(source)!=symbol:return 'repeated symbol: '+symbol
    loop=repeat_loop(translation)
    if loop and not repeat_loop(source):return 'repeated phrase: '+loop
    if re.match(r'^\s*(?:lời bài hát|lyrics)\s*[:：]',translation,re.I) and not re.search(r'\b(?:lyric|lyrics|liedtext|liedtexte|songtext|paroles|letra|letras|tekst piosenki|lời bài hát)\b|歌词|歌詞|가사',source,re.I):
        return 'spurious lyric label in spoken cue'
    return None
