'use client'

import { useState, useEffect } from "react"
import { useSidebar } from "@/providers/SidebarProvider"
import { useUserContext } from "@/context/UserContext"
import { cn } from "@/lib/utils"
import { 
  PanelLeftClose, 
  PanelLeftOpen, 
  ChevronsUpDown,
  User, 
  LogOut, 
  Settings, 
} from "lucide-react"
import { NotificationMenu } from "./NotificationMenu"
import { SandboxMenu } from "./SandboxMenu"
import { ThemeCustomizer } from "./ThemeCustomizer"
import { MarketSourcingHeaderTicker } from "./MarketSourcingHeaderTicker"
import { OnlineUsersPresence } from "./OnlineUsersPresence"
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

const getCompanyLogo = (slugOrName?: string) => {
  const name = slugOrName?.toLowerCase() || '';
  if (name.includes('animo')) return '/animoshop-logo.png';
  if (name.includes('novoon')) return '/novooon-logo.png';
  return '/novooon-logo.png';
};

export function Header() {
  const { isCollapsed, toggleSidebar, setMobileOpen } = useSidebar()
  const { currentUser, logout, companies, activeCompany, handleCompanySwitch } = useUserContext()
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
        "sticky top-0 z-30 h-14 min-h-14 w-full shrink-0 px-3 sm:px-4 flex items-center justify-between border-b border-border transition-[background-color,box-shadow] duration-200 pt-[env(safe-area-inset-top)]",
        isScrolled
          ? "bg-card/95 backdrop-blur-md rounded-none"
          : "bg-card rounded-t-xl"
      )}
    >
      {/* Left side: Sidebar Toggle + Company Selector */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        {/* Toggle Button for Desktop */}
        <button
          type="button"
          onClick={toggleSidebar}
          className="hidden md:flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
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
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex md:hidden h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
          aria-label="Abrir menu"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>

        {/* Company Selector */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className="flex items-center gap-2 rounded-lg hover:bg-muted/60 px-2 py-1.5 text-left border border-transparent hover:border-border/50 transition-all cursor-pointer group"
              aria-label="Selecionar organização"
            >
              <Avatar className="w-5 h-5 rounded-full shrink-0">
                <AvatarImage src={getCompanyLogo(activeCompany?.slug || activeCompany?.name)} />
                <AvatarFallback className="rounded-full text-[10px]">CO</AvatarFallback>
              </Avatar>
              <span className="text-[13px] font-semibold truncate text-foreground leading-tight max-w-[140px] sm:max-w-[200px]">
                {activeCompany ? (activeCompany.trading_name || activeCompany.name) : "Organização"}
              </span>
              <ChevronsUpDown className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground shrink-0" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-[200px]">
            {companies?.map((company) => (
              <DropdownMenuItem
                key={company.id}
                onClick={() => handleCompanySwitch(company.slug)}
                className="flex items-center gap-2 cursor-pointer"
              >
                <Avatar className="w-5 h-5 rounded-full">
                  <AvatarImage src={getCompanyLogo(company.slug || company.name)} />
                  <AvatarFallback className="rounded-full text-[10px]">CO</AvatarFallback>
                </Avatar>
                <span className="truncate text-[13px]">{company.trading_name || company.name}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Right side: Live Market Indicators + Actions + Sandbox + Notifications + Customizer + User */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Live USD/BRL Quote & China Time Ticker (Opção 3 Fintech Clean) */}
        <div className="hidden md:block">
          <MarketSourcingHeaderTicker />
        </div>

        {/* Online Members (Teams-style Facepile) */}
        <OnlineUsersPresence />

        <div className="hidden md:block h-4 w-px bg-border/60 mx-0.5" />

        {/* Sandbox Test Mode Trigger */}
        <div className="hidden md:block">
          <SandboxMenu />
        </div>

        {/* Notifications */}
        <NotificationMenu />

        {/* Advanced Theme Customizer */}
        <div className="hidden md:block">
          <ThemeCustomizer />
        </div>

        <div className="hidden md:block h-4 w-px bg-border/60 mx-0.5" />

        {/* User Profile Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button aria-label="Abrir menu do usuário" className="flex h-11 w-11 items-center justify-center rounded-full p-0.5 hover:ring-2 hover:ring-border/60 transition-colors cursor-pointer">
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
