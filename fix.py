import re

file_path = r'c:\Users\clara\OneDrive\Documentos\pareto\frontend\src\app\sales\quick-goal\page.tsx'

with open(file_path, 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Remove custom SVGs
content = re.sub(r'const ShopeeIcon[\s\S]*?AmazonIcon[\s\S]*?<\/svg>\n\)', '', content)

# 2. Add import for getChannelBrand
if 'getChannelBrand' not in content:
    content = content.replace('import { estimateMarketplaceTargetPrice, resolveMarketplaceCommission } from "@/lib/marketplace-rules"', 'import { estimateMarketplaceTargetPrice, resolveMarketplaceCommission } from "@/lib/marketplace-rules"\nimport { getChannelBrand } from "@/components/modules/sales/product-panel/channelUtils"')

# 3. Replace the array and the mkt mapping
oldArray = re.search(r'\{\[\s*\{\s*name:\s*\'Shopee\'[\s\S]*?\}\]\.map\(\(mkt,\s*idx\)\s*=>\s*\{', content).group(0)

newArray = '''{[
                                        { name: 'Shopee', multiplier: 1.18, key: 'SHOPEE' },
                                        { name: 'Mercado Livre', multiplier: 1.16, key: 'ML' },
                                        { name: 'Magalu', multiplier: 1.15, key: 'MAGALU' },
                                        { name: 'Amazon', multiplier: 1.12, key: 'AMAZON' },
                                    ].map((mkt, idx) => {
                                        const brand = getChannelBrand(mkt.name);'''
content = content.replace(oldArray, newArray)

# 4. Replace the div and button rendering
oldDivAndButton = re.search(r'<div key=\{idx\} className=\{cn\("border-b last:border-0 transition-colors duration-300", mkt\.bgClass\)\}>[\s\S]*?<mkt\.icon className=\{cn\("w-3 h-3", mkt\.color\)\} />[\s\S]*?<span className="font-bold text-slate-700 uppercase tracking-tight">\{mkt\.name\}</span>[\s\S]*?</div>[\s\S]*?<div className="flex items-center gap-3">[\s\S]*?<span className="font-mono font-bold text-slate-900 tabular-nums">[\s\S]*?R\$ \{mktPrice\.toFixed\(2\)\}[\s\S]*?</span>[\s\S]*?<ChevronDown className=\{cn\("w-3 h-3 text-slate-400 transition-transform duration-300", isExpanded && "rotate-180"\)\} />[\s\S]*?</div>[\s\S]*?</button>', content).group(0)

newDivAndButton = '''<div key={idx} className={cn("border-b last:border-0 transition-colors duration-300", brand.bgClass)}>
                                                <button
                                                    onClick={() => setExpandedMkt(isExpanded ? null : idx)}
                                                    className={cn("w-full flex justify-between items-center p-3 transition-colors text-[11px] outline-none", brand.textOnBg === 'light' ? 'hover:bg-white/10 text-white' : 'hover:bg-black/5 text-slate-900')}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        {brand.logo ? (
                                                            <img src={brand.logo} alt={mkt.name} className="h-5 w-auto object-contain drop-shadow-sm" />
                                                        ) : (
                                                            <span className="font-bold uppercase tracking-tight">{mkt.name}</span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        <span className={cn("font-mono font-bold tabular-nums", brand.textOnBg === 'light' ? 'text-white' : 'text-slate-900')}>
                                                            R$ {mktPrice.toFixed(2)}
                                                        </span>
                                                        <ChevronDown className={cn("w-3 h-3 transition-transform duration-300", isExpanded && "rotate-180", brand.textOnBg === 'light' ? 'text-white/70' : 'text-slate-500')} />
                                                    </div>
                                                </button>'''

content = content.replace(oldDivAndButton, newDivAndButton)

# 5. Force the expanded content to have white background so the text is visible
content = content.replace('className="overflow-hidden bg-slate-50/50"', 'className="overflow-hidden bg-white"')

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(content)

print('Update complete.')
