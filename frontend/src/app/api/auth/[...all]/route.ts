import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

const handler = toNextJsHandler(auth);

export const GET = async (req: Request) => {
    return handler.GET(req);
};

export const POST = async (req: Request) => {
    return handler.POST(req);
};
