import { useState } from "preact/hooks";
import { COLOR_SCHEMES, type ColorSchemeId } from "../lib/colorSchemes";
import { Icon } from "./Icon";
import { useDismiss } from "./useDismiss";

export interface ColorSchemeSelectorProps {
  value: ColorSchemeId;
  onChange: (scheme: ColorSchemeId) => void;
}

export default function ColorSchemeSelector({ value, onChange }: ColorSchemeSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useDismiss(isOpen, () => setIsOpen(false));
  const current = COLOR_SCHEMES.find((s) => s.id === value)!;

  return (
    <div class="colorscheme-selector" ref={ref}>
      <button
        class={`colorscheme-selector__trigger ${isOpen ? "colorscheme-selector__trigger--active" : ""}`}
        onClick={() => setIsOpen(!isOpen)}
        title={`Color Scheme: ${current.label}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span class="colorscheme-selector__swatch-preview">
          {current.previewColors.slice(0, 3).map((color) => (
            <span key={color} class="colorscheme-selector__dot" style={{ backgroundColor: color }} />
          ))}
        </span>
        <span class="colorscheme-selector__label">{current.label}</span>
        <Icon
          name="chevronDown"
          class={`colorscheme-selector__chevron ${isOpen ? "colorscheme-selector__chevron--open" : ""}`}
        />
      </button>

      {isOpen && (
        <div class="colorscheme-dropdown" role="listbox">
          <div class="colorscheme-dropdown__title">Theme & Colors</div>
          {COLOR_SCHEMES.map((scheme) => (
            <button
              key={scheme.id}
              role="option"
              aria-selected={scheme.id === value}
              class={`colorscheme-option ${scheme.id === value ? "colorscheme-option--selected" : ""}`}
              onClick={() => {
                onChange(scheme.id);
                setIsOpen(false);
              }}
            >
              <div class="colorscheme-option__left">
                <div class="colorscheme-option__swatches">
                  {scheme.previewColors.map((color) => (
                    <span key={color} class="colorscheme-option__swatch" style={{ backgroundColor: color }} />
                  ))}
                </div>
                <div class="colorscheme-option__info">
                  <span class="colorscheme-option__label">{scheme.label}</span>
                  <span class="colorscheme-option__desc">{scheme.description}</span>
                </div>
              </div>
              {scheme.id === value && <Icon name="check" class="colorscheme-option__check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
