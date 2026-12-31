"""Model-free correctness tests for per-video timestamp and error isolation."""
import unittest
from types import SimpleNamespace
from mt_batch_core import parse_cues,translate_many,assert_complete_group_alignment
from mt_quality import decoding_issue
class FakeSP:
 def encode(self,text,out_type):return [text]
 def decode(self,x):return ' '.join(x)
class FakeTranslator:
 def translate_batch(self,tokens,**kwargs):
  return [SimpleNamespace(hypotheses=[['__vi__',('' if t[1]=='bad cue' else 'vi '+t[1]),'</s>']]) for t in tokens]
class TestBatch(unittest.TestCase):
 def test_parse_grouping(self):
  vtt='WEBVTT\n\n00:00.000 --> 00:02.000\nHallo\n\n00:02.000 --> 00:04.000\nWelt.\n\n00:05.000 --> 00:05.000\ninvalid\n\n00:08.000 --> 00:09.000\nDanke.\n';self.assertEqual(parse_cues(vtt,True),[('00:00.000 --> 00:04.000','Hallo Welt.'),('00:08.000 --> 00:09.000','Danke.')]);self.assertEqual(len(parse_cues(vtt)),3)
 def test_complete_group_alignment_rejects_partial_duplicate_and_reordered_spans(self):
  source='WEBVTT\n\n00:00.000 --> 00:02.000\nHallo\n\n00:02.000 --> 00:04.000\nWelt.\n\n00:08.000 --> 00:09.000\nDanke.\n'
  a='00:00.000 --> 00:04.000\nXin chào.\n';b='00:08.000 --> 00:09.000\nCảm ơn.\n'
  self.assertEqual(assert_complete_group_alignment(source,'WEBVTT\n\n'+a+'\n'+b),2)
  for blocks in [a,b,a+'\n'+a+'\n'+b,b+'\n'+a]:
   with self.assertRaisesRegex(ValueError,'incomplete grouped track'):
    assert_complete_group_alignment(source,'WEBVTT\n\n'+blocks)
 def test_hallucinated_label(self):
  self.assertIsNotNone(decoding_issue("Lời bài hát: ông Müller", "Auf Wiederhören, Herr Müller."));self.assertIsNone(decoding_issue("Lời bài hát: ví dụ", "Lyrics: example"));self.assertIsNotNone(decoding_issue("a a a a a", "Hallo"));self.assertIsNone(decoding_issue("ha ha ha ha ha", "ha ha ha ha ha"))
 def test_symbol_only_decoding_loop(self):
  self.assertEqual(decoding_issue('+ '*24,'e hoch 1 minus e hoch 0.'),'repeated symbol: +')
  self.assertIsNone(decoding_issue('e - (e - 1) = 1','e minus e plus eins'))
  self.assertIsNone(decoding_issue('+ '*12,'+ '*12))
 def test_separate_results_and_isolation(self):
  a=[('00:00.000 --> 00:01.000','Hallo')];b=[('00:10.000 --> 00:11.000','bad cue')];c=[('00:30.000 --> 00:31.000','Danke')];r=translate_many([a,b,c],FakeTranslator(),FakeSP(),'de',chunk_size=2)
  self.assertEqual(r[0],('WEBVTT\n\n00:00.000 --> 00:01.000\nvi Hallo\n',1,None));self.assertIsNotNone(r[1][2]);self.assertIsNone(r[1][0]);self.assertEqual(r[2],('WEBVTT\n\n00:30.000 --> 00:31.000\nvi Danke\n',1,None))
if __name__=='__main__':unittest.main()
