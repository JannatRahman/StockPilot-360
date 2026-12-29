"use client";

import {createContext, useContext, useMemo, useState, type ReactNode} from "react";
import {
  VIEWER_AUDITOR_PERMISSION_PROFILES,
  type ViewerAuditorPermissionProfile,
  type ViewerAuditorPermissions,
} from "./permissions";

interface ViewerAuditorContextValue {
  profile: ViewerAuditorPermissionProfile;
  permissions: ViewerAuditorPermissions;
  setProfile: (profile: ViewerAuditorPermissionProfile) => void;
}

const ViewerAuditorContext = createContext<ViewerAuditorContextValue | null>(null);

export function ViewerAuditorProvider({children}: {children: ReactNode}) {
  const [profile, setProfile] = useState<ViewerAuditorPermissionProfile>("operationsOnly");
  const value = useMemo(
    () => ({
      profile,
      permissions: VIEWER_AUDITOR_PERMISSION_PROFILES[profile],
      setProfile,
    }),
    [profile],
  );

  return (
    <ViewerAuditorContext.Provider value={value}>
      {children}
    </ViewerAuditorContext.Provider>
  );
}

export function useViewerAuditor() {
  const context = useContext(ViewerAuditorContext);
  if (!context) {
    throw new Error("useViewerAuditor must be used within ViewerAuditorProvider");
  }
  return context;
}
