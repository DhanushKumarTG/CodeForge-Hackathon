import {
  GoneException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { createHash } from 'node:crypto';
import { DataSource } from 'typeorm';
import { decryptSecret, encryptSecret, randomToken } from '../../common/crypto';
import { returned } from '../../common/db';
import { AuthUser } from '../../common/decorators';
import { browserOriginHost, productAllowsOrigin } from '../../common/origin';
import { AppConfig } from '../../config/app-config.service';
import type { ProductMap } from '../../database/entities';

type Row = Record<string, any>;

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

/** What the voice agent needs about the product, kept small: room metadata has a size limit. */
export const roomMetadata = (product: Row) => {
  const map = (product.product_map ?? {}) as ProductMap;
  return JSON.stringify({
    product: product.name,
    url: product.url,
    features: (map.features ?? []).slice(0, 30).map(({ name, purpose }) => ({ name, purpose })),
    workflows: (map.workflows ?? []).slice(0, 10),
    vocabulary: map.vocabulary ?? [],
    avoid: map.avoid ?? [],
  });
};

@Injectable()
export class MeetingsService {
  private readonly logger = new Logger(MeetingsService.name);
  private rooms?: RoomServiceClient;

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly cfg: AppConfig,
  ) {}

  /**
   * A LiveKit Cloud project can have a voice agent deployed that joins every new room by itself (its identity
   * starts with "agent-"). It knows nothing about the product and speaks in its own voice, so it would talk over
   * MetaMate. MetaMate is the only presenter, so any such agent is removed from the room. Best effort: the
   * browser also ignores agent participants, so a miss here only costs an idle connection.
   */
  private async removeForeignAgents(rooms: RoomServiceClient, roomName: string): Promise<void> {
    const AGENT_KIND = 4; // ParticipantInfo.Kind.AGENT
    try {
      for (const p of await rooms.listParticipants(roomName)) {
        if (p.kind === AGENT_KIND || p.identity.startsWith('agent-')) {
          await rooms.removeParticipant(roomName, p.identity);
        }
      }
    } catch {
      /* the room may already be gone, or LiveKit is briefly unreachable */
    }
  }

  private roomService(): RoomServiceClient {
    const url = this.cfg.get('LIVEKIT_URL');
    const apiKey = this.cfg.get('LIVEKIT_API_KEY');
    const apiSecret = this.cfg.get('LIVEKIT_API_SECRET');
    if (!url || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException(
        'LiveKit is not configured on this server',
      );
    }
    if (!this.rooms) {
      const host = new URL(url);
      host.protocol =
        host.protocol === 'wss:'
          ? 'https:'
          : host.protocol === 'ws:'
            ? 'http:'
            : host.protocol;
      this.rooms = new RoomServiceClient(
        host.toString().replace(/\/$/, ''),
        apiKey,
        apiSecret,
      );
    }
    return this.rooms;
  }

  private async product(entityId: string, productId: string): Promise<Row> {
    const rows: Row[] = await this.ds.query(
      'select id, name, url, product_map from products where id = $1 and entity_id = $2',
      [productId, entityId],
    );
    if (!rows[0]) throw new NotFoundException('Project not found');
    return rows[0];
  }

  private link(token: string): string {
    return new URL(
      `/meeting/${token}`,
      this.cfg.get('PUBLIC_APP_URL'),
    ).toString();
  }

  async list(entityId: string, productId: string) {
    await this.product(entityId, productId);
    const rows: Row[] = await this.ds.query(
      `select id, token_enc, status, created_at, started_at, ended_at
       from meeting_sessions where product_id = $1 and entity_id = $2
       order by created_at desc`,
      [productId, entityId],
    );
    return rows.map((row) => ({
      id: row.id as string,
      status: row.status as 'created' | 'active' | 'ended',
      createdAt: new Date(row.created_at).toISOString(),
      startedAt: row.started_at ? new Date(row.started_at).toISOString() : null,
      endedAt: row.ended_at ? new Date(row.ended_at).toISOString() : null,
      joinUrl: this.link(
        decryptSecret(row.token_enc as string, this.cfg.get('SECRETS_KEY')),
      ),
    }));
  }

  async create(actor: AuthUser, productId: string) {
    const product = await this.product(actor.entityId, productId);
    return this.createSession(actor.entityId, productId, actor.id, product);
  }

  /** A meeting room for a request the prospect just made on the demo form. The request has already been checked. */
  async createForRequest(productId: string, callId: string) {
    const rows: Row[] = await this.ds.query('select id, name, url, entity_id from products where id = $1', [productId]);
    const product = rows[0];
    if (!product) throw new NotFoundException('Project not found');
    const session = await this.createSession(product.entity_id as string, productId, null, product);
    // Link the room to the call, so a teammate brought in later can be sent into the same room.
    await this.ds.query('update meeting_sessions set call_id = $1 where id = $2', [callId, session.id]);
    return session;
  }

  private isAppOrigin(origin: string | undefined): boolean {
    if (!origin) return false;
    if ((this.cfg.corsOrigins ?? []).includes(origin)) return true;
    const publicAppUrl = this.cfg.get('PUBLIC_APP_URL');
    if (!publicAppUrl) return false;
    try {
      return new URL(publicAppUrl).origin === origin;
    } catch {
      return false;
    }
  }

  async createFromWebsite(productId: string, origin: string | undefined) {
    const host = browserOriginHost(origin);
    if (!host)
      throw new ForbiddenException('A valid website origin is required');

    const rows: Row[] = await this.ds.query(
      'select id, name, url, product_map, entity_id, allowed_domains from products where id = $1',
      [productId],
    );
    const product = rows[0];
    if (!product) throw new NotFoundException('Project not found');
    if (
      !this.isAppOrigin(origin) &&
      !productAllowsOrigin(
        host,
        product.url as string,
        (product.allowed_domains as string[]) ?? [],
      )
    ) {
      throw new ForbiddenException(
        'This website is not allowed to create demo sessions for this project',
      );
    }

    return this.createSession(
      product.entity_id as string,
      productId,
      null,
      product,
    );
  }

  private async createSession(
    entityId: string,
    productId: string,
    createdBy: string | null,
    product: Row,
  ) {
    const rooms = this.roomService();
    const token = randomToken(32);
    const roomName = `project_${randomToken(18)}`;
    let created: Awaited<ReturnType<RoomServiceClient['createRoom']>>;
    try {
      created = await rooms.createRoom({
        name: roomName,
        emptyTimeout: 300,
        departureTimeout: 30,
        maxParticipants: 20,
        // The MetaMate voice agent (voice/src/agent.ts) reads this to know the product.
        metadata: roomMetadata(product),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Unable to create a LiveKit meeting room',
      );
    }

    // An auto-dispatched agent connects a moment after the room exists, so check a few times.
    for (const delay of [1500, 4000, 9000]) {
      setTimeout(() => void this.removeForeignAgents(rooms, created.name), delay).unref();
    }

    try {
      const rows: Row[] = await this.ds.query(
        `insert into meeting_sessions
           (entity_id, product_id, room_name, token_hash, token_enc, created_by)
         values ($1, $2, $3, $4, $5, $6)
         returning id, status, created_at`,
        [
          entityId,
          productId,
          created.name,
          hashToken(token),
          encryptSecret(token, this.cfg.get('SECRETS_KEY')),
          createdBy,
        ],
      );
      const row = rows[0]!;
      return {
        id: row.id as string,
        productId,
        productName: product.name as string,
        status: row.status as string,
        createdAt: new Date(row.created_at).toISOString(),
        startedAt: null,
        endedAt: null,
        joinUrl: this.link(token),
      };
    } catch (error) {
      try {
        await rooms.deleteRoom(created.name);
      } catch (cleanupError) {
        this.logger.error(
          `Could not remove LiveKit room ${created.name} after session persistence failed: ${cleanupError instanceof Error ? cleanupError.message : cleanupError}`,
        );
      }
      throw error;
    }
  }

  async details(token: string) {
    const rows: Row[] = await this.ds.query(
      `select ms.id, ms.status, ms.created_at, p.name as product_name, p.url as product_url
       from meeting_sessions ms join products p on p.id = ms.product_id
       where ms.token_hash = $1`,
      [hashToken(token)],
    );
    const row = rows[0];
    if (!row) throw new NotFoundException('Meeting link not found');
    return {
      id: row.id as string,
      productName: row.product_name as string,
      productUrl: row.product_url as string,
      status: row.status as string,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  /** Which company and product a meeting link belongs to, so the AI presenter can join the same demo. */
  async agentTarget(token: string) {
    const rows: Row[] = await this.ds.query(
      `select ms.id, ms.status, ms.product_id, ms.call_id, e.slug
       from meeting_sessions ms join entities e on e.id = ms.entity_id
       where ms.token_hash = $1`,
      [hashToken(token)],
    );
    const row = rows[0];
    if (!row) throw new NotFoundException('Meeting link not found');
    if (row.status === 'ended') throw new GoneException('This meeting has ended');
    return {
      meetingId: row.id as string,
      productId: row.product_id as string,
      workspace: row.slug as string,
      callId: (row.call_id as string | null) ?? null,
    };
  }

  async join(token: string, name: string) {
    const rooms = this.roomService();
    const rows: Row[] = await this.ds.query(
      'select id, room_name from meeting_sessions where token_hash = $1',
      [hashToken(token)],
    );
    const row = rows[0];
    if (!row) throw new NotFoundException('Meeting link not found');

    const active = returned<Row>(
      await this.ds.query(
        `update meeting_sessions
       set status = 'active', started_at = coalesce(started_at, now())
       where id = $1 and status <> 'ended'
       returning room_name`,
        [row.id],
      ),
    );
    if (!active[0]) throw new GoneException('This meeting has ended');

    await this.removeForeignAgents(rooms, active[0].room_name as string);

    const access = new AccessToken(
      this.cfg.get('LIVEKIT_API_KEY'),
      this.cfg.get('LIVEKIT_API_SECRET'),
      {
        identity: randomToken(16),
        name,
        ttl: '10m',
      },
    );
    access.addGrant({
      roomJoin: true,
      room: active[0].room_name as string,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });
    try {
      return {
        serverUrl: this.cfg.get('LIVEKIT_URL'),
        token: await access.toJwt(),
      };
    } catch {
      throw new ServiceUnavailableException(
        'Unable to create a LiveKit participant token',
      );
    }
  }

  async end(entityId: string, productId: string, meetingId: string) {
    await this.product(entityId, productId);
    const rooms = this.roomService();
    const rows: Row[] = await this.ds.query(
      `select room_name from meeting_sessions
       where id = $1 and product_id = $2 and entity_id = $3`,
      [meetingId, productId, entityId],
    );
    if (!rows[0]) throw new NotFoundException('Meeting session not found');

    await this.ds.query(
      `update meeting_sessions set status = 'ended', ended_at = coalesce(ended_at, now())
       where id = $1 and status <> 'ended'`,
      [meetingId],
    );
    try {
      await rooms.deleteRoom(rows[0].room_name as string);
    } catch {
      throw new ServiceUnavailableException(
        'Unable to close the LiveKit meeting room',
      );
    }
    return { id: meetingId, status: 'ended' as const };
  }
}
