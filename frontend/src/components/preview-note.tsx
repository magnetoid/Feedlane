import { SettingsLink } from "@/components/settings-dialog";
import { plugin, STAGE_LABEL } from "@/domain/plugins";
import type { PluginId } from "@/domain/types";
import { StagePill } from "./status";

/*
  Shown at the top of a page for a feature that isn't built yet. The page runs on sample
  data next to the live sample, and nothing on it changes feeds or settings.
*/

export function PreviewNote({ pluginId, children }: { pluginId?: PluginId; children?: React.ReactNode }) {
  const def = pluginId ? plugin(pluginId) : undefined;
  return (
    <div className="mb-6 flex flex-wrap items-start gap-x-3 gap-y-2 rounded-lg border border-line bg-info-soft px-4 py-3">
      {def ? <StagePill stage={def.stage} /> : <StagePill stage="planned" />}
      <p className="min-w-[min(100%,18rem)] flex-1 text-ink">
        <span className="font-medium">Preview with sample data.</span>{" "}
        <span className="text-ink-2">
          {def ? `${def.name} is ${STAGE_LABEL[def.stage].toLowerCase()}` : "This is planned for a later release"}. Nothing on this
          page changes your feeds, and changes made here aren't saved.{children && <> {children}</>}
        </span>
      </p>
      {def && (
        <SettingsLink target="plugins" className="text-brand underline-offset-4 hover:underline">
          Allow it in Settings
        </SettingsLink>
      )}
    </div>
  );
}
