/* AROMAKER Petits wardrobe: designer-toy people. Skin tones, sculpted hair and tailoring in the
   house palette (ivory, black, champagne gold, burgundy, sage, dusk lavender, navy, camel). */
const SK = { porcelain: '#f3dccb', ivory: '#ebcbb2', sand: '#dcae8a', honey: '#c08a62', cocoa: '#8a5a40', ebony: '#5a3a2a' };
const G = '#c9a45c';
const f = (skin, hair, outfit, more = {}) => ({ sex: 'f', skin: SK[skin], hair, outfit, height: 1.3, ...more });
const m = (skin, hair, outfit, more = {}) => ({ sex: 'm', skin: SK[skin], hair, outfit, height: 1.36, ...more });
export const LOOKS = {
  // Clara, the AROMAKER ambassador: long espresso hair, three signature looks
  clara_business: f('porcelain', { style: 'long', color: '#3a2418' }, { type: 'suit', top: '#f2ece1', shirt: '#151417', tie: '#151417', accent: G, skirtBelow: '#151417', shoes: '#151417' }, { height: 1.34, lips: '#b4505a' }),
  clara_evening: f('porcelain', { style: 'bun', color: '#2e1c13' }, { type: 'gown', top: '#121114', gloss: .18, shoes: '#121114', belt: G }, { height: 1.34, lips: '#a4303c' }),
  clara_smart: f('porcelain', { style: 'long', color: '#3a2418' }, { type: 'coat', top: '#151417', accent: G, belt: G, legs: '#151417', shoes: '#151417', len: .2 }, { height: 1.34, lips: '#b4505a', bag: '#efe7da' }),
  // women about town
  w_trench: f('ivory', { style: 'bob', color: '#5a3a24', fringe: 'blunt' }, { type: 'coat', top: '#c7a57a', belt: '#6e5236', legs: '#2a2a30', shoes: '#4a3020', accent: '#6e5236' }, { bag: '#6e1f2b' }),
  w_navy: f('sand', { style: 'bun', color: '#1a120e' }, { type: 'suit', top: '#1d2742', shirt: '#f4f1ea', tie: '#1d2742', accent: G, legs: '#efe8dc', shoes: '#151417' }, { bag: '#151417', bagType: 'shopper' }),
  w_black: f('honey', { style: 'wave', color: '#1e140f' }, { type: 'dress', top: '#121114', len: .14, shoes: '#121114', belt: G }, { bag: G }),
  w_sage: f('porcelain', { style: 'pony', color: '#b08458' }, { type: 'knit', top: '#9fab90', legs: '#efe8dc', shoes: '#5a4030', heels: false }, { bag: '#efe7da', bagType: 'shopper' }),
  w_lavender: f('sand', { style: 'bob', color: '#20150f' }, { type: 'coat', top: '#b9a9c9', accent: G, legs: '#2c2935', shoes: '#2c2935' }, { hat: '#2c2935' }),
  w_wine: f('cocoa', { style: 'curly', color: '#1a110c' }, { type: 'knit', top: '#6a1f2c', legs: '#c9b08a', shoes: '#2a1d16', scarf: '#c9a45c' }),
  w_gown: f('ebony', { style: 'bun', color: '#120c09' }, { type: 'gown', top: '#c9a45c', gloss: .22, shoes: '#121114' }, { lips: '#8a2a34' }),
  w_ivory: f('honey', { style: 'long', color: '#4a2e1e' }, { type: 'dress', top: '#f4eee3', len: .16, shoes: '#c9a983', belt: G }, { bag: '#151417' }),
  // men about town
  m_navy: m('ivory', { style: 'short', color: '#3a2618' }, { type: 'suit', top: '#1d2742', tie: '#6a1f2c', legs: '#1d2742', shoes: '#2a1c14', accent: G }),
  m_charcoal: m('sand', { style: 'short', color: '#140e0b', fringe: 'quiff' }, { type: 'suit', top: '#3a3b40', tie: G, legs: '#3a3b40', shoes: '#121114', accent: G }, { bag: '#151417', bagType: 'shopper' }),
  m_black: m('ebony', { style: 'curly', color: '#0f0b09' }, { type: 'suit', top: '#121114', tie: '#121114', legs: '#121114', shoes: '#0c0b0b', accent: G }),
  m_camel: m('porcelain', { style: 'short', color: '#7a5434', fringe: 'quiff' }, { type: 'coat', top: '#a8865c', accent: '#3a2618', legs: '#2c2c32', shoes: '#3a2618', scarf: '#6a1f2c', len: .16 }),
  m_knit: m('honey', { style: 'crop', color: '#1a120e' }, { type: 'knit', top: '#1d2742', legs: '#d8ccb4', shoes: '#5a3d28' }),
  m_coat_grey: m('cocoa', { style: 'crop', color: '#0e0a08' }, { type: 'coat', top: '#55575e', accent: G, legs: '#1d1d22', shoes: '#121114', len: .16 }, { hat: '#1d1d22' }),
  m_tweed: m('ivory', { style: 'short', color: '#8a6a4a' }, { type: 'suit', top: '#5c2a32', tie: G, legs: '#5c2a32', shoes: '#4a3020', accent: G }),
};
