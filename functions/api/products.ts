// Cloudflare Pages Function for Products API
// Delegates to the unified worker engine so Pages and Worker stay 100% in sync
import { ensureTables } from '../ensureDb';
import worker from '../../worker/index';

export const onRequest: PagesFunction<any> = async (context) => {
  if (context.env?.DB) {
    try {
      await ensureTables(context.env.DB);
    } catch {}
  }
  return worker.fetch(context.request, context.env, context as any);
};
