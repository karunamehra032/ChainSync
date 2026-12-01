import mongoose from 'mongoose';
import { env } from './env';

let cachedSupportsTransactions: boolean | null = null;

export async function connectDB(uri = env.mongoUri): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  cachedSupportsTransactions = null;
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
  cachedSupportsTransactions = null;
}

/**
 * Checks whether the connected MongoDB deployment supports multi-document transactions
 * (requires a replica set or sharded cluster; standalone instances return false).
 */
export async function supportsTransactions(): Promise<boolean> {
  if (cachedSupportsTransactions !== null) {
    return cachedSupportsTransactions;
  }
  try {
    const db = mongoose.connection.db;
    if (!db) {
      return false;
    }
    const admin = db.admin();
    const hello = await admin.command({ hello: 1 });
    cachedSupportsTransactions = Boolean(hello.setName || hello.msg === 'isdbgrid');
    return cachedSupportsTransactions;
  } catch {
    cachedSupportsTransactions = false;
    return false;
  }
}

export function resetTransactionCache(): void {
  cachedSupportsTransactions = null;
}
