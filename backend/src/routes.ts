import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { LIMITS } from './db.js';
import {
  assignFlagToEntry,
  assignTagToTrackable,
  createEntryAtomic,
  createFlag,
  createTag,
  deleteEntryById,
  deleteFlagById,
  getEntryById,
  getLatestEntryForTrackable,
  getTodayData,
  getTrackableEntries,
  getTrackableSchema,
  listEntries,
  listFlags,
  listTags,
  removeFlagFromEntry,
  removeTagFromTrackable,
  updateEntryAtomic,
  updateTrackable,
  type CreateEntryInput,
  type UpdateEntryInput,
} from './store.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string | undefined): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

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
      if (!isUuid(req.params.trackableId)) {
        return reply.code(400).send(err('Invalid trackable ID', true));
      }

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
      if (!isUuid(req.params.trackableId)) {
        return reply.code(400).send(err('Invalid trackable ID', true));
      }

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

  // GET /api/trackables/:trackableId/entries
  app.get<{ Params: { trackableId: string }; Querystring: { limit?: string } }>(
    '/api/trackables/:trackableId/entries',
    async (req, reply) => {
      if (!isUuid(req.params.trackableId)) {
        return reply.code(400).send(err('Invalid trackable ID', true));
      }

      const parsedLimit = Number(req.query.limit ?? 50);
      const limit = Number.isFinite(parsedLimit)
        ? Math.min(Math.max(Math.trunc(parsedLimit), 1), 200)
        : 50;
      const result = await getTrackableEntries(req.params.trackableId, limit);
      if (!result) {
        return reply.code(404).send(err('Specified trackable could not be found', true));
      }

      return reply.send(ok(result));
    }
  );

  // GET /api/trackables/:trackableId
  app.get<{ Params: { trackableId: string } }>(
    '/api/trackables/:trackableId',
    async (req, reply) => {
      if (!isUuid(req.params.trackableId)) {
        return reply.code(400).send(err('Invalid trackable ID', true));
      }

      const result = await getTrackableSchema(req.params.trackableId);
      if (!result) {
        return reply.code(404).send(err('Specified trackable could not be found', true));
      }

      return reply.send(ok(result));
    }
  );

  // PATCH /api/trackables/:trackableId
  app.patch<{
    Params: { trackableId: string };
    Body: { emoji?: string | null; pinned_meta?: string | null };
  }>('/api/trackables/:trackableId', async (req, reply) => {
    if (!isUuid(req.params.trackableId)) {
      return reply.code(400).send(err('Invalid trackable ID', true));
    }

    const body = req.body ?? {};
    const patch: { emoji?: string | null; pinned_meta?: string | null } = {};

    if ('emoji' in body) {
      if (body.emoji !== null && typeof body.emoji !== 'string') {
        return reply.code(400).send(err('Invalid emoji value', true));
      }
      const normalized = typeof body.emoji === 'string' ? body.emoji.trim() || null : null;
      if (normalized && normalized.length > LIMITS.emoji) {
        return reply.code(400).send(err(`Emoji must be at most ${LIMITS.emoji} characters`, true));
      }
      patch.emoji = normalized;
    }

    if ('pinned_meta' in body) {
      if (body.pinned_meta !== null && typeof body.pinned_meta !== 'string') {
        return reply.code(400).send(err('Invalid pinned_meta value', true));
      }
      const normalized =
        typeof body.pinned_meta === 'string' ? body.pinned_meta.trim() || null : null;
      if (normalized && normalized.length > LIMITS.pinnedMeta) {
        return reply
          .code(400)
          .send(err(`Pinned note must be at most ${LIMITS.pinnedMeta} characters`, true));
      }
      patch.pinned_meta = normalized;
    }

    const updated = await updateTrackable(req.params.trackableId, patch);
    if (!updated) {
      return reply.code(404).send(err('Specified trackable could not be found', true));
    }

    return reply.send(ok(updated));
  });

  // POST /api/entries
  app.post<{ Body: CreateEntryInput }>('/api/entries', async (req, reply) => {
    const body = req.body;
    if (
      !isUuid(body?.entry_id) ||
      !isUuid(body?.trackable_id) ||
      !body?.logged_date ||
      !DATE_RE.test(body.logged_date)
    ) {
      return reply.code(400).send(err('Invalid entry payload', true));
    }

    if (body.note && body.note.length > LIMITS.entryNote) {
      return reply
        .code(400)
        .send(err(`Note must be at most ${LIMITS.entryNote} characters`, true));
    }

    for (const val of body.values ?? []) {
      if (val.text_val && val.text_val.length > LIMITS.textValue) {
        return reply
          .code(400)
          .send(err(`Text values must be at most ${LIMITS.textValue} characters`, true));
      }
    }

    for (const flag of body.flags ?? []) {
      if (!isUuid(flag.flag_id)) {
        return reply.code(400).send(err('Invalid flag_id', true));
      }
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
    const { trackableId, date, from, to, tagId, flagId } = req.query;
    if (trackableId && !isUuid(trackableId)) {
      return reply.code(400).send(err('Invalid trackableId', true));
    }
    if (tagId && !isUuid(tagId)) {
      return reply.code(400).send(err('Invalid tagId', true));
    }
    if (flagId && !isUuid(flagId)) {
      return reply.code(400).send(err('Invalid flagId', true));
    }
    if ((date && !DATE_RE.test(date)) || (from && !DATE_RE.test(from)) || (to && !DATE_RE.test(to))) {
      return reply.code(400).send(err('Invalid date filter, expected YYYY-MM-DD', true));
    }

    const entries = await listEntries(req.query);
    return reply.send(ok({ entries }));
  });

  // GET /api/entries/:entryId
  app.get<{ Params: { entryId: string } }>('/api/entries/:entryId', async (req, reply) => {
    if (!isUuid(req.params.entryId)) {
      return reply.code(400).send(err('Invalid entry ID', true));
    }

    const entry = await getEntryById(req.params.entryId);
    if (!entry) {
      return reply.code(404).send(err('Specified entry could not be found', true));
    }
    return reply.send(ok(entry));
  });

  // PUT /api/entries/:entryId
  app.put<{ Params: { entryId: string }; Body: UpdateEntryInput }>(
    '/api/entries/:entryId',
    async (req, reply) => {
      if (!isUuid(req.params.entryId)) {
        return reply.code(400).send(err('Invalid entry ID', true));
      }

      const body = req.body;
      if (!body?.logged_date || !DATE_RE.test(body.logged_date)) {
        return reply.code(400).send(err('Invalid entry payload', true));
      }

      if (body.note && body.note.length > LIMITS.entryNote) {
        return reply
          .code(400)
          .send(err(`Note must be at most ${LIMITS.entryNote} characters`, true));
      }

      for (const val of body.values ?? []) {
        if (val.text_val && val.text_val.length > LIMITS.textValue) {
          return reply
            .code(400)
            .send(err(`Text values must be at most ${LIMITS.textValue} characters`, true));
        }
      }

      for (const flag of body.flags ?? []) {
        if (!isUuid(flag.flag_id)) {
          return reply.code(400).send(err('Invalid flag_id', true));
        }
        if (flag.target_date && !DATE_RE.test(flag.target_date)) {
          return reply
            .code(400)
            .send(err('Invalid flag target_date format, expected YYYY-MM-DD', true));
        }
      }

      const updated = await updateEntryAtomic(req.params.entryId, body);
      if (!updated.ok) {
        if (updated.reason === 'INVALID_ROW_NESTING') {
          return reply
            .code(400)
            .send(err('Child rows must reference a top-level parent row in the same entry', true));
        }
        return reply.code(404).send(err('Specified entry could not be found', true));
      }

      return reply.send(ok({ entry_id: updated.entry_id }));
    }
  );

  // DELETE /api/entries/:entryId
  app.delete<{ Params: { entryId: string } }>('/api/entries/:entryId', async (req, reply) => {
    if (!isUuid(req.params.entryId)) {
      return reply.code(400).send(err('Invalid entry ID', true));
    }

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
    if (name.length > LIMITS.tagOrFlagName) {
      return reply
        .code(400)
        .send(err(`Tag name must be at most ${LIMITS.tagOrFlagName} characters`, true));
    }
    if (req.body.tag_id && !isUuid(req.body.tag_id)) {
      return reply.code(400).send(err('Invalid tag_id', true));
    }
    const tag = await createTag(req.body.tag_id ?? randomUUID(), name);
    return reply.code(201).send(ok(tag));
  });

  app.post<{ Params: { trackableId: string }; Body: { tag_id?: string } }>(
    '/api/trackables/:trackableId/tags',
    async (req, reply) => {
      if (!isUuid(req.params.trackableId) || !isUuid(req.body?.tag_id)) {
        return reply.code(400).send(err('Valid trackableId and tag_id are required', true));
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
      if (!isUuid(req.params.trackableId) || !isUuid(req.params.tagId)) {
        return reply.code(400).send(err('Invalid ID', true));
      }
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
    if (name.length > LIMITS.tagOrFlagName) {
      return reply
        .code(400)
        .send(err(`Flag name must be at most ${LIMITS.tagOrFlagName} characters`, true));
    }
    if (req.body.flag_id && !isUuid(req.body.flag_id)) {
      return reply.code(400).send(err('Invalid flag_id', true));
    }
    const flag = await createFlag(req.body.flag_id ?? randomUUID(), name);
    return reply.code(201).send(ok(flag));
  });

  app.delete<{ Params: { flagId: string } }>('/api/flags/:flagId', async (req, reply) => {
    if (!isUuid(req.params.flagId)) {
      return reply.code(400).send(err('Invalid flag ID', true));
    }
    const deleted = await deleteFlagById(req.params.flagId);
    if (!deleted) {
      return reply.code(404).send(err('Specified flag could not be found', true));
    }
    return reply.send(ok({}));
  });

  app.post<{
    Params: { entryId: string };
    Body: { flag_id?: string; target_date?: string | null };
  }>('/api/entries/:entryId/flags', async (req, reply) => {
    if (!isUuid(req.params.entryId) || !isUuid(req.body?.flag_id)) {
      return reply.code(400).send(err('Valid entryId and flag_id are required', true));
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
      if (!isUuid(req.params.entryId) || !isUuid(req.params.flagId)) {
        return reply.code(400).send(err('Invalid ID', true));
      }
      const removed = await removeFlagFromEntry(req.params.entryId, req.params.flagId);
      if (!removed) {
        return reply.code(404).send(err('Flag assignment not found', true));
      }
      return reply.send(ok({}));
    }
  );
}
