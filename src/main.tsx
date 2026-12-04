import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { StaffI18nProvider } from './i18n/staffLabels';
import './index.css';

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <React.StrictMode>
    <StaffI18nProvider>
      <App />
    </StaffI18nProvider>
  </React.StrictMode>
);
