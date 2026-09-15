export type MascotMood = 'zen' | 'celebrating' | 'focused' | 'sleepy' | 'alert'

export type MascotArtStyle = 'kamran' | 'pixel' | 'paper' | 'duolingo' | 'vector'

export type MascotSlot = 'hat' | 'glasses' | 'handheld' | 'aura'

export interface MascotItem {
  id: string
  name: string
  slot: MascotSlot
  price: number
  description: string
  icon: string
}

export interface EquippedAccessories {
  hat?: string | null
  glasses?: string | null
  handheld?: string | null
  aura?: string | null
}

export type MascotBaseId = 'capybara' | 'panda' | 'cat' | 'dog'

export interface UserMascotState {
  baseId: MascotBaseId
  artStyle: MascotArtStyle
  coins: number
  equipped: EquippedAccessories
  unlockedItemIds: string[]
}

export const SHOP_CATALOG: MascotItem[] = [
  // Cabeça
  {
    id: 'gamer-headset',
    name: 'Headset Gamer RGB',
    slot: 'hat',
    price: 30,
    description: 'Para ouvir lo-fi e focar nas tarefas.',
    icon: '🎧',
  },
  {
    id: 'cap',
    name: 'Boné Streetwear',
    slot: 'hat',
    price: 25,
    description: 'Estilo descolado para o dia a dia.',
    icon: '🧢',
  },
  {
    id: 'crown',
    name: 'Coroa da Produtividade',
    slot: 'hat',
    price: 60,
    description: 'Para quando você zerar todas as tarefas.',
    icon: '👑',
  },
  // Olhos
  {
    id: 'thug-life',
    name: 'Óculos Escuros Pixel',
    slot: 'glasses',
    price: 25,
    description: 'Deal with it. Tarefa entregue no prazo.',
    icon: '🕶️',
  },
  {
    id: 'nerd-glasses',
    name: 'Óculos Redondos',
    slot: 'glasses',
    price: 20,
    description: 'Aumenta o foco analítico em 100%.',
    icon: '👓',
  },
  // Mão
  {
    id: 'coffee-mug',
    name: 'Caneca de Café Quentinho',
    slot: 'handheld',
    price: 20,
    description: 'Combustível essencial para sprints produtivas.',
    icon: '☕',
  },
  {
    id: 'mini-laptop',
    name: 'Mini Laptop Pro',
    slot: 'handheld',
    price: 45,
    description: 'Codando ou organizando o Kanban em qualquer lugar.',
    icon: '💻',
  },
  // Aura
  {
    id: 'sparkles',
    name: 'Aura de Brilho & Foco',
    slot: 'aura',
    price: 40,
    description: 'Estrelas cintilantes de pura determinação.',
    icon: '✨',
  },
]
