import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import QueryProvider from "@/providers/QueryProvider";
import { SidebarProvider } from "@/providers/SidebarProvider";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { UserProvider } from "@/context/UserContext";
import { PresenceProvider } from "@/context/PresenceContext";
import MainLayoutWrapper from "@/components/layout/MainLayoutWrapper";

import { CommandPaletteProvider } from "@/providers/CommandPaletteProvider";
import { SandboxProvider } from "@/providers/SandboxProvider";
import { cn } from "@/lib/utils";
import Script from "next/script";
import { ClerkProvider } from '@clerk/nextjs'
import { ptBR } from "@clerk/localizations";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pareto 2.0",
  description: "Sistema Operacional do Economista",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Keep user zoom available for low-vision users and browser accessibility.
  // `viewport-fit=cover` lets the shell opt into safe-area padding on notched
  // devices without changing the desktop layout.
  viewportFit: "cover",
  themeColor: [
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

  return (
    <ClerkProvider localization={ptBR}>
      <html
        lang="pt-BR"
        className={cn(geist.variable, geistMono.variable)}
        suppressHydrationWarning
      >
        <head>
          {clarityProjectId && (
            <Script
              id="microsoft-clarity"
              strategy="afterInteractive"
              dangerouslySetInnerHTML={{
                __html: `
                  (function(c,l,a,r,i,t,y){
                      c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
                      t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
                      y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
                  })(window, document, "clarity", "script", "${clarityProjectId}");
                `,
              }}
            />
          )}
        </head>
        <body
          className="min-h-dvh font-sans antialiased"
          suppressHydrationWarning
        >
          <QueryProvider>
            <ThemeProvider
              attribute="class"
              defaultTheme="light"
              themes={["light", "dark"]}
              enableSystem={false}
              disableTransitionOnChange
            >
              <SidebarProvider>
                <UserProvider>
                  <PresenceProvider>
                    <CommandPaletteProvider>
                      <SandboxProvider>
                        <MainLayoutWrapper>
                          {children}
                        </MainLayoutWrapper>
                      </SandboxProvider>
                    </CommandPaletteProvider>
                    <Toaster />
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
