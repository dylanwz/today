import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import {
  assignFlagToEntry,
  assignTagToTrackable,
  createEntryAtomic,
  createFlag,
  createTag,
  deleteEntryById,
  getEntryById,
  getLatestEntryForTrackable,
  getTodayData,
  getTrackableSchema,
  listEntries,
  listFlags,
  listTags,
  removeFlagFromEntry,
  removeTagFromTrackable,
  updateTrackableEmoji,
  type CreateEntryInput,
} from './store.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function ok<T>(data: T) {
  return { status: 'ok' as const, data };
}

function err(message: string, display = true) {
  return { status: 'error' as const, message, display };
}

export async function registerRoutes(app: FastifyInstance) {
  app.get('/api/health', async () => ok({ healthy: true }));

  // GET /api/today?date=YYYY-MM-DD
  app.get<{ Querystring: { date?: string } }>('/api/today', async (req, reply) => {
    const date = req.query.date ?? new Date().toISOString().slice(0, 10);
    if (!DATE_RE.test(date)) {
      return reply.code(400).send(err('Invalid date format, expected YYYY-MM-DD', true));
    }

    const data = await getTodayData(date);
    return reply.send(ok(data));
  });

  // GET /api/trackables/:trackableId/schema
  app.get<{ Params: { trackableId: string } }>(
    '/api/trackables/:trackableId/schema',
    async (req, reply) => {
      const result = await getTrackableSchema(req.params.trackableId);
      if (!result) {
        return reply.code(404).send(err('Specified trackable could not be found', true));
      }

      return reply.send(
        ok({
          trackable_id: result.trackable.trackable_id,
          record_groups: result.record_groups,
          properties: result.properties,
          tags: result.tags,
        })
      );
    }
  );

  // GET /api/trackables/:trackableId/latest-entry
  app.get<{ Params: { trackableId: string } }>(
    '/api/trackables/:trackableId/latest-entry',
    async (req, reply) => {
      const result = await getLatestEntryForTrackable(req.params.trackableId);
      if (!result.found) {
        return reply.code(404).send(err('Specified trackable could not be found', true));
      }

      return reply.send(
        ok({
          trackable_id: req.params.trackableId,
          entry: result.entry,
        })
      );
    }
  );

  // GET /api/trackables/:trackableId
  app.get<{ Params: { trackableId: string } }>(
    '/api/trackables/:trackableId',
    async (req, reply) => {
      const result = await getTrackableSchema(req.params.trackableId);
      if (!result) {
        return reply.code(404).send(err('Specified trackable could not be found', true));
      }

      return reply.send(ok(result));
    }
  );

  // PATCH /api/trackables/:trackableId
  app.patch<{ Params: { trackableId: string }; Body: { emoji?: string | null } }>(
    '/api/trackables/:trackableId',
    async (req, reply) => {
      const raw = req.body?.emoji;
      if (raw !== undefined && raw !== null && typeof raw !== 'string') {
        return reply.code(400).send(err('Invalid emoji value', true));
      }
      const normalized = typeof raw === 'string' ? raw.trim() || null : null;
      if (normalized && normalized.length > 16) {
        return reply.code(400).send(err('Emoji is too long', true));
      }

      const updated = await updateTrackableEmoji(req.params.trackableId, normalized);
      if (!updated) {
        return reply.code(404).send(err('Specified trackable could not be found', true));
      }

      return reply.send(ok(updated));
    }
  );

  // POST /api/entries
  app.post<{ Body: CreateEntryInput }>('/api/entries', async (req, reply) => {
    const body = req.body;
    if (!body?.entry_id || !body?.trackable_id || !body?.logged_date || !DATE_RE.test(body.logged_date)) {
      return reply.code(400).send(err('Invalid entry payload', true));
    }

    for (const flag of body.flags ?? []) {
      if (flag.target_date && !DATE_RE.test(flag.target_date)) {
        return reply.code(400).send(err('Invalid flag target_date format, expected YYYY-MM-DD', true));
      }
    }

    const saved = await createEntryAtomic(body);
    if (!saved.ok) {
      if (saved.reason === 'INVALID_ROW_NESTING') {
        return reply
          .code(400)
          .send(err('Child rows must reference a top-level parent row in the same entry', true));
      }
      return reply.code(404).send(err('Specified trackable could not be found', true));
    }

    return reply.code(201).send(ok({ entry_id: saved.entry_id }));
  });

  // GET /api/entries
  app.get<{
    Querystring: {
      trackableId?: string;
      date?: string;
      from?: string;
      to?: string;
      tagId?: string;
      flagId?: string;
    };
  }>('/api/entries', async (req, reply) => {
    const entries = await listEntries(req.query);
    return reply.send(ok({ entries }));
  });

  // GET /api/entries/:entryId
  app.get<{ Params: { entryId: string } }>('/api/entries/:entryId', async (req, reply) => {
    const entry = await getEntryById(req.params.entryId);
    if (!entry) {
      return reply.code(404).send(err('Specified entry could not be found', true));
    }
    return reply.send(ok(entry));
  });

  // DELETE /api/entries/:entryId
  app.delete<{ Params: { entryId: string } }>('/api/entries/:entryId', async (req, reply) => {
    const deleted = await deleteEntryById(req.params.entryId);
    if (!deleted) {
      return reply.code(404).send(err('Specified entry could not be found', true));
    }
    return reply.send(ok({}));
  });

  // Tags
  app.get('/api/tags', async (_req, reply) => {
    const tags = await listTags();
    return reply.send(ok({ tags }));
  });

  app.post<{ Body: { tag_id?: string; name?: string } }>('/api/tags', async (req, reply) => {
    const name = req.body?.name?.trim();
    if (!name) {
      return reply.code(400).send(err('Tag name is required', true));
    }
    const tag = await createTag(req.body.tag_id ?? randomUUID(), name);
    return reply.code(201).send(ok(tag));
  });

  app.post<{ Params: { trackableId: string }; Body: { tag_id?: string } }>(
    '/api/trackables/:trackableId/tags',
    async (req, reply) => {
      if (!req.body?.tag_id) {
        return reply.code(400).send(err('tag_id is required', true));
      }
      const res = await assignTagToTrackable(req.params.trackableId, req.body.tag_id);
      if (!res.ok) {
        const message =
          res.reason === 'TRACKABLE_NOT_FOUND'
            ? 'Specified trackable could not be found'
            : 'Specified tag could not be found';
        return reply.code(404).send(err(message, true));
      }
      return reply.code(201).send(ok({}));
    }
  );

  app.delete<{ Params: { trackableId: string; tagId: string } }>(
    '/api/trackables/:trackableId/tags/:tagId',
    async (req, reply) => {
      const removed = await removeTagFromTrackable(req.params.trackableId, req.params.tagId);
      if (!removed) {
        return reply.code(404).send(err('Tag assignment not found', true));
      }
      return reply.send(ok({}));
    }
  );

  // Flags
  app.get('/api/flags', async (_req, reply) => {
    const flags = await listFlags();
    return reply.send(ok({ flags }));
  });

  app.post<{ Body: { flag_id?: string; name?: string } }>('/api/flags', async (req, reply) => {
    const name = req.body?.name?.trim();
    if (!name) {
      return reply.code(400).send(err('Flag name is required', true));
    }
    const flag = await createFlag(req.body.flag_id ?? randomUUID(), name);
    return reply.code(201).send(ok(flag));
  });

  app.post<{
    Params: { entryId: string };
    Body: { flag_id?: string; target_date?: string | null };
  }>('/api/entries/:entryId/flags', async (req, reply) => {
    if (!req.body?.flag_id) {
      return reply.code(400).send(err('flag_id is required', true));
    }
    if (req.body.target_date && !DATE_RE.test(req.body.target_date)) {
      return reply.code(400).send(err('Invalid target_date format, expected YYYY-MM-DD', true));
    }
    const res = await assignFlagToEntry(
      req.params.entryId,
      req.body.flag_id,
      req.body.target_date ?? null
    );
    if (!res.ok) {
      const message =
        res.reason === 'ENTRY_NOT_FOUND'
          ? 'Specified entry could not be found'
          : 'Specified flag could not be found';
      return reply.code(404).send(err(message, true));
    }
    return reply.code(201).send(ok({}));
  });

  app.delete<{ Params: { entryId: string; flagId: string } }>(
    '/api/entries/:entryId/flags/:flagId',
    async (req, reply) => {
      const removed = await removeFlagFromEntry(req.params.entryId, req.params.flagId);
      if (!removed) {
        return reply.code(404).send(err('Flag assignment not found', true));
      }
      return reply.send(ok({}));
    }
  );
}
