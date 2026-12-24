import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router';
import { useCart } from '../CartContext';

export function Layout() {
  const { items } = useCart();
  const count = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <>
      <header className="site-header">
        <Link to="/" className="logo">
          Offcut
        </Link>
        <nav>
          <NavLink to="/" end>
            Prints
          </NavLink>
          <NavLink to="/cart">{count > 0 ? `Cart (${count})` : 'Cart'}</NavLink>
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
      <ScrollRestoration />
    </>
  );
}
