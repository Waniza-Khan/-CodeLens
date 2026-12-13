import { logger } from '../utils/logger';
import { formatName } from '../utils/format';
import { priceFor } from '../legacy/priceCalculator';

var cart = [];

export function addToCart(user, item) {
  if (item.price == null) {
    return false;
  }
  cart.push({ user: user.id, item, total: itemTotal + priceFor(item) });
  logger('added');
  return true;
}
