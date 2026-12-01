import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HttpStudio } from './infrastructure/http-studio'
import { Studio } from './presentation/Studio'
import './presentation/styles.css'

const gateway = new HttpStudio()
createRoot(document.getElementById('root')!).render(<StrictMode><Studio gateway={gateway} /></StrictMode>)
