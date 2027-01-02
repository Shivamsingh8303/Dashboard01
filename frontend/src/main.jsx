import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { applyTheme, savedDark, tokensCss } from "./ui/tokens";

const tokens = document.createElement("style");
tokens.id = "ui-tokens"; // public/correction.html takes its colours from here
tokens.textContent = tokensCss;
document.head.prepend(tokens);
applyTheme(savedDark());

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
