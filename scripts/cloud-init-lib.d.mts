export declare const CATALOG_SEED_FILE: string;
export declare const SQL_INIT_FILES: readonly string[];

export interface DbInitConfig {
  databaseUrl: string;
  force: boolean;
  skipSeed: boolean;
}

export interface R2SyncConfig {
  bucketName: string;
  s3Endpoint: string;
  publicBaseUrl: string;
  localRoot: string;
}

export declare function resolveDbInitConfig(
  env?: Record<string, string | undefined>,
  argv?: string[],
): DbInitConfig;

export declare function resolveR2SyncConfig(env?: Record<string, string | undefined>): R2SyncConfig;
