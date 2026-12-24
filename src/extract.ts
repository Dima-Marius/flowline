// Local, intentionally small intent classifier. The classifier never invents entity names.
// A grammar extracts exact spans. Negation and unresolved pronouns block a proposed handoff.
type Intent='handoff'|'other'
const training:Record<Intent,string[]>={
  handoff:['Mia sends the poster to Juan','The studio sent files to Alex','We deliver art to a gallery','Ann handed the mix to Bea','He emailed a chart to Sal','Maya forwarded drafts to Robin','Ben gives a photo to Pat','A passes the baton to B','C transfers the design to D','Mel shared a recording with Chris','They send music to fans','I sent it to Li','Tom gives feedback to Jim','The team ships parts to retailers','Eve sends a voice note to Hannah'],
  other:['I went to Paris','Mia met Evan','Rui spoke to Ben','The weather is fine','Pat works at the gallery','The plan has a budget','Anna wants to leave','We are going to lunch','The chart is ready','Jane likes Tom','We talked about sales','The list has one speaker','Mia and Bea have met','The club is open','I look forward to June']
}
const tokens=(line:string)=>line.toLowerCase().match(/[\p{L}]+/gu)||[]
function train(){
  const vocabulary=new Set<string>()
  const groups=(Object.keys(training) as Intent[]).map(label=>{
    const counts=new Map<string,number>(),words=training[label].flatMap(tokens)
    for(const word of words){counts.set(word,(counts.get(word)||0)+1);vocabulary.add(word)}
    return {label,counts,total:words.length}
  })
  return (line:string)=>{
    const words=tokens(line).filter(w=>vocabulary.has(w))
    const scores=groups.map(c=>words.reduce((v,w)=>v+Math.log(((c.counts.get(w)||0)+1)/(c.total+vocabulary.size)),0))
    return scores[0]>scores[1]?'handoff':'other'
  }
}
const classify=train()
export type Finding={text:string;from?:string;to?:string;reason?:string}
export function scan(raw:string):Finding[]{
  if(raw.length>4000)throw Error('Use up to 4,000 characters for this exercise.')
  return (raw.match(/[^.!?\n]+[.!?]?/g)||[]).map(t=>t.trim()).filter(Boolean).map(text=>{
    const skip=(reason:string)=>({text,reason})
    if(/\b(not|never|no|may|might|could|would|will|should|if|unless|cannot|neither|without|didn't|hasn't|won't|doesn't)\b|\?/i.test(text))return skip('Unconfirmed or negative statement')
    const m=text.match(/^([\p{L}\d][\p{L}\d '’-]{0,40}?)\s+(?:sends?|sent|hands?|handed|delivers?|delivered|e-?mailed|e-?mails?|forwards?|forwarded|gives?|gave|passes|passed|transfers?|transferred|shares?|shared|ships?|shipped)\s+(?:.{1,80}?\s+)?(?:to|with)\s+([\p{L}\d][\p{L}\d '’-]{0,40}?)[.!]?$/iu)
    if(!m||classify(text)!=='handoff')return skip('No supported handoff found')
    if([m[1],m[2]].some(n=>/^(she|he|it|we|i|him|her|you|they|them|us|me)$|\b(and|or|to|with)\b/i.test(n)))return skip('Name the sender and recipient explicitly')
    return {text,from:m[1],to:m[2]}
  })
}
