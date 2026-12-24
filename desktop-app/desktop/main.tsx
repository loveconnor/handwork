import React from "react";
import { applyAppearance, savedAppearance } from "@/lib/appearance";
import { createRoot } from "react-dom/client";
import HandworkHarness from "@/components/site/HandworkHarness";
import HandworkQuickEntry from "@/components/site/HandworkQuickEntry";
import { ThemeSync } from "@/components/site/ThemeSync";
import { TooltipProvider } from "@/components/ui/tooltip";

import "katex/dist/katex.min.css";
import "./desktop.css";
import "./surface.css";
import "./loom.css";
import "./onboarding.css";
import "./features.css";

class ErrorBoundary extends React.Component<React.PropsWithChildren, { error: string }> {
  state = { error: "" };
  static getDerivedStateFromError(error: Error) { return { error: error.message }; }
  render() {
    if (this.state.error) return <main className="handwork-crash" role="alert">
      <div className="handwork-crash-drag" aria-hidden />
      <h1>This view came apart.</h1>
      <p>Your conversations are saved, and nothing already done is undone. Reload to pick up again, or quit and reopen Handwork if it happens twice.</p>
      <pre>{this.state.error}</pre>
      <button type="button" autoFocus onClick={() => window.location.reload()}>Reload</button>
    </main>;
    return this.props.children;
  }
}
applyAppearance(savedAppearance());
// This is the same /harness component as the web route, without the marketing layout.
// The global shortcut opens the same renderer in a compact window.
const quick = window.location.hash === "#quick";
createRoot(document.getElementById("root")!).render(<ErrorBoundary><TooltipProvider><ThemeSync />{quick ? <HandworkQuickEntry /> : <HandworkHarness />}</TooltipProvider></ErrorBoundary>);
