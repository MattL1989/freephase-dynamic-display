// 26 Dec 2026: EDF's text with two free periods (Power Perks day: 11pm one night to 11pm the next), and the cards' order.
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const elements=new Map();
const el=id=>{ if(!elements.has(id)) elements.set(id,{id,hidden:false,textContent:'',innerHTML:'',value:'',disabled:false,on:{},addEventListener(n,f){this.on[n]=f;}}); return elements.get(id); };
let sent=[], answers=[];
const ctx=vm.createContext({Date,Number,JSON,Array,Object,String,Intl,Set,Error,Math,document:{getElementById:el},
  ensurePin:async()=>true,forgetPin(){},controlPin:'fixture',reasonText:r=>r,loadLiveState:async()=>{},
  rpc:async(name,args)=>{sent.push([name,args]);return {ok:true,value:answers.shift()||'ok'};}});
const run=c=>vm.runInContext(c,ctx), between=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b));
run(between('// POWER PERKS.','// END POWER PERKS.'));
run(between('// POWER PERKS INPUT.','// END POWER PERKS INPUT.'));
const text="Great news, you've got Power Perks free electricity tonight, 26 December and tomorrow. Your free hours are 11pm-6am and 10pm-11pm. Enjoy. You'll receive the credit for your free hours the month after you earn them. To find out more, visit edfenergy.com/powerperks";
const now=Date.parse('2026-12-26T13:32:00Z');
const read=(t,at=now)=>{ctx.t=t;ctx.at=at;return JSON.parse(run('JSON.stringify(parsePerksOffers(t,at))'));};
const both=[{date:'2026-12-26',start:'23:00',end:'06:00'},{date:'2026-12-27',start:'22:00',end:'23:00'}];
assert.deepEqual(read(text),both);
assert.deepEqual(read(text.replace('11pm-6am and 10pm-11pm','10pm–11pm and 11pm–6am')),both,'the order in the text does not matter');
assert.deepEqual(read(text.replace('11pm-6am and 10pm-11pm','1pm-4pm')),[{date:'2026-12-27',start:'13:00',end:'16:00'}],'an afternoon belongs to tomorrow');
assert.deepEqual(read(text.replace('26 December','31 December'),Date.parse('2026-12-31T13:00:00Z')).map(w=>w.date),['2026-12-31','2027-01-01']);
// the October wording still reads as before
assert.deepEqual(read("Great news, you've got Power Perks rewards starting tonight, 24 October. You'll get free electricity from 11pm-6am. Enjoy.",Date.parse('2026-10-24T12:00:00Z')),[{date:'2026-10-24',start:'23:00',end:'06:00'}]);
for(const bad of [text.replace('10pm-11pm','10pm-1am'),text.replace('11pm-6am and 10pm-11pm','1pm-4pm and 3pm-5pm'),text.replace('and 10pm-11pm','and 10pm'),
    text.replace(' and tomorrow',''),text.replace('Great news','Sorry, cancelled'),text.replace('free electricity','news')])
  assert.throws(()=>read(bad),bad);
(async()=>{
  // paste, read, save once: both windows go to the server, then the Pi confirms both
  const RealDate=Date; class At extends RealDate{constructor(...a){a.length?super(...a):super(now);} static now(){return now;}} ctx.Date=At;
  run('setupPerksControls()');
  el('perks-sms').value=text; el('perks-read-sms').onclick();
  assert.match(el('perks-save-status').textContent,/2 free periods found/);
  assert.match(el('perks-preview').textContent,/26 Dec.*23:00.*27 Dec.*06:00.*and.*27 Dec.*22:00.*27 Dec.*23:00/);
  await el('perks-form').onsubmit({preventDefault(){}});
  assert.deepEqual(sent.map(([n,a])=>[n,a.p_start,a.p_end,a.p_cancel]),[
    ['set_power_perks_event','2026-12-26T23:00:00.000Z','2026-12-27T06:00:00.000Z',false],
    ['set_power_perks_event','2026-12-27T22:00:00.000Z','2026-12-27T23:00:00.000Z',false]]);
  const A={id:'a',start:'2026-12-26T23:00:00+00:00',end:'2026-12-27T06:00:00+00:00',credit_expected_month:'2027-01',devices:{}};
  const B={id:'b',start:'2026-12-27T22:00:00+00:00',end:'2026-12-27T23:00:00+00:00',credit_expected_month:'2027-01',devices:{}};
  const O={id:'o',start:'2026-10-24T23:00:00+01:00',end:'2026-10-25T06:00:00+00:00',credit_expected_month:'2026-11',devices:{}};
  const show=(events,at)=>{ctx.evs=events;ctx.at=at;run('currentPowerPerks={schema:1,status:"ok",updated_at:new Date(at).toISOString(),events:evs,automation:{enabled:true,sync_ok:true,last_sync_at:new Date(at).toISOString()}};renderPowerPerks(at);confirmPerksSave();');return el('power-perks').innerHTML;};
  show([O,A],now+60000); assert.match(el('perks-save-status').textContent,/Waiting for the Pi/,'one of two is not confirmed');
  let out=show([O,A,B],now+90000); assert.match(el('perks-save-status').textContent,/Pi confirmed/);
  // coming first, October folded away at the bottom
  assert.ok(out.indexOf('26 Dec')<out.indexOf('27 Dec, 22:00') && out.indexOf('27 Dec, 22:00')<out.indexOf('Earlier free hours (1)'));
  assert.ok(out.indexOf('Earlier free hours (1)')<out.indexOf('24 Oct')); assert.match(out,/>1 hour ·/); assert.match(out,/>7 hours ·/);
  out=show([O,A,B],Date.parse('2026-12-27T12:00:00Z'));          // tomorrow noon: the 10pm hour is next, last night after it
  assert.ok(out.indexOf('27 Dec, 22:00')<out.indexOf('event ended')); assert.match(out,/January/);
  out=show([O,A,B],Date.parse('2026-12-27T22:30:00Z')); assert.ok(out.indexOf('active now')>0 && out.indexOf('active now')<out.indexOf('event ended'));
  // a typed change after reading a text drops the text's windows; a half-saved pair says so
  sent=[]; el('perks-sms').value=text; el('perks-read-sms').onclick(); el('perks-end').value='05:00'; el('perks-end').on.input();
  await el('perks-form').onsubmit({preventDefault(){}}); assert.equal(sent.length,1); assert.equal(sent[0][1].p_end,'2026-12-27T05:00:00.000Z');
  answers=['ok','overlap']; el('perks-sms').value=text; el('perks-read-sms').onclick(); await el('perks-form').onsubmit({preventDefault(){}});
  assert.match(el('perks-save-status').textContent,/Only 1 of 2 free periods saved\. .*overlap/);
  console.log('26 Dec: two free periods in one text, saved together, confirmed, and shown in order');
})().catch(e=>{console.error(e);process.exit(1);});
