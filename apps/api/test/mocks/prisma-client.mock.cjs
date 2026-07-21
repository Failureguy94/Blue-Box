/**
 * Jest stub for the generated Prisma client.
 * The real generated client uses `import.meta`, which the CJS jest
 * transform cannot parse. Unit tests never hit a real database, so a
 * minimal class is enough.
 */
class PrismaClient {
  async $connect() {}
  async $disconnect() {}
  async $transaction(ops) {
    return Promise.all(ops);
  }
}

module.exports = { PrismaClient };
