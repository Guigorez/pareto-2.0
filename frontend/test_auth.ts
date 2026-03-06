import { betterAuth } from "better-auth";
import Database from "better-sqlite3";
const db = new Database("../backend/pareto_app.db");
const auth = betterAuth({
    database: db,
    emailAndPassword: { enabled: true },
});
async function go() {
    try {
        console.log("running...")
        await auth.api.signUpEmail({
            body: {
                email: "admin_test@animoshop.com.br",
                password: "password123",
                name: "Admin Restore"
            }
        });
        console.log("Created successfully!");
    } catch(e) {
        console.log("ERR:", e);
    }
}
go();
