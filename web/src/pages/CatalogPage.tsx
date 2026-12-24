import { useState } from 'react';
import type { Product } from '../../../shared/api';
import { getProducts } from '../api';
import { getQuantity } from '../cart';
import { useCart } from '../CartContext';
import { LoadError } from '../components/LoadError';
import { formatPrice } from '../formatPrice';
import { useRequest } from '../useRequest';

const LOW_STOCK = 5;

export function CatalogPage() {
  const { items, dispatch } = useCart();
  const { data: products, error, reload } = useRequest(getProducts);
  const [message, setMessage] = useState('');

  const add = ({ id, name, stock }: Product) => {
    dispatch({ type: 'add', productId: id, stock });
    setMessage(`${name} added, ${getQuantity(items, id) + 1} in the cart`);
  };

  return (
    <>
      <title>Offcut, geometric prints</title>
      <h1>Prints</h1>
      {error && <LoadError error={error} onRetry={reload} />}
      {!products && !error && <p>Loading the prints…</p>}
      <ul className="catalog">
        {products?.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            inCart={getQuantity(items, product.id)}
            onAdd={() => add(product)}
          />
        ))}
      </ul>
      <p role="status" className="visually-hidden">
        {message}
      </p>
    </>
  );
}

interface ProductCardProps {
  product: Product;
  inCart: number;
  onAdd: () => void;
}

function ProductCard({ product, inCart, onAdd }: ProductCardProps) {
  const { name, description, image, priceCents, stock } = product;
  const label = stock > 0 ? 'Add to cart' : 'Sold out';
  const notes = [];
  if (stock > 0 && stock <= LOW_STOCK) notes.push(`${stock} left`);
  if (inCart > 0) notes.push(`${inCart} in cart`);

  return (
    <li className="product">
      <img src={image} alt="" width="600" height="800" />
      <h2>{name}</h2>
      <p className="price">{formatPrice(priceCents)}</p>
      <p className="muted">{description}</p>
      <div className="product-action">
        <button
          type="button"
          disabled={inCart >= stock}
          onClick={onAdd}
          aria-label={`${label}: ${name}`}
        >
          {label}
        </button>
        <span>{notes.join(', ')}</span>
      </div>
    </li>
  );
}
