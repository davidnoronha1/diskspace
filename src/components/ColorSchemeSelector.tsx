import { Box, Flex, Select, Text } from "@radix-ui/themes";
import { COLOR_SCHEMES, type ColorSchemeDef, type ColorSchemeId } from "../lib/colorSchemes";

export interface ColorSchemeSelectorProps {
  value: ColorSchemeId;
  onChange: (scheme: ColorSchemeId) => void;
}

function SchemeName({ scheme }: { scheme: ColorSchemeDef }) {
  return (
    <Flex as="span" align="center" gap="2">
      <Flex as="span" gap="1">
        {scheme.previewColors.map((color) => (
          <Box as="span" key={color} width="8px" height="8px" style={{ background: color, borderRadius: 2 }} />
        ))}
      </Flex>
      {scheme.label}
    </Flex>
  );
}

export default function ColorSchemeSelector({ value, onChange }: ColorSchemeSelectorProps) {
  return (
    <Select.Root value={value} onValueChange={(next) => onChange(next as ColorSchemeId)}>
      <Select.Trigger title="Color scheme">
        <SchemeName scheme={COLOR_SCHEMES.find((s) => s.id === value)!} />
      </Select.Trigger>
      <Select.Content position="popper">
        {COLOR_SCHEMES.map((scheme) => (
          <Select.Item key={scheme.id} value={scheme.id}>
            <Flex as="span" align="center" gap="3">
              <SchemeName scheme={scheme} />
              <Text size="1" style={{ opacity: 0.7 }}>
                {scheme.description}
              </Text>
            </Flex>
          </Select.Item>
        ))}
      </Select.Content>
    </Select.Root>
  );
}
