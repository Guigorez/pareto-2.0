"use client";
import React, { useEffect } from "react";
import Script from "next/script";

export default function VisualPadrao() {
  useEffect(() => {
    // Initialization logic if necessary
  }, []);

  return (
    <div className="flex h-screen overflow-hidden text-slate-700 bg-[#f9f9f9] gap-6 w-full">
      <style dangerouslySetInnerHTML={{ __html: `
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
    }
    .sidebar-item:hover {
      background-color: #f1f5f9;
    }
    .sidebar-item.active {
      background-color: #ffffff;
      color: #0f172a;
      font-weight: 500;
    }
    .metric-card {
      border-right: none;
    }
  ` }} />
      <Script src="https://cdn.tailwindcss.com?plugins=forms,container-queries" strategy="beforeInteractive" />
      <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet" />
      {/* Body Content */}
      
{/*  BEGIN: Sidebar  */}
<aside className="bg-transparent flex flex-col justify-between h-full flex-shrink-0 w-48 px-2 pl-4" data-purpose="sidebar">
<div className="overflow-y-auto h-full scrollbar-hide py-4">{/*  Workspace Selector  */}
<div className="flex items-center justify-between mb-8"><button className="flex items-center justify-between w-full bg-white rounded-lg py-2.5 text-sm font-medium shadow-sm hover:shadow-md transition-shadow">Novoon<i className="fas fa-chevron-down text-slate-400 text-xs ml-2"></i></button><button className="ml-2 text-slate-400 hover:text-slate-600 bg-white p-2.5 rounded-lg shadow-sm hover:shadow-md transition-shadow"><i className="fas fa-bars"></i></button></div>
{/*  Search  */}
<div className="relative mb-8">
<div className="absolute inset-y-0 left-0 flex items-center pointer-events-none pl-3">
<i className="fas fa-search text-slate-400 text-sm"></i>
</div>
<input className="block w-full py-2.5 border-none shadow-sm rounded-lg leading-5 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 sm:text-sm pl-7 pr-4" placeholder="Pesquisar..." type="text" />
<div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
<span className="text-slate-400 text-xs px-1.5 py-0.5">⌘ K</span>
</div>
</div>
{/*  Navigation Links  */}
<nav className="space-y-1.5">{/*  Top Level Items  */}
<a className="sidebar-item flex items-center py-2.5 rounded-lg text-sm text-slate-600 mb-1 px-2" href="#">
  <i className="fas fa-home w-5 text-center mr-3 text-slate-400"></i> Home
</a>
<a className="sidebar-item flex items-center py-2.5 rounded-lg text-sm text-slate-600 mb-4 px-2" href="#">
  <i className="far fa-check-square w-5 text-center mr-3 text-slate-400"></i> Tarefas
</a>

{/*  Vendas Group  */}
<div className="space-y-1">
  <button className="w-full flex items-center justify-between py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider hover:text-slate-600 transition-colors">
    <span className="">Vendas</span>
    <i className="fas fa-chevron-down text-[10px]"></i>
  </button>
  <div className="space-y-1">
    <a className="sidebar-item active flex items-center py-2.5 rounded-lg text-sm mb-1 shadow-sm font-medium px-2 bg-slate-100" href="#">
  <i className="fas fa-home w-5 text-center mr-3 text-slate-700"></i> Home
</a>
    <a className="sidebar-item flex items-center py-2.5 rounded-lg text-sm text-slate-600 px-2" href="#">
      <i className="fas fa-box w-5 text-center mr-3 text-slate-400"></i> Painel de Produto
    </a>
    
    
    
    
    
  </div>
</div>

{/*  Assistência Técnica Group  */}
<div className="space-y-1 mt-4">
  <button className="w-full flex items-center justify-between py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider hover:text-slate-600 transition-colors">
    <span className="">Assistência Técnica</span>
    <i className="fas fa-chevron-down text-[10px]"></i>
  </button>
  <div className="space-y-1">
    
  </div>
</div>

{/*  Financeiro Group  */}
<div className="space-y-1 mt-4">
  
  <div className="space-y-1">
    
    
    
    
    
  </div>
</div>

{/*  Compras Group  */}


{/*  Compras Group  */}
<div className="space-y-1 mt-4">
  <button className="w-full flex items-center justify-between py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider hover:text-slate-600 transition-colors">
    <span className="">Compras</span>
    <i className="fas fa-chevron-down text-[10px]"></i>
  </button>
  <div className="space-y-1">
    
    
    
  </div>
</div></nav></div>
{/*  User Profile  */}
<div className="pt-0 px-2 mt-auto"><div className="pt-0 px-2">
  <div className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"><div className="flex items-center gap-3 flex-1">
      <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0">
        <img src="https://lh3.googleusercontent.com/aida-public/AB6AXuAhw4cdKkIhtLj9GzamVVpIYaEVcp9hCROHNpJQcyzSw8CwthzmNtjqXQdVXlplOtEH0dDEr5rHrTyH0Lh3BpbzMundLN13LC3TWhnefVs6BcgMeARnGGQ1iT3YSZR5bsMUPBsMMTiew8qo32a37cF4HCszD6AtdnuJDJYnlm6o_j-qbHQk-HGr8p-BUDyB7r7FS_1SvYHIe5BvEr5jEIWwlbaD6UluXvs2kkBoBr7G5rX19tnvGVr5" alt="Guilherme Andrade" className="w-full h-full object-cover rounded-full" />
      </div>
      <div className="flex flex-col">
        <span className="text-sm font-semibold text-slate-700 leading-tight">Guilherme</span>
        <span className="text-xs text-slate-400">Pro</span>
      </div>
    </div>
    </div>
</div></div>
</aside>
{/*  BEGIN: Main Content Area  */}
{/*  BEGIN: Main Content Area  */}
<main className="flex-1 overflow-y-auto bg-transparent pr-4 lg:pr-6 py-8 pl-6" data-purpose="main-content">
<div className="max-w-7xl mx-auto bg-white rounded-xl p-8 shadow-sm">
{/*  Top Metrics Cards  */}
<section className="mb-6" data-purpose="metrics-summary">
<div className="grid grid-cols-1 md:grid-cols-5 gap-4">
<div className="bg-white rounded-xl p-6 shadow-sm animate-pulse"><div className="h-2 w-16 bg-slate-100 rounded mb-4"></div><div className="h-8 w-24 bg-slate-200/50 rounded"></div></div>
<div className="bg-white rounded-xl p-6 shadow-sm animate-pulse"><div className="h-2 w-16 bg-slate-100 rounded mb-4"></div><div className="h-8 w-24 bg-slate-200/50 rounded"></div></div>
<div className="bg-white rounded-xl p-6 shadow-sm animate-pulse"><div className="h-2 w-16 bg-slate-100 rounded mb-4"></div><div className="h-8 w-24 bg-slate-200/50 rounded"></div></div>
<div className="bg-white rounded-xl p-6 shadow-sm animate-pulse"><div className="h-2 w-16 bg-slate-100 rounded mb-4"></div><div className="h-8 w-24 bg-slate-200/50 rounded"></div></div>
<div className="bg-white rounded-xl p-6 shadow-sm animate-pulse"><div className="h-2 w-16 bg-slate-100 rounded mb-4"></div><div className="h-8 w-24 bg-slate-200/50 rounded"></div></div>
</div>
</section>
{/*  Toggle Charts Button  */}
<div className="flex justify-end mb-6">

</div>
{/*  Charts and Lists Area  */}
<section className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8" data-purpose="charts-and-lists">
{/*  Tendência de Receita Chart  */}

{/*  Right Side Lists  */}
<div className="space-y-8">
{/*  Canais Principais  */}
<div className="bg-white rounded-xl shadow-sm p-6 md:p-8"><div className="flex justify-between items-center mb-6"><div className="h-3 w-24 bg-slate-100 rounded"></div><div className="h-6 w-32 bg-slate-50 rounded-lg"></div></div><div className="space-y-4 animate-pulse"><div className="flex justify-between items-center"><div className="h-3 w-20 bg-slate-100 rounded"></div><div className="h-3 w-24 bg-slate-50 rounded"></div></div><div className="flex justify-between items-center"><div className="h-3 w-16 bg-slate-100 rounded"></div><div className="h-3 w-24 bg-slate-50 rounded"></div></div></div></div>
{/*  Top Cidades  */}
<div className="bg-white rounded-xl shadow-sm p-6 md:p-8"><div className="flex justify-between items-center mb-6"><div className="h-3 w-20 bg-slate-100 rounded"></div><div className="h-6 w-24 bg-slate-50 rounded-lg"></div></div><div className="space-y-4 animate-pulse"><div className="flex justify-between items-center"><div className="h-3 w-24 bg-slate-100 rounded"></div><div className="h-3 w-16 bg-slate-50 rounded"></div></div><div className="flex justify-between items-center"><div className="h-3 w-28 bg-slate-100 rounded"></div><div className="h-3 w-16 bg-slate-50 rounded"></div></div><div className="flex justify-between items-center"><div className="h-3 w-20 bg-slate-100 rounded"></div><div className="h-3 w-16 bg-slate-50 rounded"></div></div></div></div>
</div>
</section>
{/*  DIFAL Section  */}
<section className="bg-white rounded-xl shadow-sm p-6 flex items-center justify-between mb-8" data-purpose="difal-alert"><div className="flex items-center space-x-5 animate-pulse"><div className="w-12 h-12 bg-slate-100 rounded-xl"></div><div className="space-y-2"><div className="h-4 w-48 bg-slate-100 rounded"></div><div className="h-3 w-64 bg-slate-50 rounded"></div></div></div><div className="h-9 w-28 bg-slate-100 rounded-lg animate-pulse"></div></section>
{/*  Bottom Spacer / Next Section Header  */}
<div className="flex justify-between items-center mb-4">

</div><div className="bg-white rounded-xl shadow-sm overflow-hidden flex flex-col gap-1 p-2">
<div className="p-3 flex items-center justify-between animate-pulse rounded-lg hover:bg-slate-50 transition-colors">
<div className="flex items-center space-x-4">
<div className="w-10 h-10 bg-slate-100 rounded-lg"></div>
<div className="space-y-2">
<div className="h-3 w-32 bg-slate-100 rounded"></div>
<div className="h-2 w-20 bg-slate-50 rounded"></div>
</div>
</div>
<div className="h-3 w-16 bg-slate-100 rounded"></div>
</div>
<div className="p-3 flex items-center justify-between animate-pulse rounded-lg hover:bg-slate-50 transition-colors">
<div className="flex items-center space-x-4">
<div className="w-10 h-10 bg-slate-100 rounded-lg"></div>
<div className="space-y-2">
<div className="h-3 w-40 bg-slate-100 rounded"></div>
<div className="h-2 w-24 bg-slate-50 rounded"></div>
</div>
</div>
<div className="h-3 w-16 bg-slate-100 rounded"></div>
</div>
<div className="p-3 flex items-center justify-between animate-pulse rounded-lg hover:bg-slate-50 transition-colors">
<div className="flex items-center space-x-4">
<div className="w-10 h-10 bg-slate-100 rounded-lg"></div>
<div className="space-y-2">
<div className="h-3 w-28 bg-slate-100 rounded"></div>
<div className="h-2 w-16 bg-slate-50 rounded"></div>
</div>
</div>
<div className="h-3 w-16 bg-slate-100 rounded"></div>
</div>
<div className="p-3 flex items-center justify-between animate-pulse rounded-lg hover:bg-slate-50 transition-colors">
<div className="flex items-center space-x-4">
<div className="w-10 h-10 bg-slate-100 rounded-lg"></div>
<div className="space-y-2">
<div className="h-3 w-36 bg-slate-100 rounded"></div>
<div className="h-2 w-20 bg-slate-50 rounded"></div>
</div>
</div>
<div className="h-3 w-16 bg-slate-100 rounded"></div>
</div>
<div className="p-3 flex items-center justify-between animate-pulse rounded-lg hover:bg-slate-50 transition-colors">
<div className="flex items-center space-x-4">
<div className="w-10 h-10 bg-slate-100 rounded-lg"></div>
<div className="space-y-2">
<div className="h-3 w-32 bg-slate-100 rounded"></div>
<div className="h-2 w-24 bg-slate-50 rounded"></div>
</div>
</div>
<div className="h-3 w-16 bg-slate-100 rounded"></div>
</div>
</div>
</div>
</main>
{/*  Floating Action Button / Date Picker  */}
{/*  Floating Action Button / Date Picker  */}
<div className="fixed bottom-8 right-8 flex items-center space-x-4 z-50">


</div>




    </div>
  );
}
