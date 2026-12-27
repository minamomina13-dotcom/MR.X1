import React from 'react';
import { DOG_BREEDS, SHOP_ITEMS } from '../data/catalog';
import type { DogBreedId } from '../types/game';

interface DogPreviewSVGProps {
  breedId: DogBreedId;
  collarId: string;
  accessoryId: string;
  className?: string;
  animate?: boolean;
}

export const DogPreviewSVG: React.FC<DogPreviewSVGProps> = ({
  breedId,
  collarId,
  accessoryId,
  className = 'w-40 h-36',
  animate = true,
}) => {
  const breed = DOG_BREEDS.find((b) => b.id === breedId) ?? DOG_BREEDS[0];
  const collar = SHOP_ITEMS.find((i) => i.id === collarId) ?? SHOP_ITEMS[0];

  return (
    <svg
      viewBox="0 0 180 150"
      className={className}
      aria-hidden="true"
    >
      {/* Ground shadow */}
      <ellipse cx="90" cy="134" rx="46" ry="8" fill="rgba(2, 6, 23, 0.35)" />

      <g className={animate ? 'animate-[bounce_1.6s_ease-in-out_infinite]' : ''}>
        {/* Hero Cape behind body */}
        {accessoryId === 'acc_cape' && (
          <path
            d="M 76 68 Q 32 62 18 92 Q 44 102 74 92 Z"
            fill="#DC2626"
            stroke="#F59E0B"
            strokeWidth="2.5"
          />
        )}

        {/* Wagging Tail */}
        <path
          d="M 48 82 Q 24 62 32 46 Q 40 52 54 74 Z"
          fill={breed.coat}
          stroke="#0F172A"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* Back legs */}
        <rect x="52" y="96" width="13" height="32" rx="6" fill={breed.ear} stroke="#0F172A" strokeWidth="2.2" />
        <rect x="98" y="96" width="13" height="32" rx="6" fill={breed.ear} stroke="#0F172A" strokeWidth="2.2" />

        {/* Torso */}
        <ellipse cx="80" cy="86" rx="34" ry="22" fill={breed.coat} stroke="#0F172A" strokeWidth="2.5" />
        {/* Belly patch */}
        <ellipse cx="86" cy="94" rx="22" ry="12" fill={breed.belly} />

        {/* Dalmatian spots */}
        {breed.spots && (
          <>
            <circle cx="64" cy="78" r="5" fill="#1E293B" />
            <circle cx="82" cy="73" r="4" fill="#1E293B" />
            <circle cx="96" cy="84" r="5.5" fill="#1E293B" />
          </>
        )}

        {/* Front legs */}
        <rect x="64" y="100" width="13" height="32" rx="6" fill={breed.coat} stroke="#0F172A" strokeWidth="2.2" />
        <rect x="108" y="100" width="13" height="32" rx="6" fill={breed.coat} stroke="#0F172A" strokeWidth="2.2" />

        {/* Collar */}
        <path
          d="M 96 68 Q 108 78 104 92"
          fill="none"
          stroke={collar.color}
          strokeWidth="8"
          strokeLinecap="round"
        />
        <circle cx="109" cy="92" r="5" fill="#FBBF24" stroke="#0F172A" strokeWidth="1.8" />

        {/* Bandana */}
        {accessoryId === 'acc_bandana' && (
          <path
            d="M 94 74 L 116 84 L 100 100 Z"
            fill="#F43F5E"
            stroke="#0F172A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        )}

        {/* Head */}
        <circle cx="114" cy="58" r="24" fill={breed.coat} stroke="#0F172A" strokeWidth="2.5" />
        {/* Muzzle */}
        <ellipse cx="130" cy="64" rx="14" ry="11" fill={breed.muzzle} stroke="#0F172A" strokeWidth="2.2" />
        {/* Nose */}
        <ellipse cx="141" cy="60" rx="5.5" ry="4" fill="#0F172A" />
        {/* Smile */}
        <path d="M 126 68 Q 133 74 139 67" fill="none" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />

        {/* Ears */}
        {breedId === 'corgi' || breedId === 'husky' || breedId === 'shepherd' || breedId === 'shiba' ? (
          <>
            <polygon points="98,42 104,18 116,38" fill={breed.ear} stroke="#0F172A" strokeWidth="2.2" strokeLinejoin="round" />
            <polygon points="116,38 126,18 131,42" fill={breed.coat} stroke="#0F172A" strokeWidth="2.2" strokeLinejoin="round" />
          </>
        ) : (
          <ellipse cx="99" cy="58" rx="9" ry="17" transform="rotate(14 99 58)" fill={breed.ear} stroke="#0F172A" strokeWidth="2.2" />
        )}

        {/* Eye */}
        <circle cx="122" cy="52" r="4" fill="#0F172A" />
        <circle cx="123.5" cy="50.5" r="1.4" fill="#FFFFFF" />

        {/* Sunglasses */}
        {accessoryId === 'acc_shades' && (
          <g>
            <rect x="112" y="45" width="18" height="11" rx="3" fill="#0F172A" stroke="#38BDF8" strokeWidth="2" />
            <line x1="100" y1="50" x2="112" y2="50" stroke="#0F172A" strokeWidth="2.5" />
          </g>
        )}

        {/* Explorer Cap */}
        {accessoryId === 'acc_cap' && (
          <g>
            <path d="M 94 42 Q 114 22 134 42 Z" fill="#2563EB" stroke="#0F172A" strokeWidth="2" />
            <path d="M 124 41 L 146 43 Q 142 47 124 45 Z" fill="#FBBF24" stroke="#0F172A" strokeWidth="2" />
          </g>
        )}

        {/* Golden Crown */}
        {accessoryId === 'acc_crown' && (
          <polygon
            points="98,38 102,22 110,31 116,18 122,31 130,22 132,38"
            fill="#FBBF24"
            stroke="#0F172A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        )}
      </g>
    </svg>
  );
};
