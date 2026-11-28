import "dotenv/config";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("TEST_DATABASE_URL must be set to run tests (it gets truncated!)");
if (url === process.env.DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL must differ from DATABASE_URL: tests truncate all tables");
}
// Route handlers read DATABASE_URL via getDb(); point them at the test DB.
process.env.DATABASE_URL = url;
