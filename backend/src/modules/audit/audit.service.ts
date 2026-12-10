import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from '../../database/entities';

export interface AuditEntry {
  entityId: string | null;
  actorId: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  meta?: Record<string, unknown>;
}

/** Append-only trail of who changed what. Failures are logged, never thrown into the request. */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(@InjectRepository(AuditLog) private readonly repo: Repository<AuditLog>) {}

  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.repo.insert({
        entityId: entry.entityId,
        actorId: entry.actorId,
        action: entry.action,
        targetType: entry.targetType ?? null,
        targetId: entry.targetId ?? null,
        meta: (entry.meta ?? {}) as any,
        at: new Date(),
      });
    } catch (err) {
      this.logger.warn(`Audit write failed for ${entry.action}: ${(err as Error).message}`);
    }
  }
}
