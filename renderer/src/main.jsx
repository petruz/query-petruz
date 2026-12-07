import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import VaultGate from './components/VaultGate.jsx'
import { ThemeProvider } from './context/ThemeContext.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
    <ErrorBoundary>
        <ThemeProvider>
            <VaultGate>
                <App />
            </VaultGate>
        </ThemeProvider>
    </ErrorBoundary>
)
