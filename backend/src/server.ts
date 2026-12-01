import { createApp } from './app';
import { connectDB } from './config/db';
import { env } from './config/env';

async function bootstrap() {
  try {
    const safeTarget = env.mongoUri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:***@');
    console.log(`[DB] Connecting to ${safeTarget}...`);
    await connectDB();
    console.log(`[DB] Connected to MongoDB`);

    const app = createApp();
    app.listen(env.port, () => {
      console.log(`[Server] Wholesale Distribution API running on http://localhost:${env.port}`);
    });
  } catch (error) {
    console.error('[Server] Failed to start:', error);
    process.exit(1);
  }
}

bootstrap();
