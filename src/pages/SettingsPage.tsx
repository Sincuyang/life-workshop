import { ChevronRight, Contrast, Moon, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { APP_MODULES } from "../modules/registry";
import { useAppStore } from "../store";

function SettingsLinks({ group }: { group: "data" | "app" }) {
  return APP_MODULES.filter(item => item.settingsGroup === group).map(({ id, icon: Icon, title, subtitle, route }) => (
    <Link key={id} data-setting={id} to={route} state={{ fromSettings: true }}
      className="flex items-center gap-3 px-4 py-4 hover:bg-secondary focus-visible:outline-offset-[-3px] sm:gap-4 sm:px-5">
      <span className="settings-symbol" data-symbol={id}><Icon size={20} aria-hidden/></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-1 block text-xs leading-5 text-muted-foreground">{subtitle}</span>
      </span>
      <ChevronRight size={17} className="shrink-0 text-muted-foreground" aria-hidden/>
    </Link>
  ));
}

export function SettingsPage() {
  const theme = useAppStore(state => state.theme);
  const setTheme = useAppStore(state => state.setTheme);
  return <main data-settings-page className="h-full overflow-y-auto">
    <div className="mx-auto max-w-3xl space-y-7 px-4 py-6 sm:px-8 sm:py-9">
      <section aria-labelledby="settings-data">
        <h2 id="settings-data" className="mb-3 font-semibold">数据管理</h2>
        <div className="divide-y overflow-hidden rounded-2xl border bg-card">
          <SettingsLinks group="data"/>
        </div>
      </section>
      <section aria-labelledby="settings-app">
        <h2 id="settings-app" className="mb-3 font-semibold">应用</h2>
        <div className="divide-y overflow-hidden rounded-2xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm font-medium sm:px-5">
            <span className="settings-appearance flex items-center gap-3 sm:gap-4">
              <span className="settings-symbol" data-symbol="appearance"><Contrast size={20} aria-hidden/></span>
              外观
            </span>
            <div role="group" aria-label="应用外观" className="flex rounded-xl bg-muted p-1">
              {(["light", "dark"] as const).map(value =>
                <button key={value} aria-pressed={theme === value} onClick={() => setTheme(value)}
                  className="flex h-11 items-center gap-2 rounded-lg px-3 text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm">
                  {value === "light" ? <><Sun size={16}/>浅色</> : <><Moon size={16}/>深色</>}
                </button>)}
            </div>
          </div>
          <SettingsLinks group="app"/>
        </div>
      </section>
    </div>
  </main>;
}
