import { Slot, Slottable } from '@radix-ui/react-slot';
import type { ComponentProps, CSSProperties } from 'react';
import './corner-frame.css';

type CornerFrameCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
const CORNERS: CornerFrameCorner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
const line = 'var(--corner-frame-thickness)';
const inset = 'var(--corner-frame-inset)';
const positions: Record<CornerFrameCorner, CSSProperties> = {
  'top-left': { top: inset, left: inset, borderTopWidth: line, borderLeftWidth: line },
  'top-right': { top: inset, right: inset, borderTopWidth: line, borderRightWidth: line },
  'bottom-left': { bottom: inset, left: inset, borderBottomWidth: line, borderLeftWidth: line },
  'bottom-right': { bottom: inset, right: inset, borderBottomWidth: line, borderRightWidth: line },
};

interface CornerFrameProps extends Omit<ComponentProps<'div'>, 'color'> {
  corners?: 'all' | CornerFrameCorner[];
  size?: string;
  thickness?: string;
  color?: string;
  inset?: string;
  asChild?: boolean;
}

/** Corner-frame component supplied by the owner, adapted to local CSS paths. */
function CornerFrame({ corners = 'all', size = '12px', thickness = '2px', color, inset = '0px', asChild = false, className, style, children, ...props }: CornerFrameProps) {
  const Component = asChild ? Slot : 'div';
  const shown = corners === 'all' ? CORNERS : CORNERS.filter(corner => corners.includes(corner));
  return <Component data-slot="corner-frame" className={['corner-frame', className].filter(Boolean).join(' ')} style={{
    '--corner-frame-size': size,
    '--corner-frame-thickness': thickness,
    '--corner-frame-inset': inset,
    ...(color ? { '--corner-frame-color': color } : {}),
    ...style,
  } as CSSProperties} {...props}>
    <Slottable>{children}</Slottable>
    {shown.map(corner => <span key={corner} aria-hidden="true" className="corner-frame-corner" data-slot="corner-frame-corner" data-corner={corner} style={positions[corner]}/>)}
  </Component>;
}

export default CornerFrame;
export { CornerFrame, type CornerFrameCorner, type CornerFrameProps };
