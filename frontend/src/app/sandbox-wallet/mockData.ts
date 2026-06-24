export const bankAccounts = [
  {
    id: 1,
    bankName: 'Bradesco',
    brand: 'Mastercard',
    accountNumber: '•••• 5678',
    balance: 120000,
    futureReceivables: 45000,
    color: '#cc2229',
    logo: 'B',
  },
  {
    id: 2,
    bankName: 'Itaú',
    brand: 'Visa',
    accountNumber: '•••• 1234',
    balance: 65000,
    futureReceivables: 82000,
    color: '#ec7000',
    logo: 'I',
  },
  {
    id: 3,
    bankName: 'Caixa Econômica',
    brand: 'Elo',
    accountNumber: '•••• 9876',
    balance: 15000,
    futureReceivables: 12500,
    color: '#005baa',
    logo: 'CEF',
  },
];

export const totalCurrentBalance = bankAccounts.reduce((acc, account) => acc + account.balance, 0);
export const totalFutureReceivables = bankAccounts.reduce((acc, account) => acc + account.futureReceivables, 0);

// Novos tipos de caixa solicitados pelo cliente
export const totalMobilized = 345000; // Estoque
export const totalInvested = 620000;  // Compras de container

// O Patrimônio Total agora engloba tudo
export const totalCash = totalCurrentBalance + totalFutureReceivables + totalMobilized + totalInvested;

export const cashFlowData = [
  { month: 'Jan', receitas: 180000, despesas: 142000 },
  { month: 'Fev', receitas: 195000, despesas: 161000 },
  { month: 'Mar', receitas: 210000, despesas: 158000 },
  { month: 'Abr', receitas: 175000, despesas: 185000 },
  { month: 'Mai', receitas: 225000, despesas: 178000 },
  { month: 'Jun', receitas: 200000, despesas: 190500 },
];

export const recentTransactions = [
  { id: 1, date: 'Hoje, 14:30', description: 'Pagamento Fornecedor LTDA', type: 'out', amount: 15400.00, account: 'Bradesco' },
  { id: 2, date: 'Hoje, 10:15', description: 'Repasse Mercado Livre', type: 'in', amount: 45000.00, account: 'Itaú' },
  { id: 3, date: 'Ontem', description: 'Folha de Pagamento', type: 'out', amount: 32000.00, account: 'Itaú' },
  { id: 4, date: 'Ontem', description: 'Pix Recebido - Cliente XYZ', type: 'in', amount: 1200.00, account: 'Caixa Econômica' },
  { id: 5, date: '21 Jun', description: 'Impostos (DAS/ISS)', type: 'out', amount: 8400.00, account: 'Bradesco' },
  { id: 6, date: '20 Jun', description: 'Compra de Container - China', type: 'out', amount: 125000.00, account: 'Itaú' },
];
