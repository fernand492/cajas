import React from 'react';
import {createRoot} from 'react-dom/client';
import Couple from './components/Couple';
import './index.css';
import {DEFAULT_MAP_PLACES as places} from './utils/mapsParser';
createRoot(document.getElementById('root')!).render(<Couple original={places}/>);

if(import.meta.env.PROD&&'serviceWorker' in navigator&&window.top===window.self){window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))}
