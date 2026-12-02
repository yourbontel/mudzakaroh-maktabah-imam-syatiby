/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{ts,tsx,js,jsx}'
  ],
  theme: {
    extend: {
      colors: {
        ivory: '#FAF7F0',
        canvas: '#EFECE4',
        paper: '#FFFFFF',
        hairline: '#E6DFD1',
        emeraldDeep: '#0F5132',
        emeraldHover: '#0B3D25',
        emeraldSoft: '#EBF3EE',
        goldMuted: '#B5892E',
        goldSoft: '#F8F1E1',
        ink: '#1C1917',
        inkMuted: '#57534E',
        inkLight: '#78716C'
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        arabic: ['"IBM Plex Sans Arabic"', '"Noto Naskh Arabic"', 'Tahoma', 'sans-serif']
      }
    }
  },
  plugins: []
};
