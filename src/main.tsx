import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { initSync } from "./sync";
import { seedDemoStaff } from "./demoStaff";
import "./styles.css";

// Load shared accounts/data first (dev server only), then start the app so every store reads the merged data.
initSync().finally(async () => {
  await seedDemoStaff();
  const { default: App } = await import("./App");
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <BrowserRouter basename="/ippms-redesign">
        <App />
      </BrowserRouter>
    </React.StrictMode>
  );
});
