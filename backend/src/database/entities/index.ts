import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Models for the tables in migrations/sql/001_init.sql.
 * The SQL file owns the schema (constraints, triggers); these classes describe it to TypeORM.
 * `Tenant` is the subscribing company, called "entity" in the product and stored in `entities`.
 */

@Entity('entities')
export class Tenant {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() slug: string;
  @Column() name: string;
  @Column({ type: 'text', nullable: true }) website: string | null;
  @Column({ type: 'text', nullable: true }) industry: string | null;
  @Column() plan: 'starter' | 'team' | 'business';
  @Column() seatsLimit: number;
  @Column() demoMinutesLimit: number;
  @Column() timezone: string;
  @Column({ type: 'time' }) workStart: string;
  @Column({ type: 'time' }) workEnd: string;
  @Column() defaultLanguage: string;
  @Column({ type: 'timestamptz' }) createdAt: Date;
  @Column({ type: 'timestamptz' }) updatedAt: Date;
}

@Entity('roles')
export class Role {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column() entityId: string;
  @Column() key: string;
  @Column() name: string;
  @Column({ default: '' }) responsibility: string;
  @Column('text', { array: true }) topics: string[];
  @Column() canJoinCalls: boolean;
  @Column('text', { array: true }) permissions: string[];
  @Column() isBuiltin: boolean;
  @Column({ type: 'timestamptz' }) createdAt: Date;
  @Column({ type: 'timestamptz' }) updatedAt: Date;
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column() entityId: string;
  @Column() fullName: string;
  @Column() username: string;
  @Column() email: string;
  @Column({ type: 'text', nullable: true }) mobile: string | null;
  @Column({ type: 'text', nullable: true }) department: string | null;
  @Column() timezone: string;
  @Column({ type: 'time' }) workStart: string;
  @Column({ type: 'time' }) workEnd: string;
  @Column('text', { array: true }) languages: string[];
  @Column() status: 'active' | 'inactive';
  @Column() availability: 'free' | 'busy' | 'away';
  @Column({ type: 'text', nullable: true }) availabilityNote: string | null;
  @Column({ select: false }) passwordHash: string;
  @Column({ type: 'timestamptz', nullable: true }) lastLoginAt: Date | null;
  @Column({ type: 'timestamptz' }) createdAt: Date;
  @Column({ type: 'timestamptz' }) updatedAt: Date;
  @OneToMany(() => UserRole, (ur) => ur.user) userRoles: UserRole[];
}

@Entity('user_roles')
export class UserRole {
  @PrimaryColumn() userId: string;
  @PrimaryColumn() roleId: string;
  @Column({ default: 100 }) priority: number;
  @ManyToOne(() => User, (u) => u.userRoles, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;
  @ManyToOne(() => Role, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'role_id' })
  role: Role;
}

@Entity('products')
export class Product {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column() entityId: string;
  @Column() name: string;
  @Column() url: string;
  @Column({ type: 'text', nullable: true }) demoUsername: string | null;
  @Column({ type: 'text', nullable: true, select: false }) demoSecretEnc: string | null;
  @Column('text', { array: true }) allowedDomains: string[];
  @Column() pageLimit: number;
  @Column() status: 'draft' | 'learning' | 'review' | 'approved' | 'failed';
  @Column({ type: 'jsonb' }) learnProgress: LearnProgress;
  @Column({ type: 'jsonb' }) productMap: ProductMap;
  @Column({ type: 'timestamptz', nullable: true }) learnedAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) approvedAt: Date | null;
  @Column({ type: 'timestamptz' }) createdAt: Date;
  @Column({ type: 'timestamptz' }) updatedAt: Date;
}

@Entity('meeting_sessions')
export class MeetingSession {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column() entityId: string;
  @Index() @Column() productId: string;
  @Column() roomName: string;
  @Column() tokenHash: string;
  @Column({ type: 'text' }) tokenEnc: string;
  @Column() status: 'created' | 'active' | 'ended';
  @Column({ type: 'uuid', nullable: true }) createdBy: string | null;
  @Column({ type: 'timestamptz', nullable: true }) startedAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) endedAt: Date | null;
  @Column({ type: 'timestamptz' }) createdAt: Date;
}

export interface LearnProgress {
  stage: number;
  stages: { key: string; label: string; status: 'pending' | 'running' | 'done' | 'failed'; detail?: string }[];
  error?: string;
  /** Pages MetaMate has visited so far, shown live on the learning diagram. */
  pages?: { title: string; url: string }[];
}

export interface ProductMap {
  source?: 'crawled' | 'sample' | 'learned';
  pagesVisited?: number;
  features?: { name: string; purpose: string; screen?: string; navLabel?: string; keywords: string[] }[];
  workflows?: { id?: string; name: string; steps: string[]; status?: 'passed' | 'failed' | 'avoid' }[];
  /** Demo tours the model planned: screens (paths the browser visited) in a sensible order. */
  tours?: { name: string; persona: string; steps: string[]; note?: string }[];
  vocabulary?: { use: string; avoid: string }[];
  avoid?: string[];
}

@Entity('product_routes')
export class ProductRoute {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column() productId: string;
  @Column() name: string;
  @Column() persona: string;
  @Column({ type: 'jsonb' }) steps: string[];
  @Column() status: 'passed' | 'failed' | 'avoid';
  @Column({ type: 'text', nullable: true }) note: string | null;
}

@Entity('routing_rules')
export class RoutingRule {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column() entityId: string;
  @Column() topic: string;
  @Column() roleId: string;
  @Column({ type: 'uuid', nullable: true }) backupRoleId: string | null;
  @Column() alwaysHuman: boolean;
}

@Entity('demo_requests')
export class DemoRequest {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column() entityId: string;
  @Column() productId: string;
  @Column() prospectName: string;
  @Column() prospectEmail: string;
  @Column({ type: 'text', nullable: true }) prospectCompany: string | null;
  @Column({ type: 'text', nullable: true }) goal: string | null;
  @Column() mode: 'solo' | 'team';
  @Column() token: string;
  @Column({ type: 'timestamptz' }) expiresAt: Date;
  @Column({ type: 'timestamptz' }) createdAt: Date;
}

@Entity('calls')
export class Call {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column() entityId: string;
  @Column({ type: 'uuid', nullable: true }) requestId: string | null;
  @Column() productId: string;
  @Column() prospectName: string;
  @Column() prospectEmail: string;
  @Column({ type: 'text', nullable: true }) prospectCompany: string | null;
  @Column({ type: 'text', nullable: true }) goal: string | null;
  @Column() mode: 'solo' | 'team';
  @Column() status: 'lobby' | 'live' | 'ended';
  @Column() aiNoticeAccepted: boolean;
  @Column({ type: 'timestamptz', nullable: true }) startedAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) endedAt: Date | null;
  @Column({ type: 'int', nullable: true }) durationSec: number | null;
  @Column({ type: 'text', nullable: true }) summary: string | null;
  @Column({ type: 'text', nullable: true }) nextStep: string | null;
  @Column({ type: 'uuid', nullable: true }) nextOwnerId: string | null;
  @Column({ type: 'smallint', nullable: true }) rating: number | null;
  @Column() isSample: boolean;
  @Column({ type: 'timestamptz' }) createdAt: Date;
}

export type CallEventType =
  | 'agent_said'
  | 'prospect_said'
  | 'teammate_said'
  | 'action'
  | 'question'
  | 'confusion'
  | 'feature_gap'
  | 'handoff'
  | 'note';

@Entity('call_events')
export class CallEvent {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' }) id: string;
  @Index() @Column() callId: string;
  @Column() atSec: number;
  @Column() type: CallEventType;
  @Column({ type: 'text', nullable: true }) topic: string | null;
  @Column({ type: 'text', nullable: true }) screen: string | null;
  @Column() body: string;
  @Column({ type: 'jsonb' }) meta: Record<string, unknown>;
  @Column({ type: 'timestamptz' }) createdAt: Date;
}

@Entity('call_feedback')
export class CallFeedback {
  @PrimaryColumn() callId: string;
  @Column({ type: 'smallint' }) stars: number;
  @Column() narrativeSound: 'natural' | 'awkward' | 'clear' | 'hard_to_follow';
  @Column() phraseReaction: 'fast' | 'slow' | 'about_right';
  @Column({ type: 'boolean', nullable: true }) wouldRecommend: boolean | null;
  @Column({ type: 'boolean', nullable: true }) foundUseful: boolean | null;
  @Column({ type: 'text', nullable: true }) comment: string | null;
  @Column({ type: 'timestamptz' }) createdAt: Date;
}

@Entity('oauth_connections')
export class OAuthConnection {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column() userId: string;
  @Index() @Column() entityId: string;
  @Column() provider: 'google' | 'microsoft';
  @Column() purpose: 'identity' | 'calendar';
  @Column() providerUserId: string;
  @Column() email: string;
  @Column() accessTokenEnc: string;
  @Column({ type: 'text', nullable: true }) refreshTokenEnc: string | null;
  @Column({ type: 'timestamptz', nullable: true }) tokenExpiresAt: Date | null;
  @Column({ default: '' }) scope: string;
  @Column({ type: 'jsonb', default: {} }) profileJson: Record<string, unknown>;
  @Column({ type: 'text', nullable: true }) lastError: string | null;
  @Column({ type: 'timestamptz', nullable: true }) calendarSyncedAt: Date | null;
  @Column({ type: 'timestamptz' }) createdAt: Date;
  @Column({ type: 'timestamptz' }) updatedAt: Date;
}

@Entity('calendar_busy_blocks')
export class CalendarBusyBlock {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' }) id: string;
  @Index() @Column() userId: string;
  @Index() @Column() entityId: string;
  @Column() provider: 'google' | 'microsoft' | 'scheduled';
  @Column({ type: 'timestamptz' }) startsAt: Date;
  @Column({ type: 'timestamptz' }) endsAt: Date;
  @Column({ type: 'timestamptz' }) fetchedAt: Date;
}

@Entity('handoffs')
export class Handoff {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column() callId: string;
  @Column() entityId: string;
  @Column() topic: string;
  @Column({ type: 'uuid', nullable: true }) roleId: string | null;
  @Column({ type: 'uuid', nullable: true }) userId: string | null;
  @Column() status: 'invited' | 'joined' | 'declined' | 'no_answer' | 'booked' | 'completed';
  @Column() attempt: number;
  @Column({ type: 'jsonb' }) brief: Record<string, unknown>;
  @Column({ type: 'timestamptz' }) invitedAt: Date;
  @Column({ type: 'timestamptz', nullable: true }) respondedAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) bookedSlot: Date | null;
}

@Entity('tickets')
export class Ticket {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column() entityId: string;
  @Column() title: string;
  @Column({ default: '' }) body: string;
  @Column({ type: 'jsonb' }) source: Record<string, unknown>;
  @Column() status: 'draft' | 'open' | 'closed';
  @Column({ type: 'uuid', nullable: true }) createdBy: string | null;
  @Column({ type: 'timestamptz' }) createdAt: Date;
}

@Entity('audit_log')
export class AuditLog {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' }) id: string;
  @Column({ type: 'uuid', nullable: true }) entityId: string | null;
  @Column({ type: 'uuid', nullable: true }) actorId: string | null;
  @Column() action: string;
  @Column({ type: 'text', nullable: true }) targetType: string | null;
  @Column({ type: 'text', nullable: true }) targetId: string | null;
  @Column({ type: 'jsonb' }) meta: Record<string, unknown>;
  @Column({ type: 'timestamptz' }) at: Date;
}

export const ALL_ENTITIES = [
  Tenant,
  Role,
  User,
  UserRole,
  Product,
  ProductRoute,
  MeetingSession,
  RoutingRule,
  DemoRequest,
  Call,
  CallEvent,
  CallFeedback,
  OAuthConnection,
  CalendarBusyBlock,
  Handoff,
  Ticket,
  AuditLog,
];
