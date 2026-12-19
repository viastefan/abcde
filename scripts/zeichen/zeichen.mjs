// Quelle aller Zeichen (17.12.2026): eine Form im Markenblau, davor Milchglas, das Detail weiß. Nur Navy, Blau, Cyan, Eisblau, Weiß.
// Erzeugen: CHROME=<pfad> node scripts/zeichen/gen.mjs && python3 scripts/zeichen/verteilen.py
const rr=(x,y,w,h,r,t='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ${t}/>`;
const c=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}"/>`;
const p=(d,t='')=>`<path d="${d}" ${t}/>`;
const ln=(d,w=6)=>`<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`;
const bar=(x,y,w,h=6)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h/2}" fill="#fff"/>`;
const euro=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="#fff" stroke-width="5.6" stroke-linecap="round"><path d="M10 -11A14 14 0 1 0 10 11"/><path d="M-19 -4H2M-19 4H0" stroke-width="5"/></g>`;
const check=(x,y,s,w=6)=>ln(`M${x-9*s} ${y+.5*s}L${x-2.5*s} ${y+7*s}L${x+9.5*s} ${y-6.5*s}`,w);
const gear=(()=>{let d='';const n=8,R=37,r=29;for(let i=0;i<n;i++){const a=i/n*Math.PI*2;const q=(k,rad)=>`${(45+Math.cos(a+k)*rad).toFixed(1)} ${(45+Math.sin(a+k)*rad).toFixed(1)}`;d+=(i?'L':'M')+q(-.2,R)+'L'+q(.2,R)+'L'+q(.32,r)+'L'+q(.785-.32,r)}return d+'Z'})();
export const ICONS={
 aufgaben:{b:rr(36,10,50,62,16),f:rr(13,26,58,64,18),t:check(29,47,.78,5.6)+bar(42,44.5,18)+check(29,69,.78,5.6)+bar(42,66.5,18)},
 chat:{b:p('M58 10H70A21 21 0 0 1 91 31V40A21 21 0 0 1 70 61H48A21 21 0 0 1 37 22A21 21 0 0 1 48 10Z'),f:p('M31 32H56A20 20 0 0 1 76 52V58A20 20 0 0 1 56 78H41L27 89.5A3 3 0 0 1 22 87V76A20 20 0 0 1 11 58V52A20 20 0 0 1 31 32Z'),t:dot(29,55,4.6)+dot(43.5,55,4.6)+dot(58,55,4.6)},
 dokumente:{b:p('M28 12H41A10 10 0 0 1 48.500 15L53 20H72A13 13 0 0 1 85 33V58A8 8 0 0 1 77 66H23A8 8 0 0 1 15 58V25A13 13 0 0 1 28 12Z'),f:p('M22 40H78A11 11 0 0 1 89 53L84.500 76A14 14 0 0 1 71 87H29A14 14 0 0 1 15.500 76L11 53A11 11 0 0 1 22 40Z'),t:bar(36,62,28)},
 einstellungen:{b:`<g stroke-width="10" stroke-linejoin="round" class="s">${p(gear)}</g>`,f:c(59,59,28),t:ln('M47 52H71M47 66H71',5.6)+dot(64,52,6.4)+dot(54,66,6.4)},
 freigabe:{b:c(43,43,33),f:c(64,64,25),t:ln('M43 25V43L31 50',6)+check(64,64,1.05,6.6)},
 geld:{b:c(60,38,28),f:c(40,60,29),t:euro(42,60,.78)},
 geraet:{b:rr(38,8,42,74,15),f:rr(18,32,44,58,15),t:bar(32,78,16,5)+ln('M31 52A13 13 0 0 1 49 52',5)+dot(40,61,4)},
 glocke:{b:p('M48 10A7 7 0 0 1 55 17V18A25 25 0 0 1 73 42V55L79 64A6 6 0 0 1 74 73H22A6 6 0 0 1 17 64L23 55V42A25 25 0 0 1 41 18V17A7 7 0 0 1 48 10ZM37 79H59A11 11 0 0 1 37 79Z'),f:c(67,60,23),t:dot(67,60,7.500)},
 home:{b:p('M43.500 13.500A10 10 0 0 1 56.500 13.500L86 38A8 8 0 0 1 81 52H19A8 8 0 0 1 14 38Z'),f:p('M22 40H78V74A15 15 0 0 1 63 89H37A15 15 0 0 1 22 74Z','class="soft"'),t:rr(41,60,18,29,9,'fill="#fff"')},
 kalender:{b:rr(14,14,64,60,18)+rr(28,7,8,16,4)+rr(56,7,8,16,4),f:rr(24,34,64,56,18),t:dot(42,55,5)+dot(57,55,5)+dot(72,55,5)+dot(42,71,5)+dot(57,71,5)},
 kontrolle:{b:p('M47 10.500L74 20A7 7 0 0 1 79 27V46C79 64 64 76 49 83A7 7 0 0 1 43 83C28 76 13 64 13 46V27A7 7 0 0 1 18 20L41 10.500A9 9 0 0 1 47 10.500Z'),f:c(64,62,25),t:check(64,62,1.05,6.600)},
 krank:{b:p('M39 12H55A8 8 0 0 1 63 20V33H76A8 8 0 0 1 84 41V55A8 8 0 0 1 76 63H63V76A8 8 0 0 1 55 84H39A8 8 0 0 1 31 76V63H18A8 8 0 0 1 10 55V41A8 8 0 0 1 18 33H31V20A8 8 0 0 1 39 12Z'),f:p('M67 28A11 11 0 0 1 78 39V60A18 18 0 1 1 56 60V39A11 11 0 0 1 67 28Z'),t:ln('M67 45V68',6)+dot(67,73,8)},
 objekte:{b:rr(40,9,44,80,13),f:rr(14,36,46,54,13),t:[0,1].map(i=>[0,1].map(j=>rr(25.500+i*14,48+j*14,8.500,8.500,3,'fill="#fff"')).join('')).join('')+rr(31,76,12,14,5,'fill="#fff"')+rr(64,24,8.500,8.500,3,'fill="#fff" opacity=".9"')+rr(64,39,8.500,8.500,3,'fill="#fff" opacity=".9"')+rr(50.500,20,8.500,8.500,3,'fill="#fff" opacity=".9"')},
 pokal:{b:p('M28 12H68A5 5 0 0 1 73 17V20H80A7 7 0 0 1 87 27C87 42 79 50 69 52A24 24 0 0 1 54 63V72H62A7 7 0 0 1 62 86H34A7 7 0 0 1 34 72H42V63A24 24 0 0 1 27 52C17 50 9 42 9 27A7 7 0 0 1 16 20H23V17A5 5 0 0 1 28 12Z'),f:c(64,60,23),t:p('M64 46.500L68 55.200L77.500 56.300L70.500 62.800L72.400 72.200L64 67.500L55.600 72.200L57.500 62.800L50.500 56.300L60 55.200Z','fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"')},
 preise:{b:p('M54 10H78A11 11 0 0 1 89 21V45A13 13 0 0 1 85 54L54 85A11 11 0 0 1 38 85L14 61A11 11 0 0 1 14 45L45 14A13 13 0 0 1 54 10Z','transform="translate(3 -3)"'),f:c(39,62,25),t:dot(74,23,6)+euro(41,62,.66)},
 putzmittel:{b:p('M36 40H56A12 12 0 0 1 66 52V76A14 14 0 0 1 52 90H38A14 14 0 0 1 24 76V54A14 14 0 0 1 36 40ZM36 10H62A11 11 0 0 1 73 21V24H62L58 36H36A6 6 0 0 1 30 30V16A6 6 0 0 1 36 10Z')+c(81,14,3.8)+c(81,27,3.8)+c(91,20.5,3.8),f:rr(36,46,48,40,15),t:p('M60 53.500C66 60.500 69 64.500 69 69A9 9 0 0 1 51 69C51 64.500 54 60.500 60 53.500Z','fill="#fff"')},
 rechnung:{b:p('M30 10H62A13 13 0 0 1 75 23V80A4 4 0 0 1 68.500 83L62 78L54.500 84A4 4 0 0 1 49.500 84L42 78L34.500 84A4 4 0 0 1 29.500 84L23.500 79A4 4 0 0 1 17 76V23A13 13 0 0 1 30 10Z'),f:c(65,60,24),t:bar(30,26,30)+bar(30,40,17)+euro(67,60,.64)},
 rundgang:{b:p('M46 8A31 31 0 0 1 77 39C77 57 62 70 51 83A7 7 0 0 1 41 83C30 70 15 57 15 39A31 31 0 0 1 46 8Z'),f:c(62,58,26),t:p('M62 45L70.500 70A1.500 1.500 0 0 1 68.500 71.800L62 68L55.500 71.800A1.500 1.500 0 0 1 53.500 70Z','fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"')},
 sanduhr:{b:rr(20,8,60,18,9)+rr(20,74,60,18,9),f:p('M29 20H71V30C71 41 60 45 57 50C60 55 71 59 71 70V80H29V70C29 59 40 55 43 50C40 45 29 41 29 30Z'),t:p('M39 32H61C59 38 53 41 50 45C47 41 41 38 39 32ZM50 58C54 62 60 65 61 72H39C40 65 46 62 50 58Z','fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"')},
 schluessel:{b:p('M62 9A25 25 0 1 1 51.500 56.500L45 63V70A5 5 0 0 1 40 75H34V81A5 5 0 0 1 29 86L16 88A6 6 0 0 1 9 81L10 72A8 8 0 0 1 12 67L39 41A25 25 0 0 1 62 9Z'),f:c(60,60,24),t:dot(67,27,7)+check(60,60,1,6.400)},
 team:{b:c(64,27,16)+p('M64 48A26 26 0 0 1 90 74V76A6 6 0 0 1 84 82H50A12 12 0 0 1 38 70A26 26 0 0 1 64 48Z'),f:c(36,37,16)+p('M36 57A27 27 0 0 1 63 84A6 6 0 0 1 57 90H15A6 6 0 0 1 9 84A27 27 0 0 1 36 57Z'),t:''},
 uhr:{b:c(56,42,32),f:c(43,57,33),t:ln('M43 38V57L55 65',6.600)},
 vertrag:{b:rr(34,9,50,64,16),f:p('M30 26H56L73 43V73A17 17 0 0 1 56 90H30A17 17 0 0 1 13 73V43A17 17 0 0 1 30 26Z'),t:bar(27,46,22)+ln('M27 72C32 60 36 60 36 68S43 74 46 67S52 66 58 69',5.200)},
 wischmop:{b:p('M74 9A7 7 0 0 1 86 16L63 55L51 48Z')+rr(26,42,44,20,10,'transform="rotate(30 48 52)"'),f:p('M22 46L66 71.500L58 86A8 8 0 0 1 48 89.500L12 69A8 8 0 0 1 10 58Z','stroke-linejoin="round"'),t:ln('M28 62L24 69M39 68.500L35 75.500M50 75L46 82',5)},
 wunsch:{b:p('M50 8A31 31 0 0 1 68 64.500C66 66.500 65 69 65 72H35C35 69 34 66.500 32 64.500A31 31 0 0 1 50 8Z'),f:rr(31,62,38,28,12),t:ln('M50 58V42M41 34L50 42L59 34',5.600)+bar(41,73,18,5.600)},
 zauber:{b:p('M58 8C61 27 70 36 89 39C70 42 61 51 58 70C55 51 46 42 27 39C46 36 55 27 58 8Z','stroke-linejoin="round" class="s" stroke-width="6"'),f:c(34,64,24),t:p('M34 49C35.500 59 39 62.500 49 64C39 65.500 35.500 69 34 79C32.500 69 29 65.500 19 64C29 62.500 32.500 59 34 49Z','fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"')},
};
export function svg(name,size,dark){const i=ICONS[name],u=name+(dark?'d':'l');
 const stops=dark?['#2F6BFF','#1F8BFF','#35D6F5']:['#00145C','#0057D6','#00BDE8'];
 const glas=dark?['rgba(190,220,255,.42)','rgba(120,180,255,.22)']:['rgba(140,190,255,.62)','rgba(90,170,245,.42)'];
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="2 1 96 96"><defs>
 <linearGradient id="g${u}" gradientUnits="userSpaceOnUse" x1="16" y1="10" x2="84" y2="90"><stop offset="0" stop-color="${stops[0]}"/><stop offset=".5" stop-color="${stops[1]}"/><stop offset="1" stop-color="${stops[2]}"/></linearGradient>
 <linearGradient id="h${u}" gradientUnits="userSpaceOnUse" x1="20" y1="28" x2="76" y2="92"><stop offset="0" stop-color="${glas[0]}"/><stop offset="1" stop-color="${glas[1]}"/></linearGradient>
 <linearGradient id="k${u}" gradientUnits="userSpaceOnUse" x1="20" y1="26" x2="70" y2="92"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity=".55"/></linearGradient>
 <filter id="b${u}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="5.2"/></filter>
 <clipPath id="c${u}">${i.f.replace(/class="[^"]*"/g,'')}</clipPath></defs>
 <style>.s${u} .s,.s${u} .s *{stroke:url(#g${u})}</style>
 <g class="s${u}" fill="url(#g${u})">${i.b}</g>
 <g clip-path="url(#c${u})"><rect width="100" height="100" fill="${dark?'#16307a':'#cfe3ff'}" opacity="${dark?.75:.82}"/><g class="s${u}" fill="url(#g${u})" filter="url(#b${u})" opacity=".92">${i.b}</g><rect width="100" height="100" fill="url(#h${u})"/></g>
 <g fill="none" stroke="url(#k${u})" stroke-width="1.5">${i.f}</g>
 ${i.t}</svg>`}
