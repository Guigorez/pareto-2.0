import { betterAuth } from "better-auth";
import { Pool } from "pg";

export const auth = betterAuth({
    database: new Pool({
        // Fallback for Vercel build time if env variable is surprisingly missing
        connectionString: process.env.DATABASE_URL || "postgres://dummy:dummy@localhost/dummy"
    }),
    emailAndPassword: {
        enabled: true,
    },
});