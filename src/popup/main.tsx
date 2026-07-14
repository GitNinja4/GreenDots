/**
 * GreenDots – Popup Entry Point
 */

import { createRoot } from 'react-dom/client';
import './popup.css';
import { PopupApp } from './PopupApp';

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');
createRoot(root).render(<PopupApp />);
