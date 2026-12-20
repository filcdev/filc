import { db } from '@filcdev/kernel/db';
import { badGateway } from '@filcdev/kernel/http';
import { kiosk } from '@filcdev/module-kiosk/public';
import { getLogger } from '@logtape/logtape';
import { ORPCError } from '@orpc/server';
import { eq } from 'drizzle-orm';

import { navigatorBase } from '../base';
import {
  DEFAULT_PETRIK_NEWS_FEED_URL,
  DEFAULT_PETRIK_NEWS_MAX_ITEMS,
  navigatorKioskConfigSchema,
} from '../schemas';
import { fetchAllowedFeedUrl } from '../utils/feed-url';
import {
  parseFeaturedImages,
  parsePetrikNewsFeed,
  type PetrikNewsItem,
  stripTrailingSlash,
} from '../utils/petrik-news';

const logger = getLogger(['chronos', 'navigator', 'petrik-news']);

const PETRIK_NEWS_CACHE_TTL_MS = 10 * 60 * 1000;
const PETRIK_NEWS_TIMEOUT_MS = 10_000;
const MAX_FEED_BYTES = 1_048_576;
const MAX_JSON_BYTES = 4 * 1024 * 1024;

/**
 * Per-URL cache: each resolved feed URL has its own ten-minute TTL. The feed
 * URL is resolved from the kiosk's own stored config, never from the client,
 * so this public endpoint cannot be used as an open fetch proxy.
 */
const feedCache = new Map<
  string,
  { expiresAt: number; items: PetrikNewsItem[] }
>();

/**
 * Read a response body up to a hard size cap, decoding as UTF-8. A null body
 * or a body over the cap throws; callers decide whether that is fatal (the
 * feed, wrapped into a 502) or best-effort (the REST fallback).
 */
async function readCappedText(
  response: Response,
  maxBytes: number
): Promise<string> {
  if (!response.body) {
    throw new Error('petrik.hu returned an empty body');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('petrik.hu response is too large');
      }
      chunks.push(decoder.decode(value, { stream: true }));
    }
  } finally {
    reader.releaseLock();
  }
  chunks.push(decoder.decode());
  return chunks.join('');
}

/**
 * Fetch featured images from the WordPress REST API at the feed's own origin.
 * petrik.hu's RSS carries no featured image, so `wp/v2/posts` is the primary
 * picture source — a post's banner replaces its first in-body `<img>` as the
 * default. The REST host is the feed's own origin, and the request goes through
 * `fetchAllowedFeedUrl` so the same SSRF guard and IP pinning apply. A non-ok
 * response means "no featured images available", leaving the in-body fallback
 * in place.
 */
async function fetchFeaturedImages(
  feedUrl: string
): Promise<Map<string, string>> {
  const restUrl = new URL('/wp-json/wp/v2/posts', feedUrl);
  restUrl.searchParams.set('per_page', '100');
  restUrl.searchParams.set('_embed', 'wp:featuredmedia');
  // `_fields` is deliberately omitted: WordPress drops `_embedded` whenever
  // `_fields` is set, so restricting fields would strip the `source_url` the
  // fallback needs. The uncapped response is bounded by `MAX_JSON_BYTES`.

  const response = await fetchAllowedFeedUrl(restUrl.toString(), {
    headers: { 'user-agent': 'filc-kiosk/1.0 (+https://filc.petrik.hu)' },
    redirect: 'manual',
    signal: AbortSignal.timeout(PETRIK_NEWS_TIMEOUT_MS),
  });

  if (!response.ok) {
    return new Map();
  }

  return parseFeaturedImages(
    JSON.parse(await readCappedText(response, MAX_JSON_BYTES))
  );
}

type ResolvedFeed = {
  enabled: boolean;
  feedUrl: string;
  maxItems: number;
};

/**
 * Resolve a machine's stored feed URL, item cap and enable flag, falling back
 * to the default feed when the machine is unknown or its config does not
 * parse. A disabled takeover still resolves, so the handler can short-circuit.
 */
async function resolveFeed(machine: string | undefined): Promise<ResolvedFeed> {
  let enabled = true;
  let feedUrl = DEFAULT_PETRIK_NEWS_FEED_URL;
  let maxItems = DEFAULT_PETRIK_NEWS_MAX_ITEMS;

  if (machine) {
    const [row] = await db
      .select()
      .from(kiosk)
      .where(eq(kiosk.machineId, machine));
    if (row) {
      const parsed = navigatorKioskConfigSchema.safeParse(row.config);
      if (parsed.success) {
        enabled = parsed.data.petrikNewsEnabled;
        feedUrl = parsed.data.petrikNewsFeedUrl;
        maxItems = parsed.data.petrikNewsMaxItems;
      }
    }
  }

  return { enabled, feedUrl, maxItems };
}

export const petrikNews = navigatorBase.petrikNews.handler(
  async ({ input }) => {
    const { machine } = input;
    const feed = await resolveFeed(machine);

    if (!feed.enabled) {
      return { items: [], total: 0 };
    }

    // Serve the cache without a DNS round-trip; only a miss reaches the SSRF
    // guard, so a warm cache never pays for the validation.
    const cached = feedCache.get(feed.feedUrl);
    if (cached && cached.expiresAt > Date.now()) {
      const items = cached.items.slice(0, feed.maxItems);
      return { items, total: items.length };
    }

    let xml: string;
    try {
      const response = await fetchAllowedFeedUrl(feed.feedUrl, {
        headers: { 'user-agent': 'filc-kiosk/1.0 (+https://filc.petrik.hu)' },
        redirect: 'manual',
        signal: AbortSignal.timeout(PETRIK_NEWS_TIMEOUT_MS),
      });

      if (!response.ok) {
        throw new Error(`petrik.hu responded with ${response.status}`);
      }

      xml = await readCappedText(response, MAX_FEED_BYTES);
    } catch (error) {
      if (error instanceof ORPCError) {
        throw error;
      }
      throw badGateway('Failed to fetch petrik.hu news', error);
    }

    const items = parsePetrikNewsFeed(xml);

    // petrik.hu's feed never exposes the featured image, so resolve the
    // WordPress REST featured map and apply it as the primary picture; a post
    // with no featured image (featured_media: 0) keeps its first in-body
    // `<img>` as the fallback. This is best-effort: a failed lookup leaves the
    // parsed items (and their in-body images) untouched.
    if (items.length > 0) {
      try {
        const featured = await fetchFeaturedImages(feed.feedUrl);
        for (const item of items) {
          item.imageUrl =
            featured.get(stripTrailingSlash(item.url)) ?? item.imageUrl;
        }
      } catch (error) {
        // Best-effort fallback; keep the parsed items as-is on any failure.
        // Logged because the REST lookup is the part that breaks when petrik.hu
        // reshapes its response.
        logger.warn('Failed to look up petrik.hu featured images', { error });
      }
    }

    feedCache.set(feed.feedUrl, {
      expiresAt: Date.now() + PETRIK_NEWS_CACHE_TTL_MS,
      items,
    });

    const capped = items.slice(0, feed.maxItems);
    return { items: capped, total: capped.length };
  }
);
