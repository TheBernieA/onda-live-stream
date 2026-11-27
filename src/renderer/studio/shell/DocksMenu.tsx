import { resetLayout } from '../state/deletions';
import { Check, PanelsTopLeft, RotateCcw } from 'lucide-react';
import { MenuItem, MenuLabel, Popover } from '../components/Popover';
import { DOCKS } from '../docks/registry';
import { DOCK_IDS } from '../layout/dockLayout';
import { useLayoutStore } from '../state/layout';
import { RailItem } from './NavRail';

/** Show or hide panels, and put the layout back as it came (from the rail). */
export function DocksMenu() {
  const hidden = useLayoutStore((s) => s.layout.hidden);
  const show = useLayoutStore((s) => s.show);
  const hide = useLayoutStore((s) => s.hide);
  return (
    <Popover
      side="top"
      className="left-12! w-60"
      trigger={({ toggle, open }) => (
        <RailItem icon={PanelsTopLeft} label="Panels" active={open} onClick={toggle} />
      )}
    >
      {(close) => (
        <>
          <MenuLabel>Panels</MenuLabel>
          {DOCK_IDS.map((id) => {
            const visible = !hidden.includes(id);
            return (
              <MenuItem
                key={id}
                icon={DOCKS[id].icon}
                label={DOCKS[id].title}
                trailing={visible ? <Check size={14} className="text-accent" /> : undefined}
                onSelect={() => (visible ? hide(id) : show(id))}
              />
            );
          })}
          <div className="my-1 h-px bg-line" />
          <MenuItem
            icon={RotateCcw}
            label="Reset layout"
            hint="Drag a panel’s header to move it"
            onSelect={() => {
              close();
              void resetLayout();
            }}
          />
        </>
      )}
    </Popover>
  );
}
