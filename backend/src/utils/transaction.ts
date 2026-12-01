import mongoose, { ClientSession } from 'mongoose';
import { supportsTransactions } from '../config/db';

/**
 * Executes a critical operation inside a MongoDB transaction when running on a replica set.
 * On standalone MongoDB (where transactions are unavailable), executes without a session
 * and relies on atomic conditional updates and explicit compensation callbacks.
 */
export async function withOptionalTransaction<T>(
  work: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  const txSupported = await supportsTransactions();
  if (!txSupported) {
    return work(null);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
