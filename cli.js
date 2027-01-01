import { split } from './bill.js';
import { toCents, format } from './money.js';

const [total, people] = process.argv.slice(2).map(Number);

split(toCents(total), people).forEach((share, i) => {
  console.log(`Person ${i + 1} pays ${format(share)}`);
});
