import { createRoot } from 'react-dom/client'
import './styles/globals.css'
import 'leaflet/dist/leaflet.css'
import App from './App'

// StrictMode disabled: react-leaflet has known StrictMode incompatibility with React 18
createRoot(document.getElementById('root')!).render(<App />)
