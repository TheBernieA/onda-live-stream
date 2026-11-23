import { Check, LayoutDashboard, RotateCcw } from 'lucide-react';
import { IconButton } from '../components/Button';
import { MenuItem, MenuLabel, Popover } from '../components/Popover';
import { DOCKS } from '../docks/registry';
import { DOCK_IDS } from '../layout/dockLayout';
import { useLayoutStore } from '../state/layout';

/** Show or hide panels, and put the layout back as it came. */
export function DocksMenu() {
  const hidden = useLayoutStore((s) => s.layout.hidden);
  const show = useLayoutStore((s) => s.show);
  const hide = useLayoutStore((s) => s.hide);
  const reset = useLayoutStore((s) => s.reset);
  return (
    <Popover
      align="end"
      className="w-60"
      trigger={({ toggle, open }) => (
        <IconButton icon={LayoutDashboard} label="Panels" active={open} onClick={toggle} />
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
              reset();
              close();
            }}
          />
        </>
      )}
    </Popover>
  );
}
