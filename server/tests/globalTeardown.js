// Jest globalTeardown (main process): stop the in-memory MongoDB.
export default async function globalTeardown() {
  if (globalThis.__MONGOD__) {
    await globalThis.__MONGOD__.stop();
    globalThis.__MONGOD__ = undefined;
  }
}
