const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://cy_admin:cy_dev_password@localhost:5432/cy_ecommerce_test";

// Force getDb() inside API route handlers to target the isolated test database
process.env.DATABASE_URL = TEST_DB_URL;
