import { split, addTip } from './bill.js';
import { toCents, format } from './money.js';

const [total, people, tip = 0] = process.argv.slice(2).map(Number);

split(addTip(toCents(total), tip), people).forEach((share, i) => {
  console.log(`Person ${i + 1} pays ${format(share)}`);
});
