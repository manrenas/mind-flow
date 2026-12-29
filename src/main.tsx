import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary';
import LoadingScreen from './components/LoadingScreen';
import { waitForFonts } from './utils/fonts';
import { applyLook, readLook } from './utils/look';
import '../index.css';

const root = ReactDOM.createRoot(document.getElementById('root')!);

applyLook(readLook());
root.render(<LoadingScreen />);
waitForFonts().then(() =>
  root.render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>
  )
);
