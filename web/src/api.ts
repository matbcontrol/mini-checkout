import type {
  CartItem,
  ErrorBody,
  ErrorDetails,
  Order,
  OrderRequest,
  Product,
  Quote,
} from '../../shared/api';

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details: ErrorDetails = {},
  ) {
    super(message);
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(`/api${path}`, options);
    body = await response.json();
  } catch {
    throw new ApiError('network', 'The shop does not answer. Check your connection and try again.');
  }
  if (!response.ok) {
    const { code, message, ...details } = (body as ErrorBody).error;
    throw new ApiError(code, message, details);
  }
  return body as T;
}

function post(body: unknown, headers?: Record<string, string>): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  };
}

export function getProducts(signal: AbortSignal) {
  return request<Product[]>('/products', { signal });
}

export function getQuote(items: CartItem[], signal: AbortSignal) {
  return request<Quote>('/cart/quote', { ...post({ items }), signal });
}

export function createOrder(order: OrderRequest, idempotencyKey: string) {
  return request<Order>('/orders', post(order, { 'Idempotency-Key': idempotencyKey }));
}

export function getOrder(id: string, signal: AbortSignal) {
  return request<Order>(`/orders/${id}`, { signal });
}

export function payOrder(id: string) {
  return request<Order>(`/orders/${id}/pay`, { method: 'POST' });
}

export function cancelOrder(id: string) {
  return request<Order>(`/orders/${id}/cancel`, { method: 'POST' });
}
