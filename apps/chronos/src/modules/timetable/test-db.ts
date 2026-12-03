import { SQL } from 'bun';

/** A test database URL derived from the configured one, same credentials. */
export function testDatabaseUrl(rawUrl: string, name: string): string {
  const url = new URL(rawUrl);
  url.pathname = `/${name}`;
  return url.toString();
}

/** Create the suite's database once; a rerun reuses it. */
export async function ensureTestDatabase(
  rawUrl: string,
  name: string
): Promise<void> {
  const adminUrl = new URL(rawUrl);
  adminUrl.pathname = '/postgres';
  const sql = new SQL({
    adapter: 'postgres',
    prepare: false,
    url: adminUrl.toString(),
  });
  try {
    await sql.unsafe(`CREATE DATABASE "${name}"`);
  } catch (error) {
    if (!String(error).includes('already exists')) {
      throw error;
    }
  } finally {
    await sql.close();
  }
}

/** The configured database URL, or null when the handler suites should skip. */
export function sourceDatabaseUrl(): string | null {
  return (
    process.env.DATABASE_URL ??
    process.env.CHRONOS_DATABASE_URL ??
    process.env.TEST_DATABASE_URL ??
    null
  );
}
