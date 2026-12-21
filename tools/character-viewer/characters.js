import {makeInfoDesk} from '/kaubamaja3d/atrium/mall-info-layout.js';
import {MallStaff} from '/kaubamaja3d/atrium/mall-staff.js';
import {MallCaretaker} from '/kaubamaja3d/atrium/mall-caretaker.js';
import {MallCleaningRobot} from '/kaubamaja3d/atrium/mall-cleaning-robot.js';
import {VISITOR_LOOKS} from '/kaubamaja3d/atrium/mall-visitor-appearance.js';

const staff = new MallStaff().workers;
const record = (id, name, code, actor, kind = 'staff') => ({id, name, code, actor, kind});

export const characters = [
  record('info', 'Infoleti teenindaja', 'T01', makeInfoDesk([{slug: 'argentum-estonicum'}]).attendant),
  record('barista', 'Barista', 'T02', staff.find(actor => actor.staff === 'barista')),
  record('floor', 'Saalitöötaja', 'T03', staff.find(actor => actor.staff === 'floor')),
  record('gallery', 'Galeriitöötaja', 'T04', staff.find(actor => actor.staff === 'gallery')),
  record('caretaker', 'Kojamees', 'T05', new MallCaretaker().worker),
  record('builder', 'Ehitaja', 'T06', {builder: true, seed: 22, scale: 1.455}),
  record('robot', 'Koristusrobot', 'R01', new MallCleaningRobot().robot, 'robot'),
  // Twelve coordinated wardrobes across ten appearance groups.
  ...Array.from({length: 120}, (_, seed) => {
    const number = String(seed + 1).padStart(3, '0');
    return record(`visitor-${number}`, VISITOR_LOOKS[seed % VISITOR_LOOKS.length].name, `K${number}`,
      {seed, scale: 1.42 + (seed % 3) * .035}, 'visitor');
  }),
];

export function posesFor(character) {
  const poses = [['still', 'Paigal']];
  if (character.kind === 'robot') return [...poses, ['work', 'Koristab']];
  poses.push(['walk', 'Kõnnib']);
  if (character.actor.caretaker) poses.push(['work', 'Pühib']);
  else if (character.actor.builder) poses.push(['work', 'Töötab'], ['measure', 'Mõõdab'], ['hammer', 'Haamerdab'], ['assemble', 'Keerab kruvi']);
  else if (['floor', 'gallery'].includes(character.actor.staff)) poses.push(['work', 'Kontrollib']);
  else if (character.actor.staff) poses.push(['work', 'Teenindab']);
  else poses.push(['phone', 'Telefon'], ['tablet', 'Tahvelarvuti'], ['laptop', 'Sülearvuti']);
  return poses;
}

export function actorFor(character, pose = 'still', time = 3) {
  const actor = {...character.actor, x: 0, z: 0, angle: 0, floorHeight: .065,
    phase: 'in_store', walked: 0, moving: false, sit: 0, leisure: null};
  if (pose === 'walk') Object.assign(actor, {moving: true, walked: time * 1.2});
  if (pose === 'work') {
    if (actor.caretaker) Object.assign(actor, {phase: 'sweeping', sweepStarted: 0, sweepDuration: 100000});
    else if (actor.builder) Object.assign(actor, {phase: 'working', workStarted: 0});
    else if (actor.staff) Object.assign(actor, {phase: 'staff_task', started: 0, waitUntil: 100000});
    else actor.brushAngle = time * 5;
  }
  if (actor.builder && ['measure', 'hammer', 'assemble'].includes(pose)) Object.assign(actor, {phase: 'working', workStarted: 0, workTask: pose});
  if (['phone', 'tablet', 'laptop'].includes(pose)) {
    actor.leisure = pose;
    actor.leisureAt = 0;
    if (pose === 'laptop') {
      actor.sit = 1;
      actor.seat = {height: .52, hip: {x: 0, z: 0}};
    }
  }
  return actor;
}
