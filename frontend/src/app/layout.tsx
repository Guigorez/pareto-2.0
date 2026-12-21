import type { Metadata, Viewport } from "next";
import dynamic from "next/dynamic";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import QueryProvider from "@/providers/QueryProvider";
import { SidebarProvider } from "@/providers/SidebarProvider";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { UserProvider } from "@/context/UserContext";
import { PresenceProvider } from "@/context/PresenceContext";
import { RealtimeSyncProvider } from "@/providers/RealtimeSyncProvider";
import MainLayoutWrapper from "@/components/layout/MainLayoutWrapper";
import { DesktopConnection } from "@/components/aurora/DesktopConnection";

import { CommandPaletteProvider } from "@/providers/CommandPaletteProvider";
import { SandboxProvider } from "@/providers/SandboxProvider";
import { SpreadsheetWorkbenchProvider } from "@/components/aurora/SpreadsheetWorkbenchContext";
import { cn } from "@/lib/utils";
import Script from "next/script";
import { ClerkProvider } from '@clerk/nextjs'
import { ptBR } from "@clerk/localizations/pt-BR";

// The desktop shell is only part of the Tauri bundle. Keeping the dynamic
// import behind the build-time flag avoids eagerly shipping the shell on web.
const DesktopShell =
  process.env.NEXT_PUBLIC_TAURI_BUILD === "1"
    ? dynamic(() =>
        import("@/features/desktop/desktop-shell").then((mod) => mod.DesktopShell),
      )
    : null;

const clerkLocalization: typeof ptBR = {
  ...ptBR,
  socialButtonsBlockButton: "Continuar com {{provider|titleize}}",
  signIn: {
    ...ptBR.signIn,
    start: {
      ...ptBR.signIn?.start,
      title: "Bem-vindo de volta",
      subtitle: "Acesse sua conta para continuar no Pareto Aurora",
      actionText: "Não tem acesso?",
      actionLink: "Solicitar ao administrador",
    },
    password: {
      ...ptBR.signIn?.password,
      title: "Digite sua senha",
      subtitle: "Informe sua senha para entrar no Pareto Aurora",
    },
    emailCode: {
      ...ptBR.signIn?.emailCode,
      title: "Verifique seu e-mail",
      subtitle: "para continuar no Pareto Aurora",
    },
    emailLink: {
      ...ptBR.signIn?.emailLink,
      title: "Verifique seu e-mail",
      subtitle: "para continuar no Pareto Aurora",
    },
  },
};

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: process.env.NEXT_PUBLIC_TAURI_BUILD === "1" ? "Pareto Aurora" : "Pareto Nala",
  description: "Plataforma operacional e colaborativa Pareto",
  manifest: "/aurora/pareto.webmanifest",
  appleWebApp: { capable: true, title: "Pareto", statusBarStyle: "black-translucent" },
  icons: { apple: "/aurora/pareto-256.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Keep user zoom available for low-vision users and browser accessibility.
  // `viewport-fit=cover` lets the shell opt into safe-area padding on notched
  // devices without changing the desktop layout.
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(max-width: 767px)", color: "#272336" },
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const clarityProjectId = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID;
  const safeClarityProjectId =
    clarityProjectId && /^[a-zA-Z0-9]+$/.test(clarityProjectId)
      ? clarityProjectId
      : null;

  return (
    <ClerkProvider localization={clerkLocalization}>
      <html
        lang="pt-BR"
        className={cn(geist.variable, geistMono.variable)}
        suppressHydrationWarning
      >
        <head>
          {safeClarityProjectId && (
            <Script
              id="microsoft-clarity"
              strategy="afterInteractive"
              dangerouslySetInnerHTML={{
                __html: `
                  (function(c,l,a,r,i,t,y){
                      c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
                      t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
                      y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
                  })(window, document, "clarity", "script", "${safeClarityProjectId}");
                `,
              }}
            />
          )}
        </head>
        <body
          className="min-h-dvh font-sans antialiased aurora-theme-transition"
          suppressHydrationWarning
        >
          <QueryProvider>
            <ThemeProvider
              attribute="class"
              defaultTheme="light"
              themes={["light", "dark"]}
              enableSystem={false}
            >
              <SidebarProvider>
                <UserProvider>
                  <PresenceProvider>
                    <RealtimeSyncProvider>
                      <CommandPaletteProvider>
                        <SandboxProvider>
                          {process.env.NEXT_PUBLIC_TAURI_BUILD === "1" && <DesktopConnection />}
                          <SpreadsheetWorkbenchProvider>
                            {DesktopShell
                              ? <DesktopShell>{children}</DesktopShell>
                              : <MainLayoutWrapper>{children}</MainLayoutWrapper>}
                          </SpreadsheetWorkbenchProvider>
                        </SandboxProvider>
                      </CommandPaletteProvider>
                      <Toaster />
                    </RealtimeSyncProvider>
                  </PresenceProvider>
                </UserProvider>
              </SidebarProvider>
            </ThemeProvider>
          </QueryProvider>
        </body>
      </html>
    </ClerkProvider>
  )
}
