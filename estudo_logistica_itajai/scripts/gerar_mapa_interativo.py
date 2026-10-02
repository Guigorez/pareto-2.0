import json
import os

BASE_DIR = os.path.dirname(__file__)
DATA_DIR = os.path.join(BASE_DIR, "..", "data")
REPORTS_DIR = os.path.join(BASE_DIR, "..", "reports")
os.makedirs(REPORTS_DIR, exist_ok=True)

def generate_interactive_map():
    with open(os.path.join(DATA_DIR, "galpoes_condominios_itajai.json"), "r", encoding="utf-8") as f:
        hubs = json.load(f)
        
    with open(os.path.join(DATA_DIR, "anuncios_mercado_itajai.json"), "r", encoding="utf-8") as f:
        anuncios = json.load(f)
        
    html_content = f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Mapeamento Logístico de Itajaí | Estudo de Viabilidade Lisalog</title>
    <!-- Tailwind CSS -->
    <script src="https://cdn.tailwindcss.com"></script>
    <!-- Leaflet CSS & JS -->
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <!-- Lucide Icons -->
    <script src="https://unpkg.com/lucide@latest"></script>
    <style>
        #map {{ height: calc(100vh - 72px); width: 100%; }}
        .leaflet-popup-content-wrapper {{ border-radius: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.15); }}
        .badge {{ font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 9999px; }}
        .pulsing-pin {{
            box-shadow: 0 0 0 rgba(239, 68, 68, 0.6);
            animation: pulse 1.8s infinite;
        }}
        @keyframes pulse {{
            0% {{ box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7); }}
            70% {{ box-shadow: 0 0 0 14px rgba(239, 68, 68, 0); }}
            100% {{ box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }}
        }}
    </style>
</head>
<body class="bg-slate-900 text-slate-100 flex flex-col h-screen overflow-hidden font-sans">

    <!-- Top Header -->
    <header class="bg-slate-800 border-b border-slate-700 px-6 py-3.5 flex items-center justify-between z-10 shadow-md">
        <div class="flex items-center space-x-3">
            <div class="bg-blue-600 p-2 rounded-lg text-white">
                <i data-lucide="warehouse" class="w-5 h-5"></i>
            </div>
            <div>
                <h1 class="text-lg font-bold tracking-tight text-white flex items-center gap-2">
                    Mapeamento & Viabilidade Logística — Itajaí (SC)
                    <span class="text-xs bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full font-normal">Estudo Lisalog: R$ 20.000/mês</span>
                </h1>
                <p class="text-xs text-slate-400">Varredura de galpões, polos logísticos, operadores 3PL e anúncios de mercado (locação & compra)</p>
            </div>
        </div>
        
        <div class="flex items-center space-x-3">
            <button onclick="toggleSidebar()" class="bg-slate-700 hover:bg-slate-600 text-white text-xs px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition">
                <i data-lucide="sliders-horizontal" class="w-4 h-4"></i>
                Filtros & Análises
            </button>
            <button onclick="openCalcModal()" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2 rounded-lg flex items-center gap-1.5 shadow transition">
                <i data-lucide="calculator" class="w-4 h-4"></i>
                Simulador OpEx / CapEx
            </button>
        </div>
    </header>

    <!-- Main Container -->
    <div class="flex flex-1 relative overflow-hidden">
        
        <!-- Interactive Map -->
        <div id="map" class="z-0"></div>

        <!-- Floating Sidebar Controls -->
        <aside id="sidebar" class="absolute top-4 left-4 bottom-4 w-96 bg-slate-800/95 backdrop-blur-md border border-slate-700 rounded-xl shadow-2xl p-4 flex flex-col z-[1000] transition-transform duration-300">
            <div class="flex items-center justify-between pb-3 border-b border-slate-700">
                <h2 class="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                    <i data-lucide="layers" class="w-4 h-4 text-blue-400"></i> Camadas & Filtros
                </h2>
                <button onclick="toggleSidebar()" class="text-slate-400 hover:text-white">
                    <i data-lucide="x" class="w-4 h-4"></i>
                </button>
            </div>

            <!-- Categories Toggle -->
            <div class="py-3 space-y-2 text-xs">
                <label class="flex items-center justify-between p-2 rounded-lg bg-slate-700/50 hover:bg-slate-700 cursor-pointer">
                    <span class="flex items-center gap-2">
                        <span class="w-3 h-3 rounded-full bg-red-500 inline-block pulsing-pin"></span>
                        <strong class="text-red-300">Lisalog (Atual)</strong>
                    </span>
                    <input type="checkbox" id="chk-lisalog" checked onchange="applyFilters()" class="rounded bg-slate-800 border-slate-600 text-red-600 focus:ring-red-500">
                </label>

                <label class="flex items-center justify-between p-2 rounded-lg bg-slate-700/50 hover:bg-slate-700 cursor-pointer">
                    <span class="flex items-center gap-2">
                        <span class="w-3 h-3 rounded-full bg-blue-500 inline-block"></span>
                        <span class="text-slate-200">Condomínios Logísticos (A/AAA)</span>
                    </span>
                    <input type="checkbox" id="chk-condominios" checked onchange="applyFilters()" class="rounded bg-slate-800 border-slate-600 text-blue-600 focus:ring-blue-500">
                </label>

                <label class="flex items-center justify-between p-2 rounded-lg bg-slate-700/50 hover:bg-slate-700 cursor-pointer">
                    <span class="flex items-center gap-2">
                        <span class="w-3 h-3 rounded-full bg-purple-500 inline-block"></span>
                        <span class="text-slate-200">Operadores 3PL (Concorrentes)</span>
                    </span>
                    <input type="checkbox" id="chk-operadores" checked onchange="applyFilters()" class="rounded bg-slate-800 border-slate-600 text-purple-600 focus:ring-purple-500">
                </label>

                <label class="flex items-center justify-between p-2 rounded-lg bg-slate-700/50 hover:bg-slate-700 cursor-pointer">
                    <span class="flex items-center gap-2">
                        <span class="w-3 h-3 rounded-full bg-emerald-500 inline-block"></span>
                        <span class="text-slate-200">Anúncios de Aluguel de Galpões</span>
                    </span>
                    <input type="checkbox" id="chk-locacao" checked onchange="applyFilters()" class="rounded bg-slate-800 border-slate-600 text-emerald-600 focus:ring-emerald-500">
                </label>

                <label class="flex items-center justify-between p-2 rounded-lg bg-slate-700/50 hover:bg-slate-700 cursor-pointer">
                    <span class="flex items-center gap-2">
                        <span class="w-3 h-3 rounded-full bg-amber-500 inline-block"></span>
                        <span class="text-slate-200">Anúncios de Compra / Venda</span>
                    </span>
                    <input type="checkbox" id="chk-venda" checked onchange="applyFilters()" class="rounded bg-slate-800 border-slate-600 text-amber-600 focus:ring-amber-500">
                </label>
            </div>

            <!-- Stats Summary -->
            <div class="bg-slate-900/80 rounded-lg p-3 border border-slate-700/60 my-2">
                <div class="text-[11px] text-slate-400 uppercase tracking-wider font-semibold mb-2">Métricas de Mercado de Itajaí</div>
                <div class="grid grid-cols-2 gap-2 text-xs">
                    <div class="bg-slate-800 p-2 rounded border border-slate-700">
                        <div class="text-slate-400 text-[10px]">Aluguel Médio (m²)</div>
                        <div class="text-emerald-400 font-bold text-sm">R$ 25 - R$ 30</div>
                    </div>
                    <div class="bg-slate-800 p-2 rounded border border-slate-700">
                        <div class="text-slate-400 text-[10px]">Condomínio (m²)</div>
                        <div class="text-blue-400 font-bold text-sm">R$ 2,50 - R$ 3,50</div>
                    </div>
                    <div class="bg-slate-800 p-2 rounded border border-slate-700">
                        <div class="text-slate-400 text-[10px]">Venda Média (m²)</div>
                        <div class="text-amber-400 font-bold text-sm">R$ 3.800 - R$ 4.300</div>
                    </div>
                    <div class="bg-slate-800 p-2 rounded border border-slate-700">
                        <div class="text-slate-400 text-[10px]">Benchmark Lisalog</div>
                        <div class="text-red-400 font-bold text-sm">R$ 20.000 / mês</div>
                    </div>
                </div>
            </div>

            <!-- List of Points / Scrollable -->
            <div class="flex-1 overflow-y-auto pr-1 space-y-2 text-xs" id="items-list">
                <!-- Injected via JS -->
            </div>
        </aside>

        <!-- Financial Simulator Modal -->
        <div id="calcModal" class="hidden fixed inset-0 bg-black/70 backdrop-blur-sm z-[2000] flex items-center justify-center p-4">
            <div class="bg-slate-800 border border-slate-700 rounded-2xl max-w-2xl w-full p-6 shadow-2xl relative">
                <button onclick="closeCalcModal()" class="absolute top-4 right-4 text-slate-400 hover:text-white">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
                <div class="flex items-center gap-3 mb-4">
                    <div class="bg-emerald-600/20 text-emerald-400 p-2.5 rounded-xl border border-emerald-500/30">
                        <i data-lucide="scale" class="w-6 h-6"></i>
                    </div>
                    <div>
                        <h3 class="text-lg font-bold text-white">Simulador: Terceirizar (Lisalog) vs. Galpão Próprio</h3>
                        <p class="text-xs text-slate-400">Avalie os custos operacionais (OpEx) e investimentos iniciais (CapEx)</p>
                    </div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <!-- Cenário 1: Lisalog -->
                    <div class="bg-slate-900 p-4 rounded-xl border border-red-500/30">
                        <div class="flex items-center justify-between pb-2 border-b border-slate-800">
                            <span class="font-bold text-red-400 uppercase tracking-wide">Cenário 1: Lisalog 3PL</span>
                            <span class="text-[10px] bg-red-500/20 text-red-300 px-2 py-0.5 rounded">Tudo Incluso</span>
                        </div>
                        <ul class="mt-3 space-y-1.5 text-slate-300">
                            <li class="flex justify-between"><span>Armazenagem & WMS:</span> <span class="text-slate-100 font-semibold">Incluso</span></li>
                            <li class="flex justify-between"><span>Mão de obra (Estoquistas):</span> <span class="text-slate-100 font-semibold">Incluso</span></li>
                            <li class="flex justify-between"><span>Empilhadeiras & Equip.:</span> <span class="text-slate-100 font-semibold">Incluso</span></li>
                            <li class="flex justify-between"><span>Segurança 24h & Portaria:</span> <span class="text-slate-100 font-semibold">Incluso</span></li>
                            <li class="flex justify-between"><span>Energia, IPTU, Seguro Predial:</span> <span class="text-slate-100 font-semibold">Incluso</span></li>
                            <li class="flex justify-between"><span>CapEx Inicial (Porta-Pallets):</span> <span class="text-emerald-400 font-bold">R$ 0,00</span></li>
                        </ul>
                        <div class="mt-4 pt-3 border-t border-slate-800 flex justify-between items-center">
                            <span class="text-slate-400">Custo Total Mensal:</span>
                            <span class="text-lg font-black text-red-400">R$ 20.000 / mês</span>
                        </div>
                    </div>

                    <!-- Cenário 2: Galpão Próprio Alugado -->
                    <div class="bg-slate-900 p-4 rounded-xl border border-blue-500/30">
                        <div class="flex items-center justify-between pb-2 border-b border-slate-800">
                            <span class="font-bold text-blue-400 uppercase tracking-wide">Cenário 2: Galpão Próprio (400m²)</span>
                            <span class="text-[10px] bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded">Estrutura Interna</span>
                        </div>
                        <ul class="mt-3 space-y-1.5 text-slate-300">
                            <li class="flex justify-between"><span>Aluguel (400m² @ R$ 27):</span> <span class="text-slate-100 font-semibold">R$ 10.800</span></li>
                            <li class="flex justify-between"><span>IPTU + Seguro Predial:</span> <span class="text-slate-100 font-semibold">R$ 950</span></li>
                            <li class="flex justify-between"><span>1 Operador / Estoquista (CLT):</span> <span class="text-slate-100 font-semibold">R$ 4.500</span></li>
                            <li class="flex justify-between"><span>Locação Empilhadeira Patolada:</span> <span class="text-slate-100 font-semibold">R$ 3.000</span></li>
                            <li class="flex justify-between"><span>Energia, Internet, Alarme:</span> <span class="text-slate-100 font-semibold">R$ 1.200</span></li>
                            <li class="flex justify-between"><span>Software WMS Básico:</span> <span class="text-slate-100 font-semibold">R$ 600</span></li>
                        </ul>
                        <div class="mt-4 pt-3 border-t border-slate-800 flex justify-between items-center">
                            <span class="text-slate-400">Custo OpEx Mensal:</span>
                            <span class="text-lg font-black text-blue-400">R$ 21.050 / mês</span>
                        </div>
                    </div>
                </div>

                <!-- CapEx Box -->
                <div class="mt-4 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-xs text-amber-200">
                    <strong class="font-bold flex items-center gap-1.5 text-amber-300">
                        <i data-lucide="alert-triangle" class="w-4 h-4"></i> Atenção ao CapEx de Abertura do Galpão Próprio:
                    </strong>
                    <div class="mt-1 grid grid-cols-3 gap-2 text-[11px] text-slate-300">
                        <div>• Porta-pallets (200 posições): <span class="text-white font-semibold">~R$ 40.000</span></div>
                        <div>• Reforma/Elétrica/Pintura/AVCB: <span class="text-white font-semibold">~R$ 25.000</span></div>
                        <div>• Garantia Locatícia (Caução/Fiança): <span class="text-white font-semibold">~R$ 30.000</span></div>
                    </div>
                    <div class="mt-2 text-right font-bold text-amber-300">
                        Total Investimento Inicial: ~R$ 95.000 (Desembolso Imediato)
                    </div>
                </div>

                <!-- Conclusão Rápida -->
                <div class="mt-4 text-xs text-slate-300 leading-relaxed bg-slate-900/60 p-3 rounded-lg border border-slate-800">
                    <span class="text-emerald-400 font-bold">Diagnóstico:</span> Pagar <strong>R$ 20.000/mês</strong> para a Lisalog (com toda mão de obra, seguro, maquinário e risco operacional transferidos) é <strong>mais econômico e de menor risco</strong> do que alugar e manter um galpão monousuário de 400m² próprio (que somaria R$ 21.050/mês de OpEx + R$ 95k de CapEx). A saída só é viável se o volume dobrar ou se cotarmos concorrentes 3PL (Vinislog, 3S Corp, Forte).
                </div>
            </div>
        </div>

    </div>

    <script>
        const hubsData = {json.dumps(hubs, ensure_ascii=False)};
        const anunciosData = {json.dumps(anuncios, ensure_ascii=False)};

        // Initialize Map centered on Itajaí / BR-101 / Antônio Heil
        const map = L.map('map', {{
            center: [-26.9200, -48.6950],
            zoom: 12,
            zoomControl: false
        }});

        L.control.zoom({{ position: 'bottomright' }}).addTo(map);

        // Dark-mode OSM TileLayer
        L.tileLayer('https://{{s}}.basemaps.cartocdn.com/rastertiles/voyager/{{z}}/{{x}}/{{y}}{{r}}.png', {{
            attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
            subdomains: 'abcd',
            maxZoom: 19
        }}).addTo(map);

        // Marker collections
        let markerLayers = {{
            lisalog: [],
            condominios: [],
            operadores: [],
            locacao: [],
            venda: []
        }};

        // Port markers
        const portoItajai = L.circleMarker([-26.9100, -48.6500], {{
            radius: 9,
            fillColor: '#0284c7',
            color: '#fff',
            weight: 2,
            opacity: 1,
            fillOpacity: 0.9
        }}).bindPopup('<strong>Complexo Portuário de Itajaí</strong><br><span class=\"text-xs text-gray-600\">Terminal Portuário</span>').addTo(map);

        const portonave = L.circleMarker([-26.8950, -48.6550], {{
            radius: 9,
            fillColor: '#0369a1',
            color: '#fff',
            weight: 2,
            opacity: 1,
            fillOpacity: 0.9
        }}).bindPopup('<strong>Portonave (Navegantes)</strong><br><span class=\"text-xs text-gray-600\">Terminal de Contêineres</span>').addTo(map);

        // Create Custom Marker Icons
        function createColorIcon(color, isPulsing = false) {{
            return L.divIcon({{
                className: 'custom-pin',
                html: `<div style="background-color: ${{color}}; width: 18px; height: 18px; border-radius: 50%; border: 3px solid white; ${{isPulsing ? 'box-shadow: 0 0 10px rgba(239,68,68,0.9); animation: pulse 1.5s infinite;' : 'box-shadow: 0 2px 6px rgba(0,0,0,0.4);'}}"></div>`,
                iconSize: [18, 18],
                iconAnchor: [9, 9]
            }});
        }}

        // Populate Hubs
        hubsData.forEach(hub => {{
            let group = 'condominios';
            let color = '#3b82f6';
            let isPulsing = false;

            if (hub.id.startsWith('hub-01') || hub.id.startsWith('hub-02')) {{
                group = 'lisalog';
                color = '#ef4444';
                isPulsing = true;
            }} else if (hub.tipo.includes('Operador 3PL')) {{
                group = 'operadores';
                color = '#a855f7';
            }}

            const marker = L.marker([hub.latitude, hub.longitude], {{
                icon: createColorIcon(color, isPulsing)
            }});

            const popupContent = `
                <div class="text-slate-900 p-1 max-w-xs">
                    <div class="flex items-center gap-1.5 mb-1">
                        <span class="badge" style="background-color: ${{color}}20; color: ${{color}};">${{hub.tipo}}</span>
                    </div>
                    <h4 class="font-bold text-sm text-slate-800">${{hub.nome}}</h4>
                    <p class="text-xs text-slate-500 mb-2">${{hub.endereco}}</p>
                    <div class="grid grid-cols-2 gap-1 text-[11px] bg-slate-100 p-2 rounded mb-2">
                        <div><strong>Área:</strong> ${{hub.area_total_m2.toLocaleString('pt-BR')}} m²</div>
                        <div><strong>Pé-Direito:</strong> ${{hub.pe_direito_m}} m</div>
                        <div><strong>Docas:</strong> ${{hub.docas}} docas</div>
                        <div><strong>Piso:</strong> ${{hub.piso_ton_m2}} t/m²</div>
                    </div>
                    <div class="text-[11px] text-slate-600 bg-amber-50 border-l-2 border-amber-400 p-1.5 rounded">
                        <strong>Obs:</strong> ${{hub.destaque}}
                    </div>
                </div>
            `;
            marker.bindPopup(popupContent);
            marker.addTo(map);
            markerLayers[group].push(marker);
        }});

        // Populate Anúncios
        anunciosData.forEach(item => {{
            const isVenda = item.tipo_negocio === 'Venda';
            const group = isVenda ? 'venda' : 'locacao';
            const color = isVenda ? '#f59e0b' : '#10b981';

            const marker = L.marker([item.latitude, item.longitude], {{
                icon: createColorIcon(color, false)
            }});

            const valorFormatado = isVenda 
                ? `R$ ${{item.valor_total_venda.toLocaleString('pt-BR')}} (R$ ${{item.valor_m2.toLocaleString('pt-BR')}}/m²)`
                : `R$ ${{item.valor_total_mensal.toLocaleString('pt-BR')}}/mês (R$ ${{item.valor_m2.toLocaleString('pt-BR')}}/m²)`;

            const popupContent = `
                <div class="text-slate-900 p-1 max-w-xs">
                    <span class="badge" style="background-color: ${{color}}20; color: ${{color}};">${{item.tipo_negocio}} • ${{item.bairro}}</span>
                    <h4 class="font-bold text-xs text-slate-800 mt-1">${{item.titulo}}</h4>
                    <div class="text-emerald-700 font-extrabold text-sm my-1">${{valorFormatado}}</div>
                    <div class="grid grid-cols-2 gap-1 text-[11px] bg-slate-100 p-2 rounded mb-1.5">
                        <div><strong>Área Útil:</strong> ${{item.area_m2}} m²</div>
                        <div><strong>Condomínio:</strong> ${{item.condominio_mensal > 0 ? 'R$ ' + item.condominio_mensal : 'Isento'}}</div>
                        <div><strong>Docas:</strong> ${{item.docas}}</div>
                        <div><strong>Pé-Direito:</strong> ${{item.pe_direito_m}} m</div>
                    </div>
                    <p class="text-[11px] text-slate-500 mb-1"><strong>Fonte:</strong> ${{item.origem_fonte}}</p>
                    <p class="text-[11px] text-slate-600 italic">${{item.observacoes}}</p>
                </div>
            `;
            marker.bindPopup(popupContent);
            marker.addTo(map);
            markerLayers[group].push(marker);
        }});

        // Filter Handlers
        function applyFilters() {{
            const filters = {{
                lisalog: document.getElementById('chk-lisalog').checked,
                condominios: document.getElementById('chk-condominios').checked,
                operadores: document.getElementById('chk-operadores').checked,
                locacao: document.getElementById('chk-locacao').checked,
                venda: document.getElementById('chk-venda').checked,
            }};

            Object.keys(filters).forEach(cat => {{
                markerLayers[cat].forEach(marker => {{
                    if (filters[cat]) {{
                        map.addLayer(marker);
                    }} else {{
                        map.removeLayer(marker);
                    }}
                }});
            }});
            renderList();
        }}

        // Render Sidebar Items
        function renderList() {{
            const listEl = document.getElementById('items-list');
            listEl.innerHTML = '';

            // Combine both datasets
            const allItems = [
                ...hubsData.map(h => ({{ ...h, isHub: true }})),
                ...anunciosData.map(a => ({{ ...a, isHub: false }}))
            ];

            allItems.forEach(item => {{
                const div = document.createElement('div');
                div.className = 'p-2.5 rounded-lg bg-slate-700/40 hover:bg-slate-700 cursor-pointer border border-slate-700/50 transition';
                
                if (item.isHub) {{
                    const isLisalog = item.id.startsWith('hub-01');
                    div.innerHTML = `
                        <div class="flex items-center justify-between">
                            <span class="text-[10px] ${{isLisalog ? 'text-red-400 font-bold' : 'text-blue-400'}}">${{item.tipo}}</span>
                            <span class="text-[10px] text-slate-400">${{item.bairro}}</span>
                        </div>
                        <div class="font-semibold text-slate-200 mt-0.5">${{item.nome}}</div>
                        <div class="text-[11px] text-slate-400 mt-1">${{item.area_total_m2.toLocaleString('pt-BR')}} m² • ${{item.docas}} docas</div>
                    `;
                }} else {{
                    const isVenda = item.tipo_negocio === 'Venda';
                    const preco = isVenda ? 'R$ ' + item.valor_total_venda.toLocaleString('pt-BR') : 'R$ ' + item.valor_total_mensal.toLocaleString('pt-BR') + '/mês';
                    div.innerHTML = `
                        <div class="flex items-center justify-between">
                            <span class="text-[10px] font-bold ${{isVenda ? 'text-amber-400' : 'text-emerald-400'}}">${{item.tipo_negocio}}</span>
                            <span class="text-[10px] text-slate-400">${{item.bairro}}</span>
                        </div>
                        <div class="font-semibold text-slate-200 mt-0.5 truncate">${{item.titulo}}</div>
                        <div class="text-[11px] text-slate-300 font-bold mt-1">${{preco}} • ${{item.area_m2}} m²</div>
                    `;
                }}

                div.onclick = () => {{
                    map.setView([item.latitude, item.longitude], 15);
                }};

                listEl.appendChild(div);
            }});
        }}

        function toggleSidebar() {{
            const sb = document.getElementById('sidebar');
            sb.classList.toggle('-translate-x-[110%]');
        }}

        function openCalcModal() {{
            document.getElementById('calcModal').classList.remove('hidden');
        }}

        function closeCalcModal() {{
            document.getElementById('calcModal').classList.add('hidden');
        }}

        // Initialize icons and list
        lucide.createIcons();
        renderList();
    </script>
</body>
</html>
"""
    output_path = os.path.join(REPORTS_DIR, "mapa_interativo_itajai.html")
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(html_content)
    print(f"Mapa interativo gerado com sucesso em: {output_path}")

if __name__ == "__main__":
    generate_interactive_map()
