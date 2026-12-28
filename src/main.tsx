import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import LoadingScreen from './components/LoadingScreen';
import { waitForFonts } from './utils/fonts';
import '../index.css';

const root = ReactDOM.createRoot(document.getElementById('root')!);

root.render(<LoadingScreen />);
waitForFonts().then(() =>
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  )
);
