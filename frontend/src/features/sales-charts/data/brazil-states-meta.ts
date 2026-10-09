export interface StateMeta {
  codarea: string;
  uf: string;
  name: string;
  region: 'Norte' | 'Nordeste' | 'Centro-Oeste' | 'Sudeste' | 'Sul';
  capital: string;
  isCoastalLeader?: boolean;
}

export const BRAZIL_STATES_META: Record<string, StateMeta> = {
  '11': { codarea: '11', uf: 'RO', name: 'Rondônia', region: 'Norte', capital: 'Porto Velho' },
  '12': { codarea: '12', uf: 'AC', name: 'Acre', region: 'Norte', capital: 'Rio Branco' },
  '13': { codarea: '13', uf: 'AM', name: 'Amazonas', region: 'Norte', capital: 'Manaus' },
  '14': { codarea: '14', uf: 'RR', name: 'Roraima', region: 'Norte', capital: 'Boa Vista' },
  '15': { codarea: '15', uf: 'PA', name: 'Pará', region: 'Norte', capital: 'Belém' },
  '16': { codarea: '16', uf: 'AP', name: 'Amapá', region: 'Norte', capital: 'Macapá' },
  '17': { codarea: '17', uf: 'TO', name: 'Tocantins', region: 'Norte', capital: 'Palmas' },
  '21': { codarea: '21', uf: 'MA', name: 'Maranhão', region: 'Nordeste', capital: 'São Luís' },
  '22': { codarea: '22', uf: 'PI', name: 'Piauí', region: 'Nordeste', capital: 'Teresina' },
  '23': { codarea: '23', uf: 'CE', name: 'Ceará', region: 'Nordeste', capital: 'Fortaleza' },
  '24': { codarea: '24', uf: 'RN', name: 'Rio Grande do Norte', region: 'Nordeste', capital: 'Natal', isCoastalLeader: true },
  '25': { codarea: '25', uf: 'PB', name: 'Paraíba', region: 'Nordeste', capital: 'João Pessoa', isCoastalLeader: true },
  '26': { codarea: '26', uf: 'PE', name: 'Pernambuco', region: 'Nordeste', capital: 'Recife', isCoastalLeader: true },
  '27': { codarea: '27', uf: 'AL', name: 'Alagoas', region: 'Nordeste', capital: 'Maceió', isCoastalLeader: true },
  '28': { codarea: '28', uf: 'SE', name: 'Sergipe', region: 'Nordeste', capital: 'Aracaju', isCoastalLeader: true },
  '29': { codarea: '29', uf: 'BA', name: 'Bahia', region: 'Nordeste', capital: 'Salvador' },
  '31': { codarea: '31', uf: 'MG', name: 'Minas Gerais', region: 'Sudeste', capital: 'Belo Horizonte' },
  '32': { codarea: '32', uf: 'ES', name: 'Espírito Santo', region: 'Sudeste', capital: 'Vitória', isCoastalLeader: true },
  '33': { codarea: '33', uf: 'RJ', name: 'Rio de Janeiro', region: 'Sudeste', capital: 'Rio de Janeiro', isCoastalLeader: true },
  '35': { codarea: '35', uf: 'SP', name: 'São Paulo', region: 'Sudeste', capital: 'São Paulo' },
  '41': { codarea: '41', uf: 'PR', name: 'Paraná', region: 'Sul', capital: 'Curitiba' },
  '42': { codarea: '42', uf: 'SC', name: 'Santa Catarina', region: 'Sul', capital: 'Florianópolis' },
  '43': { codarea: '43', uf: 'RS', name: 'Rio Grande do Sul', region: 'Sul', capital: 'Porto Alegre' },
  '50': { codarea: '50', uf: 'MS', name: 'Mato Grosso do Sul', region: 'Centro-Oeste', capital: 'Campo Grande' },
  '51': { codarea: '51', uf: 'MT', name: 'Mato Grosso', region: 'Centro-Oeste', capital: 'Cuiabá' },
  '52': { codarea: '52', uf: 'GO', name: 'Goiás', region: 'Centro-Oeste', capital: 'Goiânia' },
  '53': { codarea: '53', uf: 'DF', name: 'Distrito Federal', region: 'Centro-Oeste', capital: 'Brasília' },
};

export const UF_TO_COD_AREA: Record<string, string> = Object.entries(BRAZIL_STATES_META).reduce(
  (acc, [cod, meta]) => ({ ...acc, [meta.uf]: cod }),
  {}
);

export const UF_TO_STATE_META: Record<string, StateMeta> = Object.values(BRAZIL_STATES_META).reduce(
  (acc, meta) => ({ ...acc, [meta.uf]: meta }),
  {}
);

export const REGIONS_CONFIG: Record<
  string,
  {
    name: 'Norte' | 'Nordeste' | 'Centro-Oeste' | 'Sudeste' | 'Sul' | 'Exterior';
    color: string;
    states: string[];
    accentGlow: string;
  }
> = {
  Sudeste: {
    name: 'Sudeste',
    color: '#3b82f6', // blue
    accentGlow: 'rgba(59, 130, 246, 0.4)',
    states: ['SP', 'RJ', 'MG', 'ES'],
  },
  Sul: {
    name: 'Sul',
    color: '#10b981', // emerald
    accentGlow: 'rgba(16, 185, 129, 0.4)',
    states: ['PR', 'SC', 'RS'],
  },
  Nordeste: {
    name: 'Nordeste',
    color: '#f59e0b', // amber
    accentGlow: 'rgba(245, 158, 11, 0.4)',
    states: ['BA', 'PE', 'CE', 'MA', 'PB', 'RN', 'AL', 'PI', 'SE'],
  },
  'Centro-Oeste': {
    name: 'Centro-Oeste',
    color: '#8b5cf6', // purple
    accentGlow: 'rgba(139, 92, 246, 0.4)',
    states: ['DF', 'GO', 'MT', 'MS'],
  },
  Norte: {
    name: 'Norte',
    color: '#06b6d4', // cyan
    accentGlow: 'rgba(6, 182, 212, 0.4)',
    states: ['PA', 'AM', 'RO', 'TO', 'AC', 'AP', 'RR'],
  },
  Exterior: {
    name: 'Exterior',
    color: '#94a3b8', // slate
    accentGlow: 'rgba(148, 163, 184, 0.4)',
    states: [],
  },
};

/**
 * Coastal states that have leader lines connected to pill labels on the right
 * Ordered from North to South along the Atlantic coast
 */
export const COASTAL_LEADER_STATES = [
  { uf: 'RN', label: 'RN', targetYPercent: 0.28 },
  { uf: 'PB', label: 'PB', targetYPercent: 0.32 },
  { uf: 'PE', label: 'PE', targetYPercent: 0.36 },
  { uf: 'AL', label: 'AL', targetYPercent: 0.40 },
  { uf: 'SE', label: 'SE', targetYPercent: 0.44 },
  { uf: 'ES', label: 'ES', targetYPercent: 0.65 },
  { uf: 'RJ', label: 'RJ', targetYPercent: 0.71 },
  { uf: 'EXT', label: 'Exterior', isExterior: true, targetYPercent: 0.77 },
];
