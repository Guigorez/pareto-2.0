import { auth } from "./src/lib/auth";

async function main() {
    console.log("Starting user creation...");
    try {
        const res = await auth.api.signUpEmail({
            body: {
                email: "test@animoshop.com.br",
                password: "password123",
                name: "Test User",
            }
        });
        console.log("Success:", res);
    } catch (e) {
        console.error("Error creating user:", e);
    }
}
main();
