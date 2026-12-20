import {
  type ComponentType,
  createContext,
  createElement,
  type ReactNode,
  useContext,
} from 'react';

export type NavbarProps = {
  children?: ReactNode;
  showLinks?: boolean;
  showLogo?: boolean;
};

const NavbarSlotContext = createContext<ComponentType<NavbarProps> | null>(
  null
);

/** App shell provides its navbar to module-owned pages under this layout. */
export function NavbarSlotProvider({
  children,
  navbar,
}: {
  children: ReactNode;
  navbar: ComponentType<NavbarProps>;
}) {
  return (
    <NavbarSlotContext.Provider value={navbar}>
      {children}
    </NavbarSlotContext.Provider>
  );
}

/** Render the app's navbar. Renders nothing when mounted outside its slot. */
export function NavbarSlot(props: NavbarProps) {
  const Navbar = useContext(NavbarSlotContext);
  return Navbar ? createElement(Navbar, props) : null;
}
