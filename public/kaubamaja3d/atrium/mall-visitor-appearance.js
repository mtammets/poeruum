// Coordinated everyday tailoring. A visitor keeps the same look in every room.
export const VISITOR_LOOKS = Object.freeze([
  {id:'navy-blazer',name:'Tumesinine pintsak',kind:'blazer',outer:'#344455',inner:'#eee8dc',trim:'#405266',trousers:'#a99e8d',shoe:'#574039',sole:'#302c29'},
  {id:'camel-coat',name:'Kaamelitooni villamantel',kind:'coat',outer:'#ad8765',inner:'#e8dfce',trim:'#997658',trousers:'#464747',shoe:'#584035',sole:'#302a27',scarf:'#ded3bf'},
  {id:'forest-knit',name:'Metsaroheline kudum',kind:'knit',outer:'#476156',inner:'#e9e5db',trim:'#3e554b',trousers:'#37434c',shoe:'#60483e',sole:'#342c28',collar:true},
  {id:'stone-jacket',name:'Hele lühijakk',kind:'jacket',outer:'#c6bead',inner:'#394954',trim:'#b3aa99',trousers:'#41474c',shoe:'#393633',sole:'#292725'},
  {id:'charcoal-blazer',name:'Hall pintsak',kind:'blazer',outer:'#53545a',inner:'#bdcbd0',trim:'#616269',trousers:'#77736e',shoe:'#333130',sole:'#262525'},
  {id:'wine-cardigan',name:'Bordoopunane kardigan',kind:'cardigan',outer:'#755057',inner:'#e7dfd2',trim:'#61444a',trousers:'#44494e',shoe:'#59433c',sole:'#302a28'},
  {id:'navy-coat',name:'Tumesinine mantel',kind:'coat',outer:'#364652',inner:'#c8b7a0',trim:'#435360',trousers:'#777976',shoe:'#343332',sole:'#262625',scarf:'#aa9780'},
  {id:'oat-knit',name:'Kaeratooni kudum',kind:'knit',outer:'#c9bda7',inner:'#56636b',trim:'#b4a78f',trousers:'#4d5154',shoe:'#695042',sole:'#342c28',collar:false},
  {id:'olive-overshirt',name:'Oliivroheline särk-jakk',kind:'overshirt',outer:'#686d58',inner:'#e6dfd0',trim:'#575d4b',trousers:'#c1b6a1',shoe:'#53433a',sole:'#302b27'},
  {id:'caramel-cardigan',name:'Karamellitooni kardigan',kind:'cardigan',outer:'#a17b5b',inner:'#e9e4da',trim:'#8d684d',trousers:'#3c4753',shoe:'#66463e',sole:'#352a28'},
  {id:'ivory-blazer',name:'Elevandiluukarva pintsak',kind:'blazer',outer:'#d6cebd',inner:'#6b5950',trim:'#c4baa7',trousers:'#655d56',shoe:'#564138',sole:'#302a27'},
  {id:'taupe-coat',name:'Hallikasbeež mantel',kind:'coat',outer:'#91877b',inner:'#3c4b57',trim:'#80766c',trousers:'#394550',shoe:'#423b35',sole:'#2c2825'},
].map(look=>Object.freeze(look)));

const hairColors=['#493a31','#6d503e','#b39772','#353535','#8c877e'];
const hairStyles=['short','bob','short','bun'];
export function visitorAppearance(actor){
  if(actor.staff||actor.builder||actor.caretaker||actor.outfit==='suit')return null;
  const seed=Math.abs(Math.trunc(Number(actor.seed)||0));
  const index=Math.abs(Math.trunc(Number(actor.wardrobeIndex??seed)||0))%VISITOR_LOOKS.length;
  return{...VISITOR_LOOKS[index],index,
    hair:hairColors[(Math.floor(seed/4)+seed%3)%hairColors.length],
    hairStyle:hairStyles[(seed+Math.floor(seed/12))%hairStyles.length]};
}
