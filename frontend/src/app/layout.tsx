import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Geist_Mono } from "next/font/google";
import "./globals.css";
import QueryProvider from "@/providers/QueryProvider";
import { SidebarProvider } from "@/providers/SidebarProvider";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { UserProvider } from "@/context/UserContext";
import MainLayoutWrapper from "@/components/layout/MainLayoutWrapper";
import { CommandPalette } from "@/components/CommandPalette";
import { AssistantChatbox } from "@/components/AssistantChatbox";
import { CommandPaletteProvider } from "@/providers/CommandPaletteProvider";
import { cn } from "@/lib/utils";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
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
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body
        className={cn(
          "min-h-screen font-sans antialiased",
          jakarta.variable,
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
                  <MainLayoutWrapper>
                    {children}
                  </MainLayoutWrapper>
                  <CommandPalette />
                </CommandPaletteProvider>
                <AssistantChatbox />
                <Toaster />
              </UserProvider>
            </SidebarProvider>
          </ThemeProvider>
        </QueryProvider>
      </body>
    </html>
  )
}
