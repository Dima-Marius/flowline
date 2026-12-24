// Handwritten probes not included verbatim in training. Measures routing alone.
const {predict,corpus}=require('../.build/intent')
const {entities}=require('../.build/analyst')
const {example}=require('../.build/graph')
const g=example('festival')
const checks={
  shock:['What if we cut Bike by 15%?','How would the traffic change if Metro stops?','Taxi volume falls by 60 percent','Suppose we close Metro','Dacă Metro scade cu 20%, ce se schimbă?'],
  rank:['What are our three biggest connections?','Find the highest traffic link','What is the busiest edge?','List the most important links by volume','Arată cele mai mari rute'],
  incoming:['How many arrivals did we get at Home?','Which routes contribute to Indie tent?','Where is Main stage getting its people from?','What are the incoming connections for Pizza?','De unde vin oamenii la Main stage?'],
  outgoing:['Where do Metro riders go?','Break down what leaves Main stage','Show me the destinations of Bike','Who receives traffic from Indie tent?','Unde se duc cei de la Taxi?'],
  path:['Is there a path from Taxi to Home?','Can people from Bike reach Afterparty by any route?','Trace the links connecting Metro with Pizza','Are Metro and Home linked?','Care e traseul de la Metro la Home?'],
  audit:['Are we missing any traffic?','Can you spot mismatched totals?','Check this diagram for cycles','Is there a gap in these numbers?','Verifică dacă sunt diferențe în date'],
  evidence:['What is the wet weather plan?','Search the contract for staffing','What does the supplier note say?','What time can we enter?','Ce spune raportul despre ploaie?'],
  other:['Hi how are you today','Compose a song','Can you predict my rent?','What should I cook tonight?','Bună, mă poți ajuta?']
}
const training=new Set(Object.values(corpus).flat())
let correct=0,total=0
for(const [expected,examples] of Object.entries(checks)){
  let ok=0
  for(const sentence of examples){
    const masked=entities(g,sentence).masked.trim()
    if(training.has(masked))throw Error('Training overlap: '+sentence)
    const result=predict(masked)
    if(result.intent===expected)ok++
    else console.log('  missed: '+sentence+' => '+result.intent)
  }
  correct+=ok;total+=examples.length
  console.log(expected,ok+'/'+examples.length)
}
console.log('Classifier only:',correct+'/'+total,'on handwritten probes with known festival labels. No estimate of real-world accuracy.')
