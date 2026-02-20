import { NextResponse, type NextRequest } from "next/server";

/**
 * Middleware para proteção de rotas no Next.js
 * Redireciona usuários não autenticados para /login
 */
export async function middleware(request: NextRequest) {
    // Better Auth armazena o token de sessão neste cookie por padrão
    const sessionToken = request.cookies.get("better-auth.session_token")?.value;

    const isAuthRoute = request.nextUrl.pathname.startsWith("/login");
    const isApiAuthRoute = request.nextUrl.pathname.startsWith("/api/auth");

    // Se não há token de sessão e tenta acessar rota privada
    if (!sessionToken && !isAuthRoute && !isApiAuthRoute) {
        return NextResponse.redirect(new URL("/login", request.url));
    }

    // Se já está logado e tenta ir para login, manda pra home (ou dashboard)
    // Comentado para evitar looping caso o cookie exista mas seja inválido no backend
    /*
    if (sessionToken && isAuthRoute) {
        return NextResponse.redirect(new URL("/", request.url));
    }
    */

    return NextResponse.next();
}

export const config = {
    matcher: [
        // Match all routes except static files, favicon, etc.
        "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"
    ],
};
