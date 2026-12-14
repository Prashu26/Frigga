import { assertUrlAllowed } from '../../src/utils/ssrfGuard.js';

describe('ssrfGuard.assertUrlAllowed', () => {
  describe('blocked schemes', () => {
    it.each([
      ['ftp://example.com/file', 'ftp scheme'],
      ['file:///etc/passwd', 'file scheme'],
      ['gopher://example.com/x', 'gopher scheme'],
    ])('rejects %s (%s)', async (url) => {
      await expect(assertUrlAllowed(url, false)).rejects.toThrow(/Only http/);
    });
  });

  describe('credentials in URL', () => {
    it('rejects URLs with embedded username/password', async () => {
      await expect(
        assertUrlAllowed('http://user:pass@8.8.8.8/health', false),
      ).rejects.toThrow(/credentials/);
    });
  });

  describe('blocked literal IPs', () => {
    it.each([
      'http://127.0.0.1/admin',
      'http://127.5.5.5/x',
      'http://[::1]/x',
      'http://0.0.0.0/x',
      'http://169.254.169.254/latest/meta-data/',
      'http://10.0.0.5/internal',
      'http://172.16.0.9/x',
      'http://172.31.255.255/x',
      'http://192.168.1.1/router',
      'http://100.64.0.1/x',
      'http://224.0.0.1/x',
      'http://[::ffff:127.0.0.1]/x',
      'http://[fe80::1]/x',
      'http://[fd00::1]/x',
    ])('rejects %s', async (url) => {
      await expect(assertUrlAllowed(url, false)).rejects.toThrow(
        /private or reserved/,
      );
    });
  });

  describe('allowed public IPs', () => {
    it.each([
      'http://8.8.8.8/health',
      'https://1.1.1.1/',
      'http://172.15.0.1/just-outside-172.16/12',
      'http://172.32.0.1/just-outside-172.16/12',
      'http://11.0.0.1/x',
      'http://192.167.0.1/just-outside-192.168/16',
    ])('allows %s', async (url) => {
      await expect(assertUrlAllowed(url, false)).resolves.toBeInstanceOf(URL);
    });
  });

  describe('invalid input', () => {
    it('rejects a non-URL string', async () => {
      await expect(assertUrlAllowed('not a url', false)).rejects.toThrow(/Invalid URL/);
    });

    it('rejects an unresolvable hostname', async () => {
      await expect(
        assertUrlAllowed('http://nonexistent-hostname-pulsewatch.invalid/', false),
      ).rejects.toThrow(/Could not resolve/);
    });
  });

  describe('ALLOW_PRIVATE_URLS bypass', () => {
    it('allows loopback when allowPrivate=true', async () => {
      await expect(assertUrlAllowed('http://127.0.0.1:4000/api/health', true)).resolves.toBeInstanceOf(URL);
    });

    it('allows RFC1918 when allowPrivate=true', async () => {
      await expect(assertUrlAllowed('http://192.168.1.50/x', true)).resolves.toBeInstanceOf(URL);
    });
  });
});
