import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Servido na raiz de keytrainer.iuri.io, entao os assets nao levam prefixo.
// Duas paginas: o app do teclado (/) e o pocket, para o celular (/pocket/).
export default defineConfig({
  base: '/',
  plugins: [react()],
  build: {
    rolldownOptions: {
      input: {
        main: 'index.html',
        pocket: 'pocket/index.html',
      },
    },
  },
})
