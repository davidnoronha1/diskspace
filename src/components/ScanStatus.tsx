import { Code, Flex, Spinner, Text } from "@radix-ui/themes";
import type { TreeNodeChild } from "../aerogel-types";
import { humanSize, totalSize } from "../lib/tree";

export default function ScanStatus({ path, entries }: { path: string; entries: TreeNodeChild[] }) {
  return (
    <Flex align="center" gap="2" px="3" pb="2">
      <Spinner />
      <Text size="1">Scanning</Text>
      <Code size="1" variant="ghost" truncate>
        {path}
      </Code>
      {entries.length > 0 && (
        <Text size="1" color="gray" wrap="nowrap" ml="auto">
          {entries.length} items · {humanSize(totalSize(entries))}
        </Text>
      )}
    </Flex>
  );
}
