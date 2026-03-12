import { betterAuth } from "better-auth";

export const auth = betterAuth({
    database: {
        provider: "postgresql",
        url: process.env.DATABASE_URL as string,
    },
    emailAndPassword: {
        enabled: true,
    },
});

// Production Build Trigger: 2026-03-12