import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Potluck from './Potluck.jsx'
import './base.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Potluck />
  </StrictMode>,
)
