import { orders } from './orderService';
import { logger } from '../utils/logger';

export function getUser(id) {
  logger('user ' + id);
  return { id, name: 'ada', orders: orders(id) };
}

export function userExists(id) {
  return id > 0;
}
