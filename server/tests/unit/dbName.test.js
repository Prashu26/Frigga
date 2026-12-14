import { resolveDbName } from '../../src/config/db.js';

describe('resolveDbName', () => {
  it('uses the db path from a mongodb:// URI', () => {
    expect(resolveDbName('mongodb://host/foo')).toBe('foo');
    expect(resolveDbName('mongodb://localhost:27017/pulsewatch_verify_db')).toBe(
      'pulsewatch_verify_db',
    );
  });

  it('falls back to pulsewatch when the URI has no db path', () => {
    expect(resolveDbName('mongodb://host')).toBe('pulsewatch');
    expect(resolveDbName('mongodb://host/')).toBe('pulsewatch');
  });

  it('handles mongodb+srv:// with query options', () => {
    expect(resolveDbName('mongodb+srv://host/bar?retryWrites=true')).toBe('bar');
  });

  it('decodes URL-encoded db names', () => {
    expect(resolveDbName('mongodb://host/my%20db')).toBe('my db');
  });

  it('honours a custom fallback and never throws on odd input', () => {
    expect(resolveDbName('mongodb://host', 'custom')).toBe('custom');
    expect(resolveDbName('not a url')).toBe('pulsewatch');
    expect(resolveDbName('')).toBe('pulsewatch');
  });

  it('ignores credentials in the URI for name purposes', () => {
    expect(resolveDbName('mongodb://user:secret@host:27017/mydb?authSource=admin')).toBe('mydb');
  });
});
