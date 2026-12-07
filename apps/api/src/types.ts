import type { UserRole } from "@pos/shared";
import type { Database } from "./db/client.js";

export interface AppBindings {
  DATABASE_URL: string;
  SESSION_SECRET: string;
  APP_ORIGIN?: string;
  ASSETS?: Fetcher;
}

export interface AuthUser {
  id: number;
  fullName: string;
  username: string;
  role: UserRole;
}

export interface AppVariables {
  db: Database;
  user?: AuthUser;
}

export interface AppEnv {
  Bindings: AppBindings;
  Variables: AppVariables;
}
