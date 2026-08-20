'use client'

import { useState, useEffect } from "react"
import { useSidebar } from "@/providers/SidebarProvider"
import { useCommandPalette } from "@/providers/CommandPaletteProvider"
import { useUserContext } from "@/context/UserContext"
import { useTheme } from "next-themes"
import { cn } from "@/lib/utils"
import { 
  Search, 
  PanelLeftClose, 
  PanelLeftOpen, 
  Sun, 
  Moon, 
  Palette, 
  User, 
  LogOut, 
  Settings, 
  LifeBuoy,
} from "lucide-react"
import { NotificationMenu } from "./NotificationMenu"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import Link from "next/link"

export function Header() {
  const { isCollapsed, toggleSidebar, setMobileOpen } = useSidebar()
  const { open: openCommandPalette } = useCommandPalette()
  const { currentUser, logout } = useUserContext()
  const { theme, setTheme } = useTheme()
  const [isScrolled, setIsScrolled] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 6)
    }
    window.addEventListener("scroll", handleScroll, { passive: true })
    handleScroll()
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  return (
    <header
      className={cn(
        "sticky top-0 z-30 h-13 min-h-[52px] w-full px-4 flex items-center justify-between border-b border-border/50 transition-all duration-200 shrink-0",
        isScrolled
          ? "bg-white/95 dark:bg-[#111111]/95 backdrop-blur-md rounded-none shadow-xs"
          : "bg-white dark:bg-[#111111] rounded-t-xl"
      )}
    >
      {/* Left side: Sidebar Toggle + Divider + Search Bar */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Toggle Button for Desktop */}
        <button
          onClick={toggleSidebar}
          className="hidden md:flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
          title={isCollapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
          aria-label="Toggle Sidebar"
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        {/* Toggle Button for Mobile */}
        <button
          onClick={() => setMobileOpen(true)}
          className="flex md:hidden h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
          aria-label="Open Mobile Menu"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>

        <div className="h-4 w-px bg-border/60" />

        {/* Search Bar Trigger */}
        <button
          onClick={openCommandPalette}
          className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg border border-border/70 bg-muted/20 hover:bg-muted/40 text-muted-foreground hover:text-foreground text-sm transition-all w-52 sm:w-64 md:w-80 text-left group"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-foreground transition-colors" />
          <span className="flex-1 text-xs truncate font-normal">Search...</span>
          <kbd className="pointer-events-none hidden sm:inline-flex h-4.5 select-none items-center gap-1 rounded border border-border/60 bg-muted/60 px-1.5 font-mono text-[10px] font-medium text-muted-foreground opacity-100">
            <span className="text-[10px]">⌘</span>K
          </kbd>
        </button>
      </div>

      {/* Right side: Actions + Notifications + Theme Toggle + User */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Get Pro / Badge Link */}
        <Link
          href="/configuracoes"
          className="hidden sm:inline-flex items-center text-xs font-semibold text-purple-600 hover:text-purple-700 dark:text-purple-400 dark:hover:text-purple-300 transition-colors px-2 py-1 rounded-md hover:bg-purple-50 dark:hover:bg-purple-950/30"
        >
          Get Pro
        </Link>

        {/* Notifications */}
        <NotificationMenu />

        {/* Theme Toggle */}
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
          title="Alternar tema claro/escuro"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>

        {/* Palette / Customizer icon */}
        <button
          onClick={openCommandPalette}
          className="hidden sm:flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
          title="Personalizar visual"
        >
          <Palette className="h-4 w-4" />
        </button>

        <div className="h-4 w-px bg-border/60 mx-0.5" />

        {/* User Profile Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 rounded-full p-0.5 hover:ring-2 hover:ring-border/60 transition-all cursor-pointer">
              <Avatar className="h-7 w-7 border border-border/40">
                <AvatarImage src={currentUser?.avatar} className="object-cover" />
                <AvatarFallback className="text-[11px] font-semibold bg-muted text-foreground">
                  {currentUser?.name?.[0]?.toUpperCase() || 'U'}
                </AvatarFallback>
              </Avatar>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-1">
                <p className="text-sm font-medium leading-none text-foreground">{currentUser?.name || 'Usuário'}</p>
                <p className="text-xs leading-none text-muted-foreground truncate">{currentUser?.email}</p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/configuracoes?tab=perfil" className="flex items-center gap-2 cursor-pointer">
                <User className="h-4 w-4" />
                <span>Perfil</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/configuracoes" className="flex items-center gap-2 cursor-pointer">
                <Settings className="h-4 w-4" />
                <span>Configurações</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/suporte" className="flex items-center gap-2 cursor-pointer">
                <LifeBuoy className="h-4 w-4" />
                <span>Suporte</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={logout} className="flex items-center gap-2 text-rose-500 hover:text-rose-600 cursor-pointer">
              <LogOut className="h-4 w-4" />
              <span>Sair</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
