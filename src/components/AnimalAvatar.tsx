import React from 'react';
import { ANIMALS_PRESET } from '../data/animals';

// טעינה אוטומטית של תמונות מותאמות אישית מהתיקייה src/assets/animals/ (0.png .. 35.png)
const customModules = import.meta.glob('../assets/animals/*.{png,svg,webp,gif,jpg,jpeg}', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const CUSTOM_ANIMAL_MAP: Record<number, string> = {};
Object.entries(customModules).forEach(([filePath, url]) => {
  const fileName = filePath.split('/').pop()?.split('.')[0] || '';
  const id = parseInt(fileName, 10);
  if (!Number.isNaN(id)) {
    CUSTOM_ANIMAL_MAP[id] = url;
  }
});

interface AnimalAvatarProps {
  animalId: number;
  size?: number;
  className?: string;
  animate?: boolean;
}

export const AnimalAvatar: React.FC<AnimalAvatarProps> = ({
  animalId,
  size = 64,
  className = '',
  animate = true,
}) => {
  const animal = ANIMALS_PRESET[animalId] || ANIMALS_PRESET[0];
  const animClass = animate ? `anim-${animal.animationType}` : '';
  const customUrl = CUSTOM_ANIMAL_MAP[animal.id];

  return (
    <div
      className={`inline-flex items-center justify-center select-none shrink-0 ${animClass} ${className}`}
      style={{
        width: size,
        height: size,
        ['--anim-dur' as string]: animal.animationDuration,
      }}
    >
      {customUrl ? (
        <img
          src={customUrl}
          alt=""
          className="w-full h-full object-contain drop-shadow-md pointer-events-none"
        />
      ) : animal.imageUrl ? (
        <img
          src={animal.imageUrl}
          alt={animal.name}
          className="w-full h-full object-contain drop-shadow-md"
        />
      ) : (
        <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-md overflow-visible">
          {animal.earStyle === 'mane' && (
            <circle cx="50" cy="52" r="42" fill={animal.accentColor} />
          )}
          {animal.earStyle === 'round' && (
            <>
              <circle cx="24" cy="26" r="14" fill={animal.primaryColor} />
              <circle cx="76" cy="26" r="14" fill={animal.primaryColor} />
              <circle cx="24" cy="26" r="8" fill={animal.secondaryColor} />
              <circle cx="76" cy="26" r="8" fill={animal.secondaryColor} />
            </>
          )}
          {animal.earStyle === 'pointed' && (
            <>
              <polygon points="16,44 22,12 42,30" fill={animal.primaryColor} />
              <polygon points="84,44 78,12 58,30" fill={animal.primaryColor} />
              <polygon points="21,39 24,19 37,30" fill={animal.secondaryColor} />
              <polygon points="79,39 76,19 63,30" fill={animal.secondaryColor} />
            </>
          )}
          {animal.earStyle === 'long' && (
            <>
              <ellipse cx="34" cy="20" rx="9" ry="22" transform="rotate(-12 34 20)" fill={animal.primaryColor} />
              <ellipse cx="66" cy="20" rx="9" ry="22" transform="rotate(12 66 20)" fill={animal.primaryColor} />
              <ellipse cx="34" cy="21" rx="5" ry="15" transform="rotate(-12 34 21)" fill={animal.secondaryColor} />
              <ellipse cx="66" cy="21" rx="5" ry="15" transform="rotate(12 66 21)" fill={animal.secondaryColor} />
            </>
          )}
          {animal.earStyle === 'floppy' && (
            <>
              <ellipse cx="14" cy="52" rx="11" ry="21" transform="rotate(15 14 52)" fill={animal.accentColor} />
              <ellipse cx="86" cy="52" rx="11" ry="21" transform="rotate(-15 86 52)" fill={animal.accentColor} />
            </>
          )}
          {animal.earStyle === 'horn' && (
            <>
              <polygon points="44,24 50,2 56,24" fill={animal.accentColor} />
              <circle cx="24" cy="30" r="9" fill={animal.primaryColor} />
              <circle cx="76" cy="30" r="9" fill={animal.primaryColor} />
            </>
          )}
          {animal.earStyle === 'crest' && (
            <path d="M38 22 Q50 4 62 22 L54 26 L50 12 L46 26 Z" fill={animal.accentColor} />
          )}
          {animal.earStyle === 'fin' && (
            <>
              <path d="M18 46 Q4 38 14 62 Z" fill={animal.accentColor} />
              <path d="M82 46 Q96 38 86 62 Z" fill={animal.accentColor} />
              <path d="M44 20 L52 5 L58 22 Z" fill={animal.accentColor} />
            </>
          )}

          <circle cx="50" cy="54" r="34" fill={animal.primaryColor} />
          <ellipse cx="50" cy="64" rx="22" ry="17" fill={animal.secondaryColor} />

          <circle cx="29" cy="60" r="5.5" fill={animal.cheekColor} opacity="0.75" />
          <circle cx="71" cy="60" r="5.5" fill={animal.cheekColor} opacity="0.75" />

          <g className="anim-blink">
            <circle cx="37" cy="48" r="5.2" fill="#0F172A" />
            <circle cx="63" cy="48" r="5.2" fill="#0F172A" />
            <circle cx="38.8" cy="46.2" r="1.8" fill="#FFFFFF" />
            <circle cx="64.8" cy="46.2" r="1.8" fill="#FFFFFF" />
          </g>

          {animal.snoutStyle === 'beak' && (
            <polygon points="44,54 56,54 50,65" fill="#F59E0B" stroke="#B45309" strokeWidth="1" />
          )}
          {animal.snoutStyle === 'pig' && (
            <g>
              <ellipse cx="50" cy="60" rx="10" ry="7" fill={animal.cheekColor} />
              <circle cx="46.5" cy="60" r="1.8" fill="#881337" />
              <circle cx="53.5" cy="60" r="1.8" fill="#881337" />
            </g>
          )}
          {animal.snoutStyle === 'trunk' && (
            <path d="M46 56 Q46 76 58 74" fill="none" stroke={animal.primaryColor} strokeWidth="7" strokeLinecap="round" />
          )}
          {(animal.snoutStyle === 'cat' || animal.snoutStyle === 'whiskers') && (
            <g>
              <polygon points="46,56 54,56 50,61" fill="#F43F5E" />
              <path d="M43 64 Q47 68 50 63 Q53 68 57 64" fill="none" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
              {animal.snoutStyle === 'whiskers' && (
                <g stroke="#475569" strokeWidth="1.5" strokeLinecap="round">
                  <line x1="20" y1="57" x2="33" y2="59" />
                  <line x1="20" y1="63" x2="33" y2="62" />
                  <line x1="80" y1="57" x2="67" y2="59" />
                  <line x1="80" y1="63" x2="67" y2="62" />
                </g>
              )}
            </g>
          )}
          {(animal.snoutStyle === 'dog' || animal.snoutStyle === 'bear' || animal.snoutStyle === 'round') && (
            <g>
              <ellipse cx="50" cy="57" rx="5.5" ry="4" fill="#1E293B" />
              <path d="M43 65 Q50 71 57 65" fill="none" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
            </g>
          )}

          {animal.accessory === 'crown' && (
            <polygon points="36,24 41,11 50,19 59,11 64,24" fill="#FACC15" stroke="#B45309" strokeWidth="1.5" />
          )}
          {animal.accessory === 'glasses' && (
            <g fill="none" stroke="#0F172A" strokeWidth="2.4">
              <circle cx="37" cy="48" r="8.5" fill="rgba(255,255,255,0.22)" />
              <circle cx="63" cy="48" r="8.5" fill="rgba(255,255,255,0.22)" />
              <line x1="45.5" y1="48" x2="54.5" y2="48" />
            </g>
          )}
          {animal.accessory === 'scarf' && (
            <path d="M26 80 Q50 90 74 80 L70 88 Q50 96 30 88 Z" fill={animal.accentColor} />
          )}
          {animal.accessory === 'bow' && (
            <g fill="#F43F5E">
              <polygon points="50,79 40,73 40,85" />
              <polygon points="50,79 60,73 60,85" />
              <circle cx="50" cy="79" r="3" fill="#BE123C" />
            </g>
          )}
          {animal.accessory === 'star' && (
            <polygon points="50,10 53,17 60,17 54,21 56,28 50,24 44,28 46,21 40,17 47,17" fill="#FDE047" />
          )}
          {animal.accessory === 'leaf' && (
            <path d="M50 22 Q58 8 68 14 Q62 26 50 22 Z" fill="#22C55E" />
          )}
          {animal.accessory === 'antenna' && (
            <g stroke={animal.accentColor} strokeWidth="2">
              <line x1="42" y1="22" x2="36" y2="9" />
              <line x1="58" y1="22" x2="64" y2="9" />
              <circle cx="36" cy="9" r="3" fill="#FACC15" />
              <circle cx="64" cy="9" r="3" fill="#FACC15" />
            </g>
          )}
        </svg>
      )}
    </div>
  );
};