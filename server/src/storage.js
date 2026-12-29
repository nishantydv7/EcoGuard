import { MongoClient } from 'mongodb';
import { readFile } from 'node:fs/promises';

export async function openStorage(uri) {
  if (uri) {
    let client;
    try {
      client = new MongoClient(uri, { serverSelectionTimeoutMS: 2500, maxPoolSize: 3, compressors: ['zlib'] });
      await client.db().command({ ping: 1 });
      return { kind: 'mongodb', client, db: client.db(), close: () => client.close() };
    } catch {
      await client?.close();
      if(process.env.NODE_ENV==='production')throw Error('Database unavailable');
      console.warn('MongoDB unavailable at startup. Using local mock data.');
    }
  }

  if(process.env.NODE_ENV==='production')throw Error('Database required');
  const file = new URL('../data/mock.json', import.meta.url);
  const data = JSON.parse(await readFile(file, 'utf8'));
  if (data.synthetic !== true || !Array.isArray(data.records)) {
    throw new Error('Expected a labelled synthetic dataset');
  }
  return { kind: 'local mock', data };
}
