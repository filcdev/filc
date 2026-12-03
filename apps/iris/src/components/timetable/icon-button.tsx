import { Button } from '@filcdev/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@filcdev/ui/components/tooltip';
import type { ComponentProps } from 'react';

type IconButtonProps = Omit<ComponentProps<typeof Button>, 'aria-label'> & {
  label: string;
  hint?: string;
};

/** An icon-only button that always carries an accessible name and a tooltip. */
export function IconButton({
  children,
  hint,
  label,
  ...props
}: IconButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button aria-label={label} {...props} />}>
        {children}
      </TooltipTrigger>
      <TooltipContent>{hint ?? label}</TooltipContent>
    </Tooltip>
  );
}
