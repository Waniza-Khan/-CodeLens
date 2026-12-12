export const SEV_RANK = { error: 0, warning: 1, info: 2 };
export const SEV_LABEL = { error: 'Error', warning: 'Warning', info: 'Tip' };

export function worstSeverity(list) {
  if (!list || !list.length) return null;
  return list.reduce((w, i) => (SEV_RANK[i.severity] < SEV_RANK[w] ? i.severity : w), 'info');
}

export function groupByFile(issues) {
  const map = new Map();
  for (const i of issues) {
    if (!map.has(i.file)) map.set(i.file, []);
    map.get(i.file).push(i);
  }
  return map;
}

export function groupByLine(issues) {
  const map = {};
  for (const i of issues) (map[i.line] = map[i.line] || []).push(i);
  return map;
}

export function healthTone(score) {
  if (score >= 80) return { key: 'good', label: 'Healthy' };
  if (score >= 50) return { key: 'mid', label: 'Needs work' };
  return { key: 'bad', label: 'At risk' };
}

export const SAMPLE_BROKEN = `import { saveOrder } from './orders';
import { formatPrice } from './format';

var taxRate = 0.17;

function checkout(cart, coupon) {
  let total = 0;
  for (let i = 0; i < cart.length; i++) {
    if (cart[i].price == null) continue;
    total += cart[i].price * quantity;
  }
  if (coupon) {
    total = total - coupon.amount;
  }
  console.log(total);
  return saveOrder(total + total * taxRate);
}
`;

export function extOf(path) {
  const m = /\.([a-z0-9]+)$/i.exec(path);
  return m ? m[1].toLowerCase() : '';
}
export const isJsPath = (p) => ['js', 'jsx', 'mjs', 'cjs'].includes(extOf(p));

export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
