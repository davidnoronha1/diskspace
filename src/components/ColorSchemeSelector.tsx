import { ListboxSelect } from "@aerogel/ui";
import { COLOR_SCHEMES, type ColorSchemeId } from "../lib/colorSchemes";
import { Icon } from "./Icon";
import styles from "./ColorSchemeSelector.module.css";

export interface ColorSchemeSelectorProps {
  value: ColorSchemeId;
  onChange: (scheme: ColorSchemeId) => void;
}

export default function ColorSchemeSelector({ value, onChange }: ColorSchemeSelectorProps) {
  const current = COLOR_SCHEMES.find((s) => s.id === value) ?? COLOR_SCHEMES[0];

  return (
    <ListboxSelect
      value={value}
      onChange={(next) => onChange(next as ColorSchemeId)}
      title="Theme & Colors"
      class={styles.dropdown}
      trigger={
        <button
          type="button"
          class={styles.trigger}
          title={`Color Scheme: ${current.label}`}
        >
          <span class={styles.swatchPreview}>
            {current.previewColors.slice(0, 3).map((color) => (
              <span key={color} class={styles.dot} style={{ backgroundColor: color }} />
            ))}
          </span>
          <span class={styles.label}>{current.label}</span>
          <Icon name="chevronDown" class={styles.chevron} />
        </button>
      }
      options={COLOR_SCHEMES.map((scheme) => ({
        value: scheme.id,
        label: scheme.label,
        description: scheme.description,
        leading: (
          <div class={styles.optionSwatches}>
            {scheme.previewColors.map((color) => (
              <span key={color} class={styles.optionSwatch} style={{ backgroundColor: color }} />
            ))}
          </div>
        ),
      }))}
    />
  );
}
