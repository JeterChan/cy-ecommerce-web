export declare const SQL_INIT_FILES: readonly string[];

export interface DbInitConfig {
  databaseUrl: string;
  force: boolean;
}

export interface R2SyncConfig {
  bucketName: string;
  s3Endpoint: string;
  publicBaseUrl: string;
  localRoot: string;
}

export interface BuildR2SyncArgsOptions {
  localRoot: string;
  bucketName: string;
  s3Endpoint: string;
  dryRun?: boolean;
}

export declare function isWhitelistedMediaPath(relativePath: string): boolean;

export declare function buildR2SyncArgs(options: BuildR2SyncArgsOptions): string[];

export declare function resolveDbInitConfig(
  env?: Record<string, string | undefined>,
  argv?: string[],
): DbInitConfig;

export declare function resolveR2SyncConfig(env?: Record<string, string | undefined>): R2SyncConfig;
