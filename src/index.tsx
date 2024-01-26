/* eslint-disable import/no-cycle */
import React from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import Root from './routes';
import './index.css';
import { DataProvider, AuthProvider } from './context';

export const AmaColors = {
  primary: '#E5A50A',
  secondary: '#2D283C',
  darkSecondary: '#221D2F',
  text: {
    primary: '#F6F5F4',
    secondary: '#DEDDDA',
  },
};

const theme = createTheme({
  palette: {
    primary: {
      main: AmaColors.primary,
    },
    secondary: {
      main: AmaColors.secondary,
      dark: AmaColors.darkSecondary,
    },
    text: {
      primary: '#F6F5F4',
      secondary: '#DEDDDA',
    },
  },
  typography: {
    fontFamily: ['Cantarell', 'Roboto', 'sans-serif'].join(','),
    fontWeightBold: 700,
  },
});

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement,
);
root.render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <AuthProvider>
        <DataProvider>
          <Root />
        </DataProvider>
      </AuthProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
