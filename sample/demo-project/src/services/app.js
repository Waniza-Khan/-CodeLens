import { getUser } from './userService';
import { formatName } from '../utils/format';
import { logger } from '../utils/logger';
import { render } from '../components/Page';
export function startApp() { logger('start'); render(formatName(getUser(1))); }
