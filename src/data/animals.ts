export type AnimalAnimationType = 'bounce' | 'wiggle' | 'hop' | 'float' | 'pulse' | 'sway' | 'flap' | 'bob';
export type EarStyle = 'round' | 'pointed' | 'floppy' | 'long' | 'horn' | 'mane' | 'crest' | 'fin';
export type SnoutStyle = 'cat' | 'dog' | 'beak' | 'pig' | 'bear' | 'round' | 'trunk' | 'whiskers';
export type AccessoryStyle = 'none' | 'crown' | 'glasses' | 'scarf' | 'bow' | 'star' | 'leaf' | 'antenna';

export interface AnimalPreset {
  id: number;
  imageUrl?: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  cheekColor: string;
  earStyle: EarStyle;
  snoutStyle: SnoutStyle;
  accessory: AccessoryStyle;
  animationType: AnimalAnimationType;
  animationDuration: string;
}

export const ANIMALS_PRESET: AnimalPreset[] = [
  { id: 0, imageUrl: '/public/animals/0.png', name: '', primaryColor: '#F59E0B', secondaryColor: '#FEF3C7', accentColor: '#B45309', cheekColor: '#FCA5A5', earStyle: 'mane', snoutStyle: 'cat', accessory: 'crown', animationType: 'bounce', animationDuration: '1.7s' },
  { id: 1, imageUrl: '/public/animals/1.png', name: '', primaryColor: '#EA580C', secondaryColor: '#FFF7ED', accentColor: '#9A3412', cheekColor: '#FDBA74', earStyle: 'pointed', snoutStyle: 'cat', accessory: 'scarf', animationType: 'wiggle', animationDuration: '1.9s' },
  { id: 2, imageUrl: '/public/animals/2.png', name: '', primaryColor: '#F8FAFC', secondaryColor: '#E2E8F0', accentColor: '#1E293B', cheekColor: '#F9A8D4', earStyle: 'round', snoutStyle: 'bear', accessory: 'leaf', animationType: 'bob', animationDuration: '2.1s' },
  { id: 3, imageUrl: '/public/animals/3.png', name: '', primaryColor: '#7C3AED', secondaryColor: '#EDE9FE', accentColor: '#4C1D95', cheekColor: '#FDBA74', earStyle: 'crest', snoutStyle: 'beak', accessory: 'glasses', animationType: 'float', animationDuration: '2.3s' },
  { id: 4, imageUrl: '/public/animals/4.png', name: '', primaryColor: '#F472B6', secondaryColor: '#FDF2F8', accentColor: '#BE185D', cheekColor: '#FDA4AF', earStyle: 'long', snoutStyle: 'whiskers', accessory: 'bow', animationType: 'hop', animationDuration: '1.4s' },
  { id: 5, imageUrl: '/public/animals/5.png', name: '', primaryColor: '#0EA5E9', secondaryColor: '#E0F2FE', accentColor: '#0369A1', cheekColor: '#BAE6FD', earStyle: 'fin', snoutStyle: 'round', accessory: 'star', animationType: 'float', animationDuration: '2.0s' },
  { id: 6, imageUrl: '/public/animals/6.png', name: '', primaryColor: '#22C55E', secondaryColor: '#DCFCE7', accentColor: '#15803D', cheekColor: '#FDA4AF', earStyle: 'round', snoutStyle: 'round', accessory: 'leaf', animationType: 'hop', animationDuration: '1.5s' },
  { id: 7, imageUrl: '/public/animals/7.png', name: '', primaryColor: '#FBBF24', secondaryColor: '#FEF9C3', accentColor: '#92400E', cheekColor: '#FDA4AF', earStyle: 'pointed', snoutStyle: 'whiskers', accessory: 'bow', animationType: 'wiggle', animationDuration: '1.8s' },
  { id: 8, imageUrl: '/public/animals/8.png', name: '', primaryColor: '#D97706', secondaryColor: '#FEF3C7', accentColor: '#78350F', cheekColor: '#FCA5A5', earStyle: 'floppy', snoutStyle: 'dog', accessory: 'scarf', animationType: 'bounce', animationDuration: '1.6s' },
  { id: 9, imageUrl: '/public/animals/9.png', name: '', primaryColor: '#64748B', secondaryColor: '#E2E8F0', accentColor: '#334155', cheekColor: '#F9A8D4', earStyle: 'floppy', snoutStyle: 'trunk', accessory: 'star', animationType: 'bob', animationDuration: '2.2s' },
  { id: 10, imageUrl: '/public/animals/10.png', name: '', primaryColor: '#1E293B', secondaryColor: '#F8FAFC', accentColor: '#0F172A', cheekColor: '#FDA4AF', earStyle: 'fin', snoutStyle: 'beak', accessory: 'scarf', animationType: 'sway', animationDuration: '1.9s' },
  { id: 11, imageUrl: '/public/animals/11.png', name: '', primaryColor: '#94A3B8', secondaryColor: '#F1F5F9', accentColor: '#475569', cheekColor: '#F9A8D4', earStyle: 'round', snoutStyle: 'bear', accessory: 'leaf', animationType: 'float', animationDuration: '2.5s' },
  { id: 12, imageUrl: '/public/animals/12.png', name: '', primaryColor: '#EC4899', secondaryColor: '#FCE7F3', accentColor: '#A855F7', cheekColor: '#FDE047', earStyle: 'horn', snoutStyle: 'round', accessory: 'star', animationType: 'bounce', animationDuration: '1.7s' },
  { id: 13, imageUrl: '/public/animals/13.png', name: '', primaryColor: '#F97316', secondaryColor: '#FFEDD5', accentColor: '#1E293B', cheekColor: '#FCA5A5', earStyle: 'round', snoutStyle: 'cat', accessory: 'none', animationType: 'pulse', animationDuration: '1.6s' },
  { id: 14, imageUrl: '/public/animals/14.png', name: '', primaryColor: '#6366F1', secondaryColor: '#E0E7FF', accentColor: '#312E81', cheekColor: '#C7D2FE', earStyle: 'pointed', snoutStyle: 'dog', accessory: 'star', animationType: 'wiggle', animationDuration: '2.0s' },
  { id: 15, imageUrl: '/public/animals/15.png', name: '', primaryColor: '#E2E8F0', secondaryColor: '#FFFFFF', accentColor: '#475569', cheekColor: '#BAE6FD', earStyle: 'round', snoutStyle: 'bear', accessory: 'scarf', animationType: 'bob', animationDuration: '2.2s' },
  { id: 16, imageUrl: '/public/animals/16.png', name: '', primaryColor: '#92400E', secondaryColor: '#FDE68A', accentColor: '#451A03', cheekColor: '#FCA5A5', earStyle: 'round', snoutStyle: 'round', accessory: 'none', animationType: 'hop', animationDuration: '1.5s' },
  { id: 17, imageUrl: '/public/animals/17.png', name: '', primaryColor: '#EF4444', secondaryColor: '#FEF08A', accentColor: '#16A34A', cheekColor: '#93C5FD', earStyle: 'crest', snoutStyle: 'beak', accessory: 'none', animationType: 'flap', animationDuration: '1.3s' },
  { id: 18, imageUrl: '/public/animals/18.png', name: '', primaryColor: '#EAB308', secondaryColor: '#FEF9C3', accentColor: '#1C1917', cheekColor: '#FCA5A5', earStyle: 'fin', snoutStyle: 'round', accessory: 'antenna', animationType: 'flap', animationDuration: '1.2s' },
  { id: 19, imageUrl: '/public/animals/19.png', name: '', primaryColor: '#A855F7', secondaryColor: '#F3E8FF', accentColor: '#6B21A8', cheekColor: '#F9A8D4', earStyle: 'fin', snoutStyle: 'round', accessory: 'antenna', animationType: 'float', animationDuration: '1.8s' },
  { id: 20, imageUrl: '/public/animals/20.png', name: '', primaryColor: '#10B981', secondaryColor: '#D1FAE5', accentColor: '#065F46', cheekColor: '#FDE68A', earStyle: 'round', snoutStyle: 'round', accessory: 'glasses', animationType: 'bob', animationDuration: '2.6s' },
  { id: 21, imageUrl: '/public/animals/21.png', name: '', primaryColor: '#DC2626', secondaryColor: '#FEE2E2', accentColor: '#F59E0B', cheekColor: '#FDBA74', earStyle: 'horn', snoutStyle: 'cat', accessory: 'crown', animationType: 'flap', animationDuration: '1.6s' },
  { id: 22, imageUrl: '/public/animals/22.png', name: '', primaryColor: '#B45309', secondaryColor: '#FEF3C7', accentColor: '#78350F', cheekColor: '#FCA5A5', earStyle: 'horn', snoutStyle: 'dog', accessory: 'leaf', animationType: 'sway', animationDuration: '2.1s' },
  { id: 23, imageUrl: '/public/animals/23.png', name: '', primaryColor: '#FB7185', secondaryColor: '#FFE4E6', accentColor: '#BE123C', cheekColor: '#F43F5E', earStyle: 'pointed', snoutStyle: 'pig', accessory: 'bow', animationType: 'bounce', animationDuration: '1.8s' },
  { id: 24, imageUrl: '/public/animals/24.png', name: '', primaryColor: '#F1F5F9', secondaryColor: '#FFE4E6', accentColor: '#475569', cheekColor: '#FDA4AF', earStyle: 'floppy', snoutStyle: 'round', accessory: 'bow', animationType: 'sway', animationDuration: '2.2s' },
  { id: 25, imageUrl: '/public/animals/25.png', name: '', primaryColor: '#FACC15', secondaryColor: '#FEF9C3', accentColor: '#EA580C', cheekColor: '#FDBA74', earStyle: 'crest', snoutStyle: 'beak', accessory: 'none', animationType: 'sway', animationDuration: '1.7s' },
  { id: 26, imageUrl: '/public/animals/26.png', name: '', primaryColor: '#8B5CF6', secondaryColor: '#EDE9FE', accentColor: '#5B21B6', cheekColor: '#F9A8D4', earStyle: 'fin', snoutStyle: 'round', accessory: 'glasses', animationType: 'float', animationDuration: '2.0s' },
  { id: 27, imageUrl: '/public/animals/27.png', name: '', primaryColor: '#78350F', secondaryColor: '#FDE68A', accentColor: '#451A03', cheekColor: '#FCA5A5', earStyle: 'crest', snoutStyle: 'whiskers', accessory: 'leaf', animationType: 'pulse', animationDuration: '1.8s' },
  { id: 28, imageUrl: '/public/animals/28.png', name: '', primaryColor: '#CBD5E1', secondaryColor: '#F8FAFC', accentColor: '#334155', cheekColor: '#93C5FD', earStyle: 'round', snoutStyle: 'cat', accessory: 'none', animationType: 'wiggle', animationDuration: '1.7s' },
  { id: 29, imageUrl: '/public/animals/29.png', name: '', primaryColor: '#F43F5E', secondaryColor: '#FFE4E6', accentColor: '#9F1239', cheekColor: '#FDA4AF', earStyle: 'crest', snoutStyle: 'beak', accessory: 'crown', animationType: 'sway', animationDuration: '1.6s' },
  { id: 30, imageUrl: '/public/animals/30.png', name: '', primaryColor: '#475569', secondaryColor: '#E2E8F0', accentColor: '#0F172A', cheekColor: '#FCA5A5', earStyle: 'pointed', snoutStyle: 'whiskers', accessory: 'glasses', animationType: 'wiggle', animationDuration: '1.8s' },
  { id: 31, imageUrl: '/public/animals/31.png', name: '', primaryColor: '#FBBF24', secondaryColor: '#FEF3C7', accentColor: '#92400E', cheekColor: '#FDBA74', earStyle: 'horn', snoutStyle: 'round', accessory: 'none', animationType: 'bob', animationDuration: '2.1s' },
  { id: 32, imageUrl: '/public/animals/32.png', name: '', primaryColor: '#E7E5E4', secondaryColor: '#FAFAF9', accentColor: '#78716C', cheekColor: '#FDA4AF', earStyle: 'long', snoutStyle: 'dog', accessory: 'scarf', animationType: 'hop', animationDuration: '1.9s' },
  { id: 33, imageUrl: '/public/animals/33.png', name: '', primaryColor: '#3B0764', secondaryColor: '#E9D5FF', accentColor: '#1E1B4B', cheekColor: '#C084FC', earStyle: 'pointed', snoutStyle: 'cat', accessory: 'star', animationType: 'flap', animationDuration: '1.4s' },
  { id: 34, imageUrl: '/public/animals/34.png', name: '', primaryColor: '#C2410C', secondaryColor: '#FFEDD5', accentColor: '#7C2D12', cheekColor: '#FDBA74', earStyle: 'pointed', snoutStyle: 'whiskers', accessory: 'leaf', animationType: 'hop', animationDuration: '1.5s' },
  { id: 35, imageUrl: '/public/animals/35.png', name: '', primaryColor: '#0284C7', secondaryColor: '#E0F2FE', accentColor: '#0C4A6E', cheekColor: '#7DD3FC', earStyle: 'fin', snoutStyle: 'round', accessory: 'crown', animationType: 'pulse', animationDuration: '1.7s' },
];