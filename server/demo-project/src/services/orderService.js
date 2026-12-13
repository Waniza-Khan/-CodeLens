import { userExists } from './userService';
import { logger } from '../utils/logger';

export function orders(userId) {
  logger('orders');
  return userExists(userId) ? [1, 2, 3] : [];
}
