/* AROMAKER Atelier figures: sculpted, satin-skinned people in a tight luxury palette
   (ivory, champagne, black, burgundy, sage, dusk lavender, navy, camel). */
const coat = (c, belt) => ({ coat: [c, 'wool'], coat_skirt: [c, 'wool'], coat_placket: [c, 'wool'], coat_buttons: ['#c9a45c', 'metal'], coat_collar: [c, 'wool'], coat_belt: belt ? [belt, 'leather'] : [c, 'wool'] });
const GOLD = ['#c9a45c', 'metal'];
export const LOOKS = {
  // Clara, the AROMAKER ambassador
  clara_business: { kit: 'f', height: 1.76, skin: 'porcelain', hair: 'hair_long01', hairTint: '#2b1b14', wear: { jacket: ['#f1ebe0', 'wool'], jacket_trim: ['#121114', 'wool'], jacket_buttons: GOLD, skirt_pencil: ['#121114', 'wool'], shoes_flat: ['#121114', 'leather', .3] } },
  clara_evening: { kit: 'f', height: 1.76, skin: 'porcelain', hair: 'hair_long01', hairTint: '#22150f', wear: { bodice: ['#0e0d10', 'satin'], gown: ['#0e0d10', 'satin'], shoes_flat: ['#0e0d10', 'leather', .25] } },
  clara_smart: { kit: 'f', height: 1.76, skin: 'porcelain', hair: 'hair_long01', hairTint: '#2b1b14', wear: { top_knit: ['#f1ebe0', 'cotton'], ...coat('#141316', '#c9a45c'), trousers: ['#141316', 'wool'], shoes_boot: ['#141316', 'leather', .3] } },
  // women about town
  w_trench: { kit: 'f', height: 1.7, skin: 'ivory', hair: 'hair_bob02', hairTint: '#3b2618', wear: { top_knit: ['#efe6d8', 'cotton'], ...coat('#c2a27a', '#6e5236'), trousers: ['#2a2a30', 'wool'], shoes_boot: ['#3a2618', 'leather'] } },
  w_navy: { kit: 'f', height: 1.71, skin: 'sand', hair: 'hair_ponytail01', hairTint: '#140e0b', wear: { jacket: ['#1d2742', 'wool'], jacket_buttons: GOLD, trousers: ['#e9e1d3', 'wool'], shoes_flat: ['#121114', 'leather'] } },
  w_black: { kit: 'f', height: 1.73, skin: 'honey', hair: 'hair_long01', hairTint: '#1a120e', wear: { top_shell: ['#111013', 'silk'], skirt_pencil: ['#111013', 'wool'], shoes_flat: ['#111013', 'leather'] } },
  w_sage: { kit: 'f', height: 1.68, skin: 'porcelain', hair: 'hair_bob02', hairTint: '#a07b52', wear: { top_knit: ['#9aa58c', 'cotton'], trousers: ['#efe8dc', 'wool'], shoes_boot: ['#5a4030', 'leather'] } },
  w_lavender: { kit: 'f', height: 1.69, skin: 'sand', hair: 'hair_ponytail01', hairTint: '#1b1210', wear: { ...coat('#b7a7c6'), trousers: ['#2a2733', 'wool'], shoes_flat: ['#2a2733', 'leather'] } },
  w_wine: { kit: 'f', height: 1.67, skin: 'cocoa', hair: 'hair_braid01', hairTint: '#120c0a', wear: { top_knit: ['#5a1a26', 'cotton'], skirt_pencil: ['#c9b08a', 'wool'], shoes_boot: ['#2a1d16', 'leather'] } },
  w_gown: { kit: 'f', height: 1.72, skin: 'ebony', hair: 'hair_ponytail01', hairTint: '#0e0a08', wear: { bodice: ['#c9a45c', 'satin'], gown: ['#c9a45c', 'satin'], shoes_flat: ['#121114', 'leather'] } },
  w_ivory: { kit: 'f', height: 1.7, skin: 'honey', hair: 'hair_long01', hairTint: '#3a261a', wear: { top_shell: ['#f3ede2', 'silk'], trousers: ['#cdb894', 'wool'], shoes_flat: ['#c4a984', 'leather'] } },
  // men about town
  m_navy: { kit: 'm', height: 1.83, skin: 'ivory', hair: 'hair_short02', hairTint: '#2e2018', wear: { suit: ['#1d2742', 'suit'], shoes_oxford: ['#2a1c14', 'leather', .3] } },
  m_charcoal: { kit: 'm', height: 1.81, skin: 'sand', hair: 'hair_short04', hairTint: '#120d0a', wear: { suit: ['#36373c', 'suit'], shoes_oxford: ['#121114', 'leather', .3] } },
  m_black: { kit: 'm', height: 1.85, skin: 'ebony', hair: 'hair_afro01', hairTint: '#0d0a08', wear: { suit: ['#0f0f11', 'suit'], shoes_oxford: ['#0c0b0b', 'leather', .25] } },
  m_camel: { kit: 'm', height: 1.82, skin: 'porcelain', hair: 'hair_short04', hairTint: '#6b4a30', wear: { suit: ['#8a6e4b', 'suit'], shoes_oxford: ['#3a2618', 'leather'] } },
  m_knit: { kit: 'm', height: 1.79, skin: 'honey', hair: 'hair_short02', hairTint: '#1a120e', wear: { top_knit: ['#1d2742', 'cotton'], trousers: ['#d8ccb4', 'cotton'], shoes_oxford: ['#5a3d28', 'leather'] } },
  m_coat_grey: { kit: 'm', height: 1.84, skin: 'cocoa', hair: 'hair_short02', hairTint: '#0e0a08', wear: { suit: ['#4e5056', 'suit'], shoes_oxford: ['#121114', 'leather'] } },
  m_tweed: { kit: 'm', height: 1.8, skin: 'ivory', hair: 'hair_short04', hairTint: '#8a6a4a', wear: { suit: ['#5c2a32', 'suit'], shoes_oxford: ['#4a3020', 'leather'] } },
};
