import type { ReactNode } from "react";
import { View } from "react-native";
import { useColors } from "@/ui/theme";
import { useConnection } from "./ConnectionProvider";
import { ConnectScreen } from "./ConnectScreen";
import { WorkspacePicker } from "./WorkspacePicker";
export function WorkspaceGate({ children }: { children: ReactNode }) {
  const colors = useColors();
  const connection = useConnection();
  // Opening.tsx is over it, holding the splash screen's mark.
  if (connection.restoring) return <View style={{ flex: 1, backgroundColor: colors.sea }} />;
  if (!connection.pairing) return <ConnectScreen />;
  if (connection.selection === null) return <WorkspacePicker />;
  return children;
}
