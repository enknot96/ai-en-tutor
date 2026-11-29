import { type EngineKind, TTS_MODELS, type TtsKey } from "@/lib/config";

// Spike only: pick the voice engine and the TTS model before a lesson (removed after the decision)
export default function SpikeSettings({
  engine,
  onEngine,
  ttsKey,
  onTtsKey,
  useAck,
  onUseAck,
  liveAllowed,
}: {
  engine: EngineKind;
  onEngine: (engine: EngineKind) => void;
  ttsKey: TtsKey;
  onTtsKey: (key: TtsKey) => void;
  useAck: boolean;
  onUseAck: (value: boolean) => void;
  // GPT-Live is only for the owner who has the live override
  liveAllowed: boolean;
}) {
  return (
    <fieldset className="my-3 flex flex-wrap items-center gap-3 rounded border border-foreground/20 p-3 text-sm">
      <legend className="px-1 text-xs opacity-60">Spike settings</legend>
      <label className="flex items-center gap-1">
        Engine
        <select
          value={engine}
          onChange={(e) => onEngine(e.target.value as EngineKind)}
          className="rounded border border-foreground/30 bg-background px-1"
        >
          <option value="cascade">Cascade</option>
          {liveAllowed && <option value="live">GPT-Live</option>}
        </select>
      </label>
      <label className="flex items-center gap-1">
        TTS
        <select
          value={ttsKey}
          onChange={(e) => onTtsKey(e.target.value as TtsKey)}
          disabled={engine !== "cascade"}
          className="rounded border border-foreground/30 bg-background px-1 disabled:opacity-50"
        >
          {Object.entries(TTS_MODELS).map(([key, model]) => (
            <option
              key={key}
              value={key}
            >
              {model.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-1">
        <input
          type="checkbox"
          checked={useAck}
          onChange={(e) => onUseAck(e.target.checked)}
          disabled={engine !== "cascade"}
        />
        Ack sound
      </label>
    </fieldset>
  );
}
