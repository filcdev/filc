import { describe, expect, test } from 'bun:test';

import { healthContract, pingContract } from './contract';
import { healthModule } from './manifest';

describe('health module manifest and contract', () => {
  test('declares both the health and ping route keys', () => {
    expect(healthModule.id).toBe('health');
    expect(healthModule.required).toBe(true);
    expect(healthModule.routeKeys).toEqual(['health', 'ping']);
  });

  test('keeps the readiness and ping diagnostics routes', () => {
    expect(healthContract.health['~orpc'].route).toMatchObject({
      method: 'GET',
      operationId: 'getHealth',
      path: '/health',
      tags: ['Health'],
    });
    expect(pingContract.ping['~orpc'].route).toMatchObject({
      method: 'GET',
      operationId: 'getPing',
      path: '/ping',
      tags: ['Ping'],
    });
    expect(pingContract.time['~orpc'].route).toMatchObject({
      method: 'GET',
      operationId: 'getPingTime',
      path: '/ping/time',
      tags: ['Ping'],
    });
    expect(pingContract.uptime['~orpc'].route).toMatchObject({
      method: 'GET',
      operationId: 'getPingUptime',
      path: '/ping/uptime',
      tags: ['Ping'],
    });
  });
});
