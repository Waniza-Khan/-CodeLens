const { logger } = require('../utils/logger');

// Intentionally tangled function used to demonstrate the complexity check.
function price(item, user, region, coupon, season) {
  let p = item.base;
  if (user.vip && region === 'EU') { p *= 0.9; } else if (user.vip || coupon) { p *= 0.95; }
  if (season === 'winter') { if (item.cat === 'coat') p *= 0.8; else if (item.cat === 'boots') p *= 0.85; else p *= 0.97; }
  else if (season === 'summer') { if (item.cat === 'shirt') p *= 0.8; else if (item.cat === 'shorts') p *= 0.82; else p *= 0.98; }
  switch (region) { case 'US': p *= 1.07; break; case 'EU': p *= 1.2; break; case 'PK': p *= 1.17; break; case 'UK': p *= 1.2; break; default: p *= 1.0; }
  for (const t of item.tags || []) { if (t === 'sale' && !coupon) p *= 0.9; else if (t === 'new' || t === 'hot') p *= 1.02; }
  if (coupon && coupon.pct > 0 && coupon.pct < 50 && !coupon.expired) p *= 1 - coupon.pct / 100;
  try { if (p < 0) throw new Error('neg'); } catch (e) { logger(e.message); p = 0; }
  return p > 10000 ? 10000 : p;
}

function priceFor(item) {
  return price(item, {}, 'US', null, 'summer');
}

module.exports = { price, priceFor };
