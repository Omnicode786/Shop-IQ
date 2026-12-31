import assert from "node:assert/strict";
import test from "node:test";
import { addDay, intervalText, localDay, mayWrite, overlaps, parseLocal, rosterCommand, rosterInterval, weekDays, type RosterActor } from "../src/lib/shifts/rules";

test("Karachi day and Monday-week boundaries use local time, not host timezone", () => {
  assert.equal(parseLocal("2027-01-01","09:15").toISOString(),"2027-01-01T04:15:00.000Z");
  assert.equal(localDay(new Date("2026-12-31T21:00:00Z")),"2027-01-01");
  assert.deepEqual(weekDays("2027-01-01"),["2026-12-28","2026-12-29","2026-12-30","2026-12-31","2027-01-01","2027-01-02","2027-01-03"]);
  assert.equal(addDay("2028-02-28",1),"2028-02-29");
  assert.throws(()=>parseLocal("2027-02-29","10:00"));assert.throws(()=>parseLocal("2027-01-01","24:00"));
});
test("back-to-back allowed; overnight, all-day absence and overlap evaluated precisely", () => {
  const a=rosterInterval("2027-01-01","20:00","04:00",true,false);
  const b=rosterInterval("2027-01-02","04:00","12:00",false,false);
  assert.equal(overlaps(a,b),false);
  assert.equal(intervalText(a.startsAt.toISOString(),a.endsAt.toISOString()),"20:00 – 04:00 (+1 day)");
  assert.equal(overlaps(a,rosterInterval("2027-01-02","00:00","00:00",false,true)),true);
  assert.throws(()=>rosterInterval("2027-01-01","17:00","09:00",false,false));
  assert.throws(()=>rosterInterval("2027-01-01","09:00","17:00",true,false));
});
test("staff can set own availability but not shifts; managers cannot modify other managers/admins", () => {
  const actor: RosterActor={id:"self",shopId:"shop",role:"STAFF"};
  assert.equal(mayWrite(actor,{id:"self",role:"STAFF"},"UNAVAILABLE"),true);
  assert.equal(mayWrite(actor,{id:"self",role:"STAFF"},"SHIFT"),false);
  assert.equal(mayWrite(actor,{id:"other",role:"STAFF"},"UNAVAILABLE"),false);
  const m={...actor,role:"MANAGER" as const};
  assert.equal(mayWrite(m,{id:"other",role:"STAFF"},"SHIFT"),true);
  assert.equal(mayWrite(m,{id:"other",role:"ADMIN"},"SHIFT"),false);
  assert.equal(mayWrite({...actor,role:"ADMIN"},{id:"other",role:"MANAGER"},"SHIFT"),true);
});
test("strict mutation input doesn't allow shop or permission injection", () => {
  const v={action:"add",staffId:"x",requestKey:"113ed24a-57c7-4051-9667-34d6c988de01",kind:"SHIFT",day:"2027-01-01",start:"09:00",end:"17:00"};
  assert.equal(rosterCommand.safeParse(v).success,true);
  assert.equal(rosterCommand.safeParse({...v,shopId:"foreign"}).success,false);
  assert.equal(rosterCommand.safeParse({...v,wholeDay:true}).success,false);
});
