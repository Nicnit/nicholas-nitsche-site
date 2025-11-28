import { defineConfig } from 'vite'

export default defineConfig({
  // Base public path when served in production
  base: '/nicholas-nitsche-site/',
  
  // Build configuration
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // Ensure large 3D model files are handled properly
    chunkSizeWarningLimit: 1000,
    // Include world.html as an entry point
    rollupOptions: {
      input: {
        main: './index.html',
        world: './world.html'
      }
    }
  },
  
  // Development server configuration
  server: {
    port: 5173,
    open: false,
  },
  
  // Optimize dependencies
  optimizeDeps: {
    include: ['three'],
  },
})

