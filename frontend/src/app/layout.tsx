import type { Metadata, Viewport } from "next";
import { Theme as AstryxTheme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import QueryProvider from "@/providers/QueryProvider";
import { SidebarProvider } from "@/providers/SidebarProvider";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { UserProvider } from "@/context/UserContext";
import { SandboxProvider } from "@/providers/SandboxProvider";
import MainLayoutWrapper from "@/components/layout/MainLayoutWrapper";

import { CommandPaletteProvider } from "@/providers/CommandPaletteProvider";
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
});

export const metadata: Metadata = {
  title: "Pareto 2.0",
  description: "Sistema Operacional do Economista",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const clarityProjectId = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID;

  return (
    <ClerkProvider localization={ptBR}>
      <html lang="pt-BR" data-astryx-theme="neutral" suppressHydrationWarning>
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
          className={cn(
            "min-h-screen font-sans antialiased",
            geist.variable,
            geistMono.variable
          )}
          suppressHydrationWarning
        >
          <QueryProvider>
            <ThemeProvider
              attribute="class"
              defaultTheme="light"
              enableSystem={false}
              disableTransitionOnChange
            >
              <SidebarProvider>
                <UserProvider>
                  <CommandPaletteProvider>
                    <SandboxProvider>
                      <MainLayoutWrapper>
                        <AstryxTheme theme={neutralTheme}>
                          {children}
                        </AstryxTheme>
                      </MainLayoutWrapper>
                    </SandboxProvider>
                  </CommandPaletteProvider>
                  <Toaster />
                </UserProvider>
              </SidebarProvider>
             </ThemeProvider>
          </QueryProvider>
        </body>
      </html>
    </ClerkProvider>
  )
}
