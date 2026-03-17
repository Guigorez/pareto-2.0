import { betterAuth } from "better-auth";
import { magicLink } from "better-auth/plugins";
import { Pool } from "pg";
import Database from "better-sqlite3";
import path from "path";

const getDatabaseConfig = () => {
    const url = process.env.DATABASE_URL || "";
    console.log("[Better Auth] DATABASE_URL detectada:", url);
    
    // Se for PostgreSQL (URL completa com protocolo postgres ou neon)
    if (url.startsWith("postgres://") || url.startsWith("postgresql://") || url.includes("neon.tech")) {
        console.log("[Better Auth] Configurando driver PostgreSQL (pg.Pool)");
        return new Pool({
            connectionString: url
        });
    }

    // Se for SQLite (desenvolvimento local)
    // Se não começar com postgres, assumimos que é SQLite se o arquivo existir ou o caminho for de arquivo
    console.log("[Better Auth] Configurando driver SQLite (better-sqlite3)");
    
    // Removemos o prefixo se existir e resolvemos o caminho relativo ao projeto
    const cleanPath = url.replace("sqlite://", "");
    const absolutePath = path.isAbsolute(cleanPath) 
        ? cleanPath 
        : path.resolve(process.cwd(), cleanPath);
        
    console.log("[Better Auth] Caminho do banco SQLite:", absolutePath);
    return new Database(absolutePath);
};

export const auth = betterAuth({
    database: getDatabaseConfig(),
    baseURL: process.env.BETTER_AUTH_URL,
    session: {
        expiresIn: 60 * 60 * 24 * 30, // 30 days
    },
    account: {
        accountLinking: {
            enabled: true,
            trustedProviders: ["microsoft"],
        },
    },
    socialProviders: {
        microsoft: {
            clientId: process.env.MICROSOFT_CLIENT_ID || "",
            clientSecret: process.env.MICROSOFT_CLIENT_SECRET || "",
            tenantId: process.env.MICROSOFT_TENANT_ID || "",
            // Restricted to @animoshop.com.br
            async mapUser(user: any) {
                if (!user.email.toLowerCase().endsWith("@animoshop.com.br")) {
                    throw new Error("Apenas e-mails @animoshop.com.br são permitidos.");
                }
                return user;
            }
        }
    }
});