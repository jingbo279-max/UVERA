import React from 'react'
import ReactDOM from 'react-dom/client'
import IndexPage from '../index.jsx'
import './design-system/tokens/index.css'
import { Agentation } from 'agentation'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <IndexPage />
    {import.meta.env.DEV && <Agentation />}
  </React.StrictMode>,
)
