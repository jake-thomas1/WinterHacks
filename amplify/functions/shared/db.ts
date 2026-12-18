/**
 * Minimal key-value layer over the single DynamoDB table, with an in-memory twin so the
 * whole ingest → compute → API path runs offline (scripts/live-dry-run.ts) and in tests.
 */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';

export type Item = { pk: string; sk: string } & Record<string, unknown>;

export interface Db {
  get(pk: string, sk: string): Promise<Item | undefined>;
  put(item: Item): Promise<void>;
  putMany(items: Item[]): Promise<void>;
  /** Items in `pk` with sk ≥ skFrom (and sk ≤ skTo when given), ascending unless `latestFirst`. */
  query(pk: string, opts?: { skFrom?: string; skTo?: string; latestFirst?: boolean; limit?: number }): Promise<Item[]>;
}

export function dynamoDb(tableName: string, client = new DynamoDBClient({})): Db {
  const doc = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
  return {
    async get(pk, sk) {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { pk, sk } }));
      return r.Item as Item | undefined;
    },
    async put(item) {
      await doc.send(new PutCommand({ TableName: tableName, Item: item }));
    },
    async putMany(items) {
      for (let i = 0; i < items.length; i += 25) {
        let req: Record<string, { PutRequest: { Item: Item } }[]> | undefined = {
          [tableName]: items.slice(i, i + 25).map((Item) => ({ PutRequest: { Item } })),
        };
        for (let attempt = 0; req && Object.keys(req).length && attempt < 5; attempt++) {
          if (attempt) await new Promise((r) => setTimeout(r, 200 * 2 ** attempt));
          const r = await doc.send(new BatchWriteCommand({ RequestItems: req }));
          req = r.UnprocessedItems as typeof req;
        }
        if (req && Object.keys(req).length) throw new Error('DynamoDB batch write left unprocessed items');
      }
    },
    async query(pk, opts = {}) {
      const out: Item[] = [];
      let start: Record<string, unknown> | undefined;
      const names: Record<string, string> = { '#pk': 'pk' };
      const values: Record<string, unknown> = { ':pk': pk };
      let cond = '#pk = :pk';
      if (opts.skFrom !== undefined || opts.skTo !== undefined) {
        names['#sk'] = 'sk';
        if (opts.skFrom !== undefined && opts.skTo !== undefined) {
          cond += ' AND #sk BETWEEN :a AND :b';
          values[':a'] = opts.skFrom;
          values[':b'] = opts.skTo;
        } else if (opts.skFrom !== undefined) {
          cond += ' AND #sk >= :a';
          values[':a'] = opts.skFrom;
        } else {
          cond += ' AND #sk <= :b';
          values[':b'] = opts.skTo;
        }
      }
      do {
        const r = await doc.send(
          new QueryCommand({
            TableName: tableName,
            KeyConditionExpression: cond,
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: values,
            ScanIndexForward: !opts.latestFirst,
            Limit: opts.limit,
            ExclusiveStartKey: start,
          }),
        );
        out.push(...((r.Items ?? []) as Item[]));
        start = r.LastEvaluatedKey;
      } while (start && (!opts.limit || out.length < opts.limit));
      return opts.limit ? out.slice(0, opts.limit) : out;
    },
  };
}

export function memoryDb(): Db & { items: Map<string, Item> } {
  const items = new Map<string, Item>();
  const k = (pk: string, sk: string) => `${pk}\u0000${sk}`;
  const clone = <T>(x: T): T => structuredClone(x);
  return {
    items,
    async get(pk, sk) {
      const it = items.get(k(pk, sk));
      return it && clone(it);
    },
    async put(item) {
      items.set(k(item.pk, item.sk), clone(item));
    },
    async putMany(list) {
      for (const it of list) items.set(k(it.pk, it.sk), clone(it));
    },
    async query(pk, opts = {}) {
      let out = [...items.values()]
        .filter((it) => it.pk === pk)
        .filter((it) => (opts.skFrom === undefined || it.sk >= opts.skFrom) && (opts.skTo === undefined || it.sk <= opts.skTo))
        .sort((a, b) => (a.sk < b.sk ? -1 : a.sk > b.sk ? 1 : 0));
      if (opts.latestFirst) out.reverse();
      if (opts.limit) out = out.slice(0, opts.limit);
      return out.map(clone);
    },
  };
}
