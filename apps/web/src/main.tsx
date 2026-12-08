import React from "react";
import ReactDOM from "react-dom/client";
import "./i18n/index.js";
import { ThemeProvider } from "./context/ThemeContext.js";
import App from "./App.js";
import "./index.css";

const rootElement = document.getElementById("root");
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </React.StrictMode>,
  );
}
