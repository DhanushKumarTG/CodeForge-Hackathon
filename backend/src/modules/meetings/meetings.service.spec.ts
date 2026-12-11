import { ForbiddenException, GoneException } from '@nestjs/common';
import { TokenVerifier } from 'livekit-server-sdk';
import { DataSource } from 'typeorm';
import { AppConfig } from '../../config/app-config.service';
import { MeetingsService, roomMetadata } from './meetings.service';

const API_KEY = 'meeting-test-key';
const API_SECRET = 'meeting-test-secret';
const ROOM_NAME = 'project_test_room';

const config = {
  get: (key: string) =>
    ({
      LIVEKIT_URL: 'wss://test.livekit.cloud',
      LIVEKIT_API_KEY: API_KEY,
      LIVEKIT_API_SECRET: API_SECRET,
    })[key],
} as AppConfig;

describe('MeetingsService.join', () => {
  it('returns the product URL with public meeting details', async () => {
    const ds = {
      query: jest.fn().mockResolvedValueOnce([
        {
          id: 'meeting-id',
          product_name: 'Demo',
          product_url: 'https://demo.example',
          status: 'created',
          created_at: new Date('2026-12-10T12:00:00Z'),
        },
      ]),
    } as unknown as DataSource;
    const service = new MeetingsService(ds, config);

    await expect(service.details('meeting-link-token')).resolves.toMatchObject({
      productName: 'Demo',
      productUrl: 'https://demo.example',
    });
  });

  it('includes the room in the participant token returned from an UPDATE ... RETURNING result', async () => {
    const ds = {
      query: jest
        .fn()
        .mockResolvedValueOnce([{ id: 'meeting-id', room_name: ROOM_NAME }])
        .mockResolvedValueOnce([[{ room_name: ROOM_NAME }], 1]),
    } as unknown as DataSource;
    const service = new MeetingsService(ds, config);

    const result = await service.join('meeting-link-token', 'Guest');
    const claims = await new TokenVerifier(API_KEY, API_SECRET).verify(
      result.token,
    );

    expect(claims.video?.room).toBe(ROOM_NAME);
  });

  it('rejects ended meetings when UPDATE ... RETURNING returns no rows', async () => {
    const ds = {
      query: jest
        .fn()
        .mockResolvedValueOnce([{ id: 'meeting-id', room_name: ROOM_NAME }])
        .mockResolvedValueOnce([[], 0]),
    } as unknown as DataSource;
    const service = new MeetingsService(ds, config);

    await expect(
      service.join('meeting-link-token', 'Guest'),
    ).rejects.toBeInstanceOf(GoneException);
  });
});

describe('roomMetadata', () => {
  it('passes the product facts the voice agent reads, without internal fields', () => {
    const meta = JSON.parse(
      roomMetadata({
        name: 'TaskNest',
        url: 'https://tasknest.example',
        product_map: {
          features: [{ name: 'Approvals', purpose: 'Sign off tasks', keywords: ['approve'], screen: 'approvals' }],
          workflows: [{ name: 'Create a task', steps: ['Open board', 'Add task'] }],
        },
      }),
    );
    expect(meta).toEqual({
      product: 'TaskNest',
      url: 'https://tasknest.example',
      features: [{ name: 'Approvals', purpose: 'Sign off tasks' }],
      workflows: [{ name: 'Create a task', steps: ['Open board', 'Add task'] }],
      vocabulary: [],
      avoid: [],
    });
  });

  it('works for a product that has not been learned yet', () => {
    expect(JSON.parse(roomMetadata({ name: 'New', url: 'https://new.example', product_map: null })).features).toEqual([]);
  });
});

describe('MeetingsService.createFromWebsite', () => {
  it('rejects origins outside the product allowlist and app origin', async () => {
    const ds = {
      query: jest.fn().mockResolvedValueOnce([
        {
          id: 'product-id',
          name: 'Demo',
          url: 'https://demo.example',
          product_map: null,
          entity_id: 'entity-id',
          allowed_domains: [],
        },
      ]),
    } as unknown as DataSource;
    const appCfg = {
      corsOrigins: ['https://app.metamate.example'],
      get: (key: string) =>
        ({
          PUBLIC_APP_URL: 'https://app.metamate.example',
        })[key],
    } as AppConfig;
    const service = new MeetingsService(ds, appCfg);

    await expect(
      service.createFromWebsite('product-id', 'https://untrusted.example'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('accepts requests from the configured app origin so the single demo link works for visitors', async () => {
    const ds = {
      query: jest.fn().mockResolvedValueOnce([
        {
          id: 'product-id',
          name: 'Demo',
          url: 'https://demo.example',
          product_map: null,
          entity_id: 'entity-id',
          allowed_domains: [],
        },
      ]),
    } as unknown as DataSource;
    const appCfg = {
      corsOrigins: ['https://app.metamate.example'],
      get: (key: string) =>
        ({
          PUBLIC_APP_URL: 'https://app.metamate.example',
        })[key],
    } as AppConfig;
    const service = new MeetingsService(ds, appCfg);
    const createSessionSpy = jest
      .spyOn(service as unknown as { createSession: (...args: unknown[]) => Promise<unknown> }, 'createSession')
      .mockResolvedValueOnce({ id: 'session-1', joinUrl: 'https://app.metamate.example/meeting/tok' });

    await expect(
      service.createFromWebsite('product-id', 'https://app.metamate.example'),
    ).resolves.toEqual({ id: 'session-1', joinUrl: 'https://app.metamate.example/meeting/tok' });
    expect(createSessionSpy).toHaveBeenCalledTimes(1);
  });
});
