import { NextResponse, type NextRequest } from "next/server";

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";

// Rotas e prefixos permitidos no Beta Teste
const BETA_ALLOWED_PREFIXES = [
  "/login",
  "/api",
  "/home",
  "/finance",
  "/settings",
  "/help",
  "/reuniao",
];

const BETA_ALLOWED_EXACT = ["/", "/sales", "/sales/simulator"];

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Proteção Feature Toggle do Beta
  if (IS_BETA && !pathname.startsWith("/api")) {
    const isPrefixAllowed = BETA_ALLOWED_PREFIXES.some((prefix) =>
      pathname.startsWith(prefix),
    );
    const isExactAllowed = BETA_ALLOWED_EXACT.includes(pathname);

    if (!isPrefixAllowed && !isExactAllowed) {
      // Em caso de bloqueio, manda para /home
      return NextResponse.redirect(new URL("/home?blocked=beta", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Match all routes except static files, favicon, etc.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
