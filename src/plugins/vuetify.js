// Styles
import "@mdi/font/css/materialdesignicons.css";
import "vuetify/styles";
import { createVuetify } from "vuetify";

export default createVuetify({
  theme: {
    defaultTheme: 'dark',
    themes: {
      light: {
        dark: false,
        colors: {
          primary: '#ffffff',      // Lightest
          accent1: '#fafafa',      // Closest to primary
          accent2: '#ece8e8ff',    // Light-medium gradient
          accent3: '#9e9e9e',      // Medium gradient
          accent4: '#424242',      // Closest to secondary
          secondary: '#000000',    // Darkest
          info: '#616161',
          success: '#008000',
          warning: '#9e9e9e',
          error: '#d32f2f',
          'kpmg-blue': '#003087de'
        }
      },
      dark: {
        dark: true,
        colors: {
          primary: '#121212',      // Darkest
          accent1: '#1e1e1e',      // Closest to primary
          accent2: '#2e2d2dff',    // Dark-medium gradient
          accent3: '#747070ff',    // Medium-light gradient
          accent4: '#e0e0e0',      // Closest to secondary
          secondary: '#ffffff',    // Lightest
          info: '#9e9e9e',
          success: '#099b09ff',
          warning: '#757575',
          error: '#ef5350',
          'kpmg-blue': '#ffffff'
        }
      }
    }
  },
});
