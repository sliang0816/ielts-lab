'use strict';

// Common irregular forms and forms checked against the existing study records.
const wordForms={
 inhabitants:'inhabitant', brands:'brand', operators:'operator', participating:'participate',
 undergoes:'undergo', undergoing:'undergo', underwent:'undergo', undergone:'undergo',
 organised:'organise', organized:'organize', considered:'consider', filling:'fill',
 customised:'customise', customized:'customize', catalogued:'catalogue', indicating:'indicate',
 individuals:'individual', stretches:'stretch', enraptured:'enrapture', tricked:'trick',
 scares:'scare', computerised:'computerise', computerized:'computerize', exhibited:'exhibit',
 trawls:'trawl', depicting:'depict', lauded:'laud', millennia:'millennium',
 fascinated:'fascinate', revered:'revere', blasted:'blast', condemned:'condemn',
 replicas:'replica', compositions:'composition', composers:'composer', impulses:'impulse',
 reckons:'reckon', stems:'stem', agitated:'agitate', calibrating:'calibrate', traits:'trait',
 convinced:'convince', snacks:'snack', carried:'carry', features:'feature',
 highlighting:'highlight', organisations:'organisation', organizations:'organization', searching:'search',
 children:'child', feet:'foot', geese:'goose', men:'man', mice:'mouse', teeth:'tooth', women:'woman',
 analyses:'analysis', criteria:'criterion', phenomena:'phenomenon', indices:'index',
 went:'go', gone:'go', ate:'eat', eaten:'eat', ran:'run', running:'run', wrote:'write',
 written:'write', writing:'write', took:'take', taken:'take', did:'do', done:'do',
 was:'be', were:'be', been:'be', had:'have', made:'make', gave:'give', given:'give',
 seen:'see', bought:'buy', brought:'bring',
 studied:'study', studies:'study', studying:'study', tried:'try', stopped:'stop', stopping:'stop'
};

function normalizeVocab(word){
 return typeof word==='string'?word.trim().toLowerCase().replace(/’/g,"'").replace(/\s+/g,' '):'';
}

function baseWord(word,pos=''){
 const spelling=normalizeVocab(word);
 if(/^(?:filling|writing|running)$/.test(spelling)&&/^n(?:oun)?\b/i.test(pos))return word;
 if(spelling==='analyses'&&!/^(?:v(?:erb)?\b|n(?:oun)?\b)/i.test(pos))return word;
 if(spelling==='analyses'&&/^v(?:erb)?\b/i.test(pos))return 'analyse';
 return Object.hasOwn(wordForms,spelling)?wordForms[spelling]:word;
}

function normalizeWordEntry(entry,lemma=baseWord(entry.word,entry.pos)){
 const original=normalizeVocab(entry.word);
 if(!original||original===normalizeVocab(lemma))return entry;
 const {uk,us,syllables,...details}=entry;
 if(details.pos)details.pos=details.pos.replace(/\s*\([^)]*(?:plural|participle|tense|third.person)[^)]*\)/gi,'');
 return {...details,word:lemma,observedForms:[...new Set([...(entry.observedForms||[]),original])]};
}

function migrateVocabulary(value){
 const migrate=entries=>Object.fromEntries(Object.entries(entries).map(([id,entry])=>[id,normalizeWordEntry(entry)]));
 return {...value,words:migrate(value.words),...(value.lookupCache?{lookupCache:migrate(value.lookupCache)}:{})};
}
