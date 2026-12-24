import { AppTheme } from "@aerogel/ui";
import { render } from "preact";
import App from "./App";

render(
  <AppTheme>
    <App />
  </AppTheme>,
  document.getElementById("root")!,
);
