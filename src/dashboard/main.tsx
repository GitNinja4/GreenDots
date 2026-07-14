/**
 * GreenDots – Dashboard Entry Point
 */

import { createRoot } from 'react-dom/client';
import './dashboard.css';
import { DashboardApp } from './DashboardApp';

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');
createRoot(root).render(<DashboardApp />);
