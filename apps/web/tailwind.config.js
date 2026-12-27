/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    '../../packages/ui/src/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Enterprise SOC / Intelligence Palette (IBM Carbon / QRadar / Splunk ES inspired)
        primary: {
          950: '#070A0E', // Command banner / ultra-deep console
          900: '#0B0F14', // Application canvas
          800: '#12171F', // Panel / card surface
          700: '#181F29', // Elevated header / input surface
          600: '#222B38', // Hover / subtle interactive surface
        },
        border: {
          DEFAULT: '#26303D',
          subtle: '#1C2430',
          strong: '#384658',
        },
        accent: {
          blue: '#0F62FE',   // Precision operational blue
          'blue-hover': '#0353E9',
          cyan: '#08BDBA',   // Tactical telemetry / IOC teal
          purple: '#4589FF', // Remapped away from neon purple to crisp IBM Blue 40
          green: '#24A148',  // Verified / Benign
          amber: '#F1C21B',  // Medium / Warning
          orange: '#FF832B', // Suspicious / High
          red: '#DA1E28',    // Malicious / Critical
          'red-text': '#FA4D56',
        },
        background: '#0B0F14',
        foreground: '#F4F6F8',
        muted: '#7E8B9B',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', '"Segoe UI"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        display: ['"IBM Plex Sans"', '"Segoe UI"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', '"Cascadia Mono"', '"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      borderRadius: {
        none: '0px',
        sm: '2px',
        DEFAULT: '2px',
        md: '3px',
        lg: '4px',
        xl: '4px',
        '2xl': '4px',
      },
      backgroundImage: {
        'tactical-grid':
          'linear-gradient(to right, rgba(38, 48, 61, 0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(38, 48, 61, 0.28) 1px, transparent 1px)',
      },
    },
  },
  plugins: [],
};
