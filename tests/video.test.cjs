const test=require('node:test')
const assert=require('node:assert/strict')
const {clipAt,clock,cuesFrom,embedURL,pizzaDemo,seconds,setClip,toChapters,videoLink,videoReview,watchURL}=require('../.build/video')
const {report,readProcess,compare}=require('../.build/workflow')
const {saveProject,openProject}=require('../.build/project')
const {example,start}=require('../.build/graph')
const {presets}=require('../.build/model')
const id=pizzaDemo.video
const make=()=>videoReview('Tutorial','Cook',id,toChapters(cuesFrom(pizzaDemo.notes),0))
test('YouTube URLs preserve video and time only',()=>{
  for(const url of [
    'youtube.com/watch?v='+id+'&t=67s&list=ignore','https://youtu.be/'+id+'?t=1m7s&si=ignore',
    'http://www.youtube.com/shorts/'+id+'#t=67','https://youtube-nocookie.com/embed/'+id+'?start=67',
    'https://m.youtube.com/live/'+id+'?t=1:07'
  ]){
    const c=videoLink(url)
    assert.deepEqual(c,{video:id,seconds:67})
    assert.equal(watchURL(c),'https://www.youtube.com/watch?v='+id+'&t=67s')
    assert.equal(embedURL(c),'https://www.youtube-nocookie.com/embed/'+id+'?start=67&playsinline=1')
  }
  for(const link of ['','javascript:alert(1)','https://youtube.com.invalid/watch?v='+id,'https://youtube.com@invalid.com/watch?v='+id,'youtu.be/'+id+'/more','youtube.com/watch?v=short','https://youtu.be/'+id+'?t=-1'])assert.throws(()=>videoLink(link))
})
test('Time parser validates timestamps and handles hour and fractional cue formats',()=>{
  assert.equal(seconds('1:02:03.890'),3723)
  assert.equal(seconds('01:02:03,890'),3723)
  assert.equal(seconds('1h2m3s'),3723)
  assert.equal(clock(3723),'1:02:03')
  assert.equal(clock(16),'0:16')
  for(const value of ['','-1','1:62','12:99:04','bad','Infinity','100:00:00'])assert.throws(()=>seconds(value))
})
test('YouTube chapters and timestamped transcript lines preserve evidence and support grouping',()=>{
  const cues=cuesFrom('Transcript\n[0:00]\nStart here.\n0:07\nSome detail\non a second line\n1:02 – Next action')
  assert.equal(cues.length,3)
  const grouped=toChapters(cues,45)
  assert.equal(grouped.length,2)
  assert.deepEqual(grouped[0],{seconds:0,action:'Start here.',text:'Start here. Some detail on a second line'})
  assert.equal(grouped[1].seconds,62)
  assert.throws(()=>cuesFrom('No times'))
  assert.throws(()=>cuesFrom('1:02 Later\n0:03 Earlier'))
  assert.throws(()=>cuesFrom('1:12'))
  assert.throws(()=>toChapters(Array.from({length:501},(_,i)=>({seconds:i,text:'A'})),0))
})
test('SRT and WebVTT imports read numbered or named cues with multiline captions and settings',()=>{
  const srt='1\r\n00:00:00,800 --> 00:00:02,100\r\nMix <b>milk</b>\r\nand eggs.\r\n\r\n2\r\n00:01:05,900 --> 00:01:07,500\r\nBake.'
  const vtt='WEBVTT\n\ncue-1\n00:00.800 --> 00:02.100 align:start\nMix milk\nand eggs.\n\n01:05.900 --> 01:07.500\nBake.'
  const expected=[{seconds:0,text:'Mix milk and eggs.'},{seconds:65,text:'Bake.'}]
  assert.deepEqual(cuesFrom(srt),expected);assert.deepEqual(cuesFrom(vtt),expected)
})
test('Linked workflow runs normal checks, includes timestamps in report and avoids stale claims after rename',()=>{
  const w=make(),m=readProcess(w.draft)
  assert.equal(m.steps.length,7)
  assert.ok(compare(w).tests.every(t=>t.draft.state==='Pass'))
  assert.equal(clipAt(w,m.steps[1]).seconds,67)
  const other=setClip(w,m.steps[0],{video:'ABCDEFGHIJK',seconds:23})
  assert.equal(clipAt(other,m.steps[0]).excerpt,undefined)
  assert.equal(clipAt(other,m.steps[1]).seconds,67)
  assert.equal(clipAt(other,{...m.steps[1],title:'New action'}),undefined)
  assert.match(report(other),/ABCDEFGHIJK&t=23s/)
  assert.equal(setClip(w,m.steps[0]).clips.length,6)
  assert.throws(()=>videoReview('test','a | b',id,[{seconds:1,action:'Review',text:'Hi'}]))
  assert.throws(()=>videoReview('test','',id,[{seconds:1,action:'A -> 4',text:'Hi'}]))
})
test('Project validation round-trips video metadata and rejects malformed or duplicated markers',()=>{
  const w=make(),raw=saveProject({studio:{workflow:w,plan:presets,paused:false,log:[],watch:''},state:start(example('festival'))})
  assert.deepEqual(openProject(raw).studio.workflow,w)
  for(const alter of [{video:'invalid?url'},{seconds:-1},{seconds:3.1},{step:2},{title:null},{excerpt:{}}]){
    const data=JSON.parse(raw)
    Object.assign(data.studio.workflow.clips[0],alter)
    assert.throws(()=>openProject(JSON.stringify(data)))
  }
})
