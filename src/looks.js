/* Wardrobe: every person is a kit (f / m) + garments + colours. Colours are real fabric shades. */
const coat = (c, belt, collar) => ({ coat: [c, 'wool'], coat_skirt: [c, 'wool'], coat_placket: [c, 'wool'], coat_buttons: ['#111', 'own'], coat_collar: [collar || c, 'wool'], coat_belt: belt ? [belt, 'leather'] : [c, 'wool'] });
export const LOOKS = {
  // Clara, the AROMAKER ambassador: her three looks
  clara_business: { kit: 'f', height: 1.74, hair: 'long01', hairTint: '#5a3a26', wear: { jacket: ['#ece3d1', 'wool'], jacket_trim: ['#1d1c22', 'wool'], jacket_collar: ['#1d1c22', 'wool'], jacket_buttons: ['#c9a45c', 'own'], skirt_pencil: ['#d3c3a6', 'wool'], shoes_flat: ['#d9c3a8', 'leather', .35] } },
  clara_evening: { kit: 'f', height: 1.74, hair: 'long01', hairTint: '#4a2e1e', wear: { bodice: ['#141215', 'satin', .42], gown: ['#141215', 'satin', .42], shoes_flat: ['#121012', 'leather', .25] } },
  clara_smart: { kit: 'f', height: 1.74, hair: 'long01', hairTint: '#5a3a26', wear: { top_knit: ['#0e0e10', 'cotton'], ...coat('#1a1a1d', '#0c0c0d'), trousers: ['#18181b', 'wool'], shoes_boot: ['#1c1a19', 'leather', .35] } },
  // women about town
  w_trench: { kit: 'f', height: 1.68, hair: 'bob02', hairTint: '#3b2a20', wear: { top_knit: ['#efe9df', 'cotton'], ...coat('#b49a72', '#8e7552'), trousers: ['#26304a', 'wool'], shoes_boot: ['#5a3d28', 'leather'] } },
  w_navy: { kit: 'f', height: 1.7, hair: 'ponytail01', hairTint: '#2a1d16', skin: 'asian', wear: { jacket: ['#1f2a44', 'wool'], jacket_buttons: ['#c9a45c', 'own'], trousers: ['#3a3b40', 'wool'], shoes_flat: ['#121012', 'leather'] } },
  w_black: { kit: 'f', height: 1.72, hair: 'long01', hairTint: '#b89a6a', wear: { top_shell: ['#111113', 'silk'], skirt_pencil: ['#111113', 'wool'], shoes_flat: ['#121012', 'leather'] } },
  w_knit: { kit: 'f', height: 1.66, hair: 'braid01', hairTint: '#6b4a32', wear: { top_knit: ['#cbb89a', 'cotton'], trousers: ['#2e2e33', 'wool'], shoes_boot: ['#3a2a20', 'leather'] } },
  w_grey: { kit: 'f', height: 1.69, hair: 'bob02', hairTint: '#1b1512', skin: 'asian', wear: { top_knit: ['#2b2b2e', 'cotton'], ...coat('#6d6b6a'), trousers: ['#202024', 'wool'], shoes_flat: ['#121012', 'leather'] } },
  w_wine: { kit: 'f', height: 1.67, hair: 'ponytail01', hairTint: '#4a2f22', skin: 'deep', wear: { top_knit: ['#5b1f2a', 'cotton'], skirt_pencil: ['#b08d63', 'wool'], shoes_boot: ['#2a1d16', 'leather'] } },
  w_gown: { kit: 'f', height: 1.7, hair: 'long01', hairTint: '#2a1d16', wear: { bodice: ['#0f3b2e', 'satin', .42], gown: ['#0f3b2e', 'satin', .42], shoes_flat: ['#121012', 'leather'] } },
  w_ivory: { kit: 'f', height: 1.68, hair: 'bob02', hairTint: '#8a6a4a', wear: { top_shell: ['#efe8dc', 'silk'], trousers: ['#cdbfa6', 'wool'], shoes_flat: ['#c9b49a', 'leather'] } },

  // men about town
  m_navy: { kit: 'm', height: 1.82, hair: 'short02', hairTint: '#3a2a20', wear: { suit: ['#1c2640', 'suit'], shoes_oxford: ['#2a1c14', 'leather', .3] } },
  m_charcoal: { kit: 'm', height: 1.8, hair: 'short04', hairTint: '#1e1814', skin: 'asian', wear: { suit: ['#35363a', 'suit'], shoes_oxford: ['#121012', 'leather', .3] } },
  m_black: { kit: 'm', height: 1.84, hair: 'short01', hairTint: '#141110', skin: 'deep', wear: { suit: ['#0f0f11', 'suit'], shoes_oxford: ['#0c0b0b', 'leather', .25] } },
  m_camel: { kit: 'm', height: 1.81, hair: 'short02', hairTint: '#6b4a30', wear: { suit: ['#7d6446', 'suit'], shoes_oxford: ['#3a2618', 'leather'] } },
  m_knit: { kit: 'm', height: 1.78, hair: 'short04', hairTint: '#2a1d16', wear: { top_knit: ['#1f2b45', 'cotton'], trousers: ['#c8b89a', 'cotton'], shoes_oxford: ['#5a3d28', 'leather'] } },
  m_coat_grey: { kit: 'm', height: 1.83, hair: 'afro01', hairTint: '#120e0c', skin: 'deep', wear: { suit: ['#4e5056', 'suit'], shoes_oxford: ['#121012', 'leather'] } },
  m_tweed: { kit: 'm', height: 1.79, hair: 'short01', hairTint: '#8a6a4a', wear: { suit: ['#6a5a44', 'suit'], shoes_oxford: ['#4a3020', 'leather'] } },
};
