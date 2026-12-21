// Independent, moving camera setups. The edit connects spaces and actions;
// camera positions are never interpolated across a cut.
export const EDIT_SHOTS = [
  {id:'arrival-hero',start:0,end:2.8,worldStart:90,name:'Saabumine kaubamajja',scale:'wide',focus:'architecture',space:'exterior',fov:61,
    eyes:[[38,18,42],[27,14.7,36]],aims:[[0,4,-1],[0,4,-1]],
    purpose:'Terve maja, avatud fassaad ja sissepääsu juures liikuvad inimesed.',
    movement:'Kindel külgmine lähenemine üle esiväljaku.'},
  {id:'ceramics',start:2.8,end:5.3,worldStart:94,name:'Avatud poed ja ostlejad',scale:'medium-wide',focus:'retail',store:'moreamoreceramics',fov:71,
    eyes:[[-5.5,4.2,4.2],[-8.5,4.2,4.2]],aims:[[-7.6,3.8,-10],[-7.6,3.8,-10]],
    purpose:'Moreamoreceramicsi nimi, vaateaknad ja ostlemine; kohvikukorrus seob poe majaga.',
    movement:'Külgsõit üle poe esise, ruum ja kliendid jäävad samasse plaani.'},
  {id:'wuulik',start:5.3,end:7.8,worldStart:96.5,name:'Avastamine jätkub',scale:'medium-wide',focus:'retail',store:'wuulik',fov:65,
    eyes:[[-1.6,3.4,6.8],[-3.4,3.5,3.1]],aims:[[-14.3,3,5.5],[-14.3,3,5.5]],
    purpose:'Wuuliku fassaad ja külastajad. Teine vaatesuund näitab aatriumi ümber paiknevaid poode.',
    movement:'Diagonaalne sõit piki poe esist, ilma külastaja selja taga liikumata.'},
  {id:'welcome',start:7.8,end:10.8,worldStart:99,name:'Aatrium ühendab maja',scale:'wide',focus:'architecture',fov:74,
    eyes:[[-9.5,7.8,7.8],[-5.7,8.7,6.8]],aims:[[4,3.8,-8],[4,4.1,-8.5]],
    purpose:'Ühes ruumis poed, infolaud, kuusk, eskalaatorid ja korruste vahel liikuv elu.',
    movement:'Diagonaalne kraanasõit avab sügavuse ja ülemise galerii.'},
  {id:'panorama',start:10.8,end:13.6,worldStart:102,name:'Maja elab mitmel tasandil',scale:'wide',focus:'architecture',fov:71,
    eyes:[[-4.5,8.7,-9],[-1.5,8.9,-8.5]],aims:[[9.5,5.8,8.5],[9.5,5.8,8.5]],
    purpose:'Algupärane sise-LED, galeriid, korrused ja külastajad moodustavad ühise suure ruumi.',
    movement:'Ühtlane avar lähenemine üle aatriumi.'},
  {id:'riiberg',start:13.6,end:15.5,worldStart:104.8,name:'Teine külg, uued avastused',scale:'medium-wide',focus:'retail',store:'by-riiberg',fov:66,
    eyes:[[-1,4.5,6.6],[2.2,4.5,6]],aims:[[13.3,3.5,5.5],[13.3,3.5,5.5]],
    purpose:'By Riibergi vaateaken ja ostlejad; fassaadi taga jätkub kaubamaja.',
    movement:'Lühike jõuline külgsõit aatriumi eesosas.'},
  {id:'upper-gallery',start:15.5,end:17.1,worldStart:106.7,name:'Kohvik galerii ääres',scale:'wide',focus:'architecture',fov:66,
    eyes:[[.2,9.1,-7.8],[-2.8,9.2,-8.4]],aims:[[-10.3,8,-16.4],[-10.3,8,-16.4]],
    purpose:'Kohvik tuleb nähtavale osana kaubamajast: külalised, lauad ja klaasitud arhitektuur.',
    movement:'Külgmine lähenemine üle aatriumi serva.'},
  {id:'espresso',start:17.1,end:18.5,worldStart:108.3,name:'Värskelt valmiv kohv',scale:'detail',focus:'cafe',fov:39,
    eyes:[[-13.65,7.92,-16.65],[-13.3,7.85,-16.9]],aims:[[-12.04,7.52,-18.18],[-12.04,7.52,-18.18]],
    purpose:'Lühike detail: kohvijoad ja täituv tass viivad inimliku kohtumiseni.',
    movement:'Lühike külgliikumine masina esiküljel.'},
  {id:'human-moment',start:18.5,end:21.4,worldStart:112.5,name:'Hetk inimesele',scale:'medium',focus:'people',fov:53,
    eyes:[[-13.7,8.05,-12.4],[-12.8,7.95,-12.7]],aims:[[-11.3,7.25,-17],[-11.3,7.25,-17]],
    purpose:'Valmis kohv jõuab külastajani; tegevus lõpetab kohvidetailiga alustatud väikese loo.',
    movement:'Kindel kahe inimese plaan nähtava käte ja tassi liikumisega.'},
  {id:'destination',start:21.4,end:25,worldStart:115.4,name:'Poeruum KAUBAMAJA',scale:'wide',focus:'architecture',space:'exterior',fov:64,overlay:'logo',
    eyes:[[-25,16,34],[-34,21,43]],aims:[[0,5,-1],[0,5,-1]],
    purpose:'Tagasi terviku juurde. Algupärane animeeritud logo liikuval kaubamaja videol.',
    movement:'Avar eemaldumine, mis jätkub läbi viimase kaadri.'},
]

const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
const curve=(points,t)=>points.length===3?lerp(lerp(points[0],points[1],t),lerp(points[1],points[2],t),t):lerp(points[0],points.at(-1),t)
export const editClipAt=seconds=>EDIT_SHOTS.find(shot=>seconds>=shot.start&&seconds<shot.end)||EDIT_SHOTS.at(-1)
export function editPose(seconds,shot=editClipAt(seconds)) {
  const u=Math.max(0,Math.min(1,(seconds-shot.start)/(shot.end-shot.start)))
  const eye=curve(shot.eyes,u),aim=curve(shot.aims,u),d=aim.map((v,i)=>v-eye[i])
  return {eye,aim,fov:shot.fov,space:shot.space||'interior',yaw:Math.atan2(d[0],d[2]),pitch:Math.asin(d[1]/Math.hypot(...d))}
}
