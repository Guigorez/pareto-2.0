import { redirect } from 'next/navigation';

/**
 * ImportTaxesPage
 * 
 * Redirecionamento de compatibilidade: a gestão de Tributos & NCMs foi consolidada
 * na aba correspondente do Catálogo (/compras/catalogo?tab=tributos).
 */
export default function ImportTaxesPage() {
    redirect('/compras/catalogo?tab=tributos');
}
