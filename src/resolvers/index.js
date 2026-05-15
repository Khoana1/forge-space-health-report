import api, { route } from '@forge/api';
import Resolver from '@forge/resolver';

const resolver = new Resolver();

const mapSearchResult = (item) => ({
  id: item.id,
  title: item.title,
  labels: item.metadata?.labels?.results?.map((l) => l.name) ?? [],
  createdBy: item.history?.createdBy?.displayName ?? 'Unknown',
  createdAt: item.history?.createdDate ?? null,
});

/**
 * Lấy pages trong space qua CQL (space = KEY) — khớp bài tập và scope search:confluence.
 */
const fetchAllSpacePagesViaCql = async (spaceKey) => {
  const pages = [];
  const limit = 50;
  let start = 0;

  while (true) {
    const cql = `type=page AND space = ${spaceKey} ORDER BY created DESC`;
    const params = new URLSearchParams({
      cql,
      limit: String(limit),
      start: String(start),
      expand: 'history,metadata.labels',
    });

    const res = await api.asApp().requestConfluence(
      route`/wiki/rest/api/content/search?${params}`
    );
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`getSpacePages thất bại: HTTP ${res.status} — ${body.slice(0, 200)}`);
    }

    const data = await res.json();
    const batch = (data.results ?? []).map(mapSearchResult);
    pages.push(...batch);
    if (batch.length < limit) break;
    start += limit;
    if (data.totalSize != null && start >= data.totalSize) break;
  }

  return pages;
};

const aggregateLabels = (pages, topN = 20) => {
  const counts = new Map();
  for (const page of pages) {
    for (const name of page.labels ?? []) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, topN);
};

resolver.define('getSpaceHealthReport', async ({ payload }) => {
  const { spaceKey } = payload ?? {};
  if (!spaceKey || typeof spaceKey !== 'string') {
    throw new Error('spaceKey is required');
  }

  const key = spaceKey.trim();
  const pages = await fetchAllSpacePagesViaCql(key);
  const totalPages = pages.length;

  const recentPages = pages.slice(0, 5);

  return {
    spaceKey: key,
    totalPages,
    recentPages,
    topLabels: aggregateLabels(pages),
  };
});

resolver.define('addReviewLabel', async ({ payload }) => {
  const { pageId } = payload ?? {};
  if (!pageId) throw new Error('pageId is required');

  const label = 'review-needed';
  const res = await api.asApp().requestConfluence(
    route`/wiki/rest/api/content/${pageId}/label`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify([{ prefix: 'global', name: label }]),
    }
  );

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`addLabel thất bại: HTTP ${res.status} — ${body.slice(0, 200)}`);
  }

  return { pageId, label, success: true };
});

export const handler = resolver.getDefinitions();
