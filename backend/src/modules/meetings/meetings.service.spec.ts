import { GoneException } from '@nestjs/common';
import { TokenVerifier } from 'livekit-server-sdk';
import { DataSource } from 'typeorm';
import { AppConfig } from '../../config/app-config.service';
import { MeetingsService } from './meetings.service';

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
