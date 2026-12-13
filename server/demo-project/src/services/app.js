import { getUser } from './userService';
import { addToCart } from './cartService';
import { formatName } from '../utils/format';
import { logger } from '../utils/logger';
import { render } from '../components/Page';

export function startApp() {
  logger('start');
  const user = getUser(1);
  addToCart(user, { id: 7, price: 12 });
  render(formatName(user));
}
