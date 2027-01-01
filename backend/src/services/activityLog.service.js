import * as activityLogRepository from '../repositories/activityLog.repository.js';
import { buildPaginationMeta, parsePagination } from '../utils/response.js';

export async function listActivityLogs(query) {
  const { page, limit, offset } = parsePagination(
    query,
    { created_at: 'al.created_at' },
    'created_at'
  );

  const [{ rows, totalItems }, facets] = await Promise.all([
    activityLogRepository.listActivityLogs({
      actorId: query.actorId,
      action: query.action,
      entityType: query.entityType,
      entityId: query.entityId,
      fromDate: query.fromDate,
      toDate: query.toDate,
      search: query.search,
      limit,
      offset,
    }),
    activityLogRepository.listFilterFacets(),
  ]);

  return {
    logs: rows,
    facets,
    meta: buildPaginationMeta(page, limit, totalItems),
  };
}
