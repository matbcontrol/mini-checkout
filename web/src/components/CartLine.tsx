import type { QuoteLine } from '../../../shared/api';
import type { CartAction } from '../cart';
import { formatPrice } from '../formatPrice';

interface CartLineProps {
  line: QuoteLine;
  quantity: number;
  onChange: (action: CartAction) => void;
}

export function CartLine({ line, quantity, onChange }: CartLineProps) {
  const { productId, stock, problem } = line;
  const name = line.name ?? 'Unknown print';
  const setQuantity = (next: number) => onChange({ type: 'set', productId, quantity: next, stock });

  return (
    <li className="cart-line">
      {line.image && <img src={line.image} alt="" width="600" height="800" />}
      <div className="cart-line-text">
        <h2>{name}</h2>
        {problem === 'gone' && <p className="problem">This print is no longer sold.</p>}
        {problem === 'sold_out' && <p className="problem">Sold out.</p>}
        {problem === 'not_enough' && (
          <p className="problem">
            Only {stock} left.{' '}
            <button type="button" className="link" onClick={() => setQuantity(stock)}>
              Change to {stock}
            </button>
          </p>
        )}
        {problem === null && <p className="muted">{formatPrice(line.unitPriceCents)} each</p>}
      </div>
      {stock > 0 && (
        <div className="stepper">
          <button
            type="button"
            aria-label={`One less ${name}`}
            disabled={quantity <= 1}
            onClick={() => setQuantity(quantity - 1)}
          >
            −
          </button>
          <output>{quantity}</output>
          <button
            type="button"
            aria-label={`One more ${name}`}
            disabled={quantity >= stock}
            onClick={() => setQuantity(quantity + 1)}
          >
            +
          </button>
        </div>
      )}
      <p className="price">{formatPrice(line.lineTotalCents)}</p>
      <button
        type="button"
        className="link"
        aria-label={`Remove ${name}`}
        onClick={() => onChange({ type: 'remove', productId })}
      >
        Remove
      </button>
    </li>
  );
}
