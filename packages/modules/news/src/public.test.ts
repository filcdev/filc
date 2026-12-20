import { afterAll, describe, expect, mock, test } from 'bun:test';

type PreviewProvider = {
  notFoundMessage?: string;
  resolve: (
    entityId: string,
    locale: string
  ) => Promise<{ content: string; title: string } | null>;
};

const previews = new Map<
  string,
  { moduleId: string | undefined; provider: PreviewProvider }
>();

const row = { slug: 'hello-world', title: 'Hello' };
const selectChain = {
  from: () => ({
    where: () => ({
      limit: () => Promise.resolve([row]),
    }),
  }),
};

await mock.module('./env', () => ({
  newsEnv: {
    notificationDelayAnnouncement: 60,
    notificationDelayBlogPost: 60,
    notificationDelaySystemMessage: 60,
  },
}));
await mock.module('@filcdev/kernel/db', () => ({
  db: { select: () => selectChain },
}));
await mock.module('@filcdev/module-notifications/public', () => ({
  createTranslator: () => (key: string, options?: Record<string, unknown>) =>
    options ? `${key} ${Object.values(options).join(' ')}` : key,
  registerNotificationPreview: (
    type: string,
    provider: PreviewProvider,
    moduleId?: string
  ) => {
    previews.set(type, { moduleId, provider });
  },
  resolveAudienceByCohortOrAll: () => Promise.resolve([]),
}));

const newsPublic = await import('./public');

afterAll(() => {
  mock.restore();
});

describe('news public surface', () => {
  test('exports the three notification handlers with their preference gates', () => {
    const handlers = newsPublic.newsNotifications;
    expect(handlers.map((handler) => handler.type).sort()).toEqual([
      'announcement',
      'blog_post',
      'system_message',
    ]);
    const announcement = handlers.find(
      (handler) => handler.type === 'announcement'
    );
    expect(announcement?.preferenceKey).toBe('announcement');
    expect(announcement?.getDelay()).toBe(60);
    const content = announcement?.buildContent({ title: 'Hello' }, 'en');
    expect(content?.content).toContain('Hello');
    expect(content?.title.length).toBeGreaterThan(0);
  });

  test('registers preview providers for announcements, system messages and blog posts', async () => {
    newsPublic.registerNewsNotificationPreviews();
    expect([...previews.keys()].sort()).toEqual([
      'announcement',
      'blog_post',
      'system_message',
    ]);
    for (const entry of previews.values()) {
      expect(entry.moduleId).toBe('news');
    }

    for (const type of ['announcement', 'system_message', 'blog_post']) {
      const resolved = await previews
        .get(type)
        ?.provider.resolve('record-1', 'en');
      expect(resolved?.content).toContain('Hello');
    }
  });
});
