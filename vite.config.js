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
    // Include all HTML pages as entry points
    rollupOptions: {
      input: {
        main: './index.html',
        world: './world.html',
        profile: './profile.html'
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

