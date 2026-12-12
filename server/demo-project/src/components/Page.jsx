import React from 'react';
import { logger } from '../utils/logger';

export const render = (name) => {
  logger('render');
  return <h1>{name}</h1>;
};
