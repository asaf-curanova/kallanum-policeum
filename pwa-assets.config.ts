import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// The artwork already has its own yellow background, so maskable and Apple icons
// are filled edge to edge with the same yellow instead of the preset's white border.
const fill = { padding: 0, resizeOptions: { background: '#FFDE70', fit: 'contain' as const } };

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, ...fill },
    apple: { ...minimal2023Preset.apple, ...fill },
  },
  images: ['public/favicon.svg'],
});
