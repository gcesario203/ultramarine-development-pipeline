import { formatPrice } from './format-price.mjs';

export const receiptLine = ({ name, cents }) => `${name}: ${formatPrice(cents)}`;
