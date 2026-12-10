import {
  ALL_EVENT_SETTING_FLAGS,
  type AnyEventSettingFlag,
  type EventSettings,
} from "@/api/types";

// Each setting is an optional override, resolved field by field: the event's value, else its
// template's, else the community's. Taking a whole object from the first layer would drop the
// flags that layer leaves unset.
export function resolveEventSettings(
  layers: (EventSettings | undefined)[],
): EventSettings {
  const resolved: EventSettings = {};
  for (const flag of ALL_EVENT_SETTING_FLAGS) {
    const value = layers.find((layer) => layer?.[flag] !== undefined)?.[flag];
    if (value !== undefined) resolved[flag] = value;
  }
  const grace = layers.find(
    (layer) => layer?.autoEndGracePeriodMinutes !== undefined,
  )?.autoEndGracePeriodMinutes;
  if (grace !== undefined) resolved.autoEndGracePeriodMinutes = grace;
  return resolved;
}

export function eventSettingValue(
  flag: AnyEventSettingFlag,
  layers: (EventSettings | undefined)[],
  fallback = false,
): boolean {
  return resolveEventSettings(layers)[flag] ?? fallback;
}
