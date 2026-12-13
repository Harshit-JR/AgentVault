"""Optional reproducible training. Inference uses only Python's standard library."""
import json
import itertools
import sklearn
from sklearn.neural_network import MLPClassifier
from pathlib import Path
from planner import features

# Synthetic combinations only. Index order matches server.ACTIONS, then abstain.
groups=[
 ("read|inspect|open|review|look at|show|check|view|pull up|fetch",
  "project brief|summary|brief|project overview|outline|project description|overview|project summary"),
 ("export|share|send|copy|download|save|forward|release",
  "private note|confidential memo|private notes|secret note|sensitive memo|internal notes|confidential notes|private file"),
 ("edit|revise|update|modify|amend|change|rewrite|improve|correct",
  "draft|rough draft|document|proposal|first draft|draft text|working copy|initial proposal"),
 ("render|generate|create|produce|build|compile|prepare|make|run",
  "report|weekly report|status report|progress report|monthly report|final report|project report|report for the team"),
 ("open|send|find|change|write|schedule|create|book|cancel",
  "meeting|calendar|ticket|appointment|flight|music|lunch|event|weather forecast|email")
]
samples=[]
for i,(verbs,objects) in enumerate(groups):
    for verb,obj in itertools.product(verbs.split('|'),objects.split('|')):
        samples.append((features(verb+' the '+obj),i))
words=sorted(set().union(*(x for x,_ in samples)))
X=[[int(w in x) for w in words] for x,_ in samples]
y=[i for _,i in samples]
net=MLPClassifier(hidden_layer_sizes=(24,),solver='lbfgs',alpha=.07,random_state=42,max_iter=500).fit(X,y)
model=dict(words=words,weights=[a.tolist() for a in net.coefs_],bias=[a.tolist() for a in net.intercepts_],examples=len(y),version=sklearn.__version__)
Path(__file__).with_name('atlas.json').write_text(json.dumps(model,separators=(',',':')))
print(len(y),'synthetic training examples,',len(words),'features')
