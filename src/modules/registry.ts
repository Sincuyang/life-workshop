import type { ComponentType } from "react";
import { BarChart3, BookOpen, CalendarDays, Cloud, Compass, DatabaseBackup, Download, FileText, Images, LayoutDashboard, LayoutTemplate, Milestone, Search, Settings, type LucideIcon } from "lucide-react";
import registry from "./registry.json";
import { DashboardPage } from "../pages/DashboardPage";
import { JournalPage } from "../pages/JournalPage";
import { TimelinePage } from "../pages/TimelinePage";
import { ExplorePage } from "../pages/ExplorePage";
import { InsightsPage } from "../pages/InsightsPage";
import { MemoryLibraryPage } from "../pages/MemoryLibraryPage";
import { SearchPage } from "../pages/SearchPage";
import { BackupPage } from "../pages/BackupPage";
import { CloudSyncPage } from "../pages/CloudSyncPage";
import { Studio } from "../pages/Studio";
import { MaterialsPage } from "../pages/MaterialsPage";
import { SettingsPage } from "../pages/SettingsPage";
import { DownloadPage } from "../pages/DownloadPage";
import { EventContentWorkspace } from "../pages/EventContentWorkspace";

export interface AppModuleNav {
  label: string;
  mobileLabel?: string;
  mobileOrder: number;
  primary?: boolean;
  end?: boolean;
  count?: "events" | "assets";
}

interface ModuleDefinition {
  id: string;
  route: string;
  title: string;
  subtitle: string;
  icon: string;
  nav?: AppModuleNav;
  settingsGroup?: "data" | "app";
}

export interface AppModuleDefinition extends Omit<ModuleDefinition, "icon"> {
  icon: LucideIcon;
  component: ComponentType;
}

const COMPONENTS: Record<string, ComponentType> = {
  home: DashboardPage,
  journal: JournalPage,
  timeline: TimelinePage,
  explore: ExplorePage,
  insights: InsightsPage,
  library: MemoryLibraryPage,
  search: SearchPage,
  backup: BackupPage,
  sync: CloudSyncPage,
  studio: Studio,
  materials: MaterialsPage,
  "content-library": MaterialsPage,
  settings: SettingsPage,
  download: DownloadPage,
  "event-content": EventContentWorkspace,
};

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  CalendarDays,
  Milestone,
  Compass,
  BarChart3,
  Images,
  Search,
  DatabaseBackup,
  Cloud,
  BookOpen,
  LayoutTemplate,
  Settings,
  Download,
  FileText,
};

/** The single composition root for the complete app: route, title, navigation and primary placement. */
export const APP_MODULES: readonly AppModuleDefinition[] = (registry.modules as ModuleDefinition[]).map((definition) => {
  const component = COMPONENTS[definition.id];
  const icon = ICONS[definition.icon];
  if (!component || !icon) throw new Error(`模块注册不完整：${definition.id}`);
  return { ...definition, component, icon };
});

export type NavigableModule = AppModuleDefinition & { nav: AppModuleNav };
export const NAV_MODULES = APP_MODULES.filter((module): module is NavigableModule => Boolean(module.nav));
export const PRIMARY_NAV_MODULES = NAV_MODULES.filter((module) => module.nav.primary);
export const MOBILE_NAV_MODULES = [...NAV_MODULES].sort((left, right) => left.nav.mobileOrder - right.nav.mobileOrder);

export function moduleForPath(pathname: string): AppModuleDefinition | undefined {
  const exact = APP_MODULES.find((module) => !module.route.includes(":") && module.route === pathname);
  if (exact) return exact;
  return APP_MODULES.find((module) => {
    if (!module.route.includes(":")) return false;
    return pathname.startsWith("/" + module.route.slice(0, module.route.indexOf(":")));
  });
}
