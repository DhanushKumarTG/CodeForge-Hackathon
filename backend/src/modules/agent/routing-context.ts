import { DataSource } from 'typeorm';
import { Topic } from '../../common/permissions';

export interface RoutingContext {
  alwaysHuman: Set<string>;
  roleNames: Partial<Record<Topic, string>>;
}

/** Which topics always need a person and who owns each, from the company's routing rules. */
export async function loadRoutingContext(ds: DataSource, entityId: string): Promise<RoutingContext> {
  const rows: { topic: string; always_human: boolean; role_name: string }[] = await ds.query(
    `select rr.topic, rr.always_human, r.name as role_name
     from routing_rules rr join roles r on r.id = rr.role_id where rr.entity_id = $1`,
    [entityId],
  );
  const roleNames: Partial<Record<Topic, string>> = {};
  for (const r of rows) roleNames[r.topic as Topic] = r.role_name;
  return { alwaysHuman: new Set(rows.filter((r) => r.always_human).map((r) => r.topic)), roleNames };
}
