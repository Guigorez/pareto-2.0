"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { Plus, DollarSign, Edit2, Landmark, Ship } from "lucide-react";
import { BareButton, Button } from "@/components/ui/button";
import { StatusDot } from "@/components/ui/status-dot";
import { cn } from "@/lib/utils";
import type { BankAccount } from "@/types/finance";

export type { BankAccount };

interface TreasuryAccountCardProps {
  accounts: BankAccount[];
  activeAccountIdx: number;
  onSelectAccount: (idx: number) => void;
  showBalances: boolean;
  totalBankBalance: number;
  onAddAccount: () => void;
  onEditAccount: (account: BankAccount) => void;
  onAdjustBalance: (account: BankAccount) => void;
  onLaunchImport?: () => void;
  formatCurrency: (val: number) => string;
}

export function TreasuryAccountCard({
  accounts,
  activeAccountIdx,
  onSelectAccount,
  showBalances,
  totalBankBalance,
  onAddAccount,
  onEditAccount,
  onAdjustBalance,
  onLaunchImport,
  formatCurrency,
}: TreasuryAccountCardProps) {
  const currentAccount = accounts[activeAccountIdx] || accounts[0];

  if (!currentAccount) return null;

  // Percentage of total liquidity held in this account
  const percentOfTotal =
    totalBankBalance > 0
      ? Math.max(0, Math.min(100, (currentAccount.balance / totalBankBalance) * 100))
      : 0;

  // Clean masked account number display (e.g. •••• 7788)
  const formatAccountNumber = (raw: string) => {
    if (!raw) return "•••• 0000";
    const cleaned = raw.replace(/[^\d]/g, "");
    if (cleaned.length >= 4) {
      return `•••• ${cleaned.slice(-4)}`;
    }
    return raw;
  };

  const accountAccentColor = currentAccount.color || "#3b82f6";

  return (
    <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-5 shadow-xs space-y-4">
      {/* ── 1. Header do Módulo ── */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
            <Landmark className="w-4 h-4 text-indigo-500" />
            <span>Tesouraria & Contas</span>
          </h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Contas bancárias e liquidez ativa
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={onAddAccount}
          className="gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nova Conta</span>
        </Button>
      </div>

      {/* ── 2. Seletor de Contas em Pills (quando há múltiplas contas) ── */}
      {accounts.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {accounts.map((acc, idx) => {
            const isActive = activeAccountIdx === idx;
            return (
              <BareButton
                key={acc.id}
                type="button"
                onClick={() => onSelectAccount(idx)}
                className={cn(
                  "flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-all shrink-0 cursor-pointer border",
                  isActive
                    ? "bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-950 dark:border-white font-semibold"
                    : "bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted/80 border-border/60 font-medium"
                )}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: acc.color || "#64748b" }}
                />
                <span className="truncate max-w-[100px]">{acc.bankName}</span>
                <span
                  className={cn(
                    "text-[10px] tabular-nums font-mono",
                    isActive
                      ? "text-zinc-300 dark:text-zinc-600"
                      : "text-muted-foreground"
                  )}
                >
                  {showBalances ? formatCurrency(acc.balance) : "••••"}
                </span>
              </BareButton>
            );
          })}
        </div>
      )}

      {/* ── 3. Hero Card de Tesouraria Integrado (Estilo Obsidian Fintech) ── */}
      <div
        className="rounded-xl p-5 text-white border border-zinc-800 relative overflow-hidden transition-all duration-300"
        style={{
          background: `radial-gradient(circle at 85% 15%, ${accountAccentColor}28 0%, transparent 60%), #09090b`,
        }}
      >
        {/* Hairline highlight no topo */}
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />

        {/* Linha Superior: Logo do Banco + Nome + Identificador */}
        <div className="flex items-start justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3">
            {/* Logo do Banco em container nítido */}
            <div className="card-surface-elevated w-10 h-10 rounded-xl bg-white flex items-center justify-center p-2 border border-white/20 shrink-0">
              {currentAccount.logoUrl ? (
                <Image
                  src={currentAccount.logoUrl}
                  alt={currentAccount.bankName}
                  width={32}
                  height={32}
                  unoptimized
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="font-bold font-mono text-xs text-zinc-950">
                  {currentAccount.logo || currentAccount.bankName.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>

            <div className="min-w-0">
              <h4 className="font-semibold text-sm text-white tracking-tight leading-tight truncate">
                {currentAccount.bankName}
              </h4>
              <p className="text-xs text-zinc-400 truncate mt-0.5">
                {currentAccount.description || "Conta Corrente Operacional"}
              </p>
            </div>
          </div>

          {/* Badges de Identificação e Status */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-[11px] text-zinc-300 bg-white/5 border border-white/10 px-2 py-0.5 rounded-md tabular-nums">
              {formatAccountNumber(currentAccount.accountNumber)}
            </span>
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-semibold">
              <StatusDot variant="online" size="sm" />
              <span>Ativa</span>
            </div>
          </div>
        </div>

        {/* Bloco Central: Saldo em Dinheiro & Proporção */}
        <div className="my-5 relative z-10 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-zinc-400">
              Saldo em Conta
            </span>
            {totalBankBalance > 0 && (
              <span className="text-zinc-400 font-medium tabular-nums">
                {percentOfTotal.toFixed(1)}% da liquidez em bancos
              </span>
            )}
          </div>

          <div className="text-2xl sm:text-3xl font-bold font-mono text-white tracking-tight tabular-nums">
            {showBalances ? formatCurrency(currentAccount.balance) : "R$ ••••••••"}
          </div>

          {/* Mini barra de proporção sutil */}
          {totalBankBalance > 0 && (
            <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden mt-2">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${percentOfTotal}%`,
                  backgroundColor: accountAccentColor,
                }}
              />
            </div>
          )}
        </div>

        {/* Linha Inferior: Ações Rápidas Integradas */}
        <div className="border-t border-white/10 pt-3.5 relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onAdjustBalance(currentAccount)}
            className="h-8 text-xs font-medium bg-white/10 hover:bg-white/15 text-white border border-white/10 rounded-lg gap-1.5 cursor-pointer transition-colors"
          >
            <DollarSign className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Ajustar</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => onEditAccount(currentAccount)}
            className="h-8 text-xs font-medium bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10 rounded-lg gap-1.5 cursor-pointer transition-colors"
          >
            <Edit2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <span>Editar</span>
          </Button>

          {onLaunchImport && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onLaunchImport}
              className="h-8 text-xs font-medium bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 rounded-lg gap-1.5 cursor-pointer transition-colors"
            >
              <Ship className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span>Importação</span>
            </Button>
          )}

          <Link href="/financeiro/lancamentos?create=true" className="w-full">
            <Button
              size="sm"
              className="h-8 w-full text-xs font-semibold bg-white text-zinc-950 hover:bg-zinc-100 rounded-lg gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-zinc-950 shrink-0" />
              <span>Lançar</span>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
