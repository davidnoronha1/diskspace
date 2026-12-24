import { Button, Flex, Text } from "@radix-ui/themes";
import { Fragment } from "preact";
import type { Crumb } from "../lib/tree";

export interface BreadcrumbProps {
  trail: Crumb[];
  onNavigate: (trail: Crumb[]) => void;
}

export default function Breadcrumb({ trail, onNavigate }: BreadcrumbProps) {
  return (
    <Flex asChild wrap="wrap" align="center" gap="3" flexGrow="1" minWidth="0">
      <nav aria-label="Open folder">
        {trail.slice(0, -1).map((crumb, i) => (
          <Fragment key={crumb.nodeId}>
            <Button variant="ghost" color="gray" onClick={() => onNavigate(trail.slice(0, i + 1))}>
              {crumb.name}
            </Button>
            <Text color="gray">/</Text>
          </Fragment>
        ))}
        <Text size="2" weight="bold" truncate>
          {trail.at(-1)!.name}
        </Text>
      </nav>
    </Flex>
  );
}
