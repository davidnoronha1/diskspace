import { ListboxSelect } from "@md/ui";
import { COLOR_SCHEMES, type ColorSchemeId } from "../lib/colorSchemes";
import { Icon } from "./Icon";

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
      class="colorscheme-dropdown"
      trigger={
        <button
          type="button"
          class="colorscheme-selector__trigger"
          title={`Color Scheme: ${current.label}`}
        >
          <span class="colorscheme-selector__swatch-preview">
            {current.previewColors.slice(0, 3).map((color) => (
              <span key={color} class="colorscheme-selector__dot" style={{ backgroundColor: color }} />
            ))}
          </span>
          <span class="colorscheme-selector__label">{current.label}</span>
          <Icon name="chevronDown" class="colorscheme-selector__chevron" />
        </button>
      }
      options={COLOR_SCHEMES.map((scheme) => ({
        value: scheme.id,
        label: scheme.label,
        description: scheme.description,
        leading: (
          <div class="colorscheme-option__swatches">
            {scheme.previewColors.map((color) => (
              <span key={color} class="colorscheme-option__swatch" style={{ backgroundColor: color }} />
            ))}
          </div>
        ),
      }))}
    />
  );
}
